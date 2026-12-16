import {
  AngularNodeAppEngine,
  createNodeRequestHandler,
  isMainModule,
  writeResponseToNodeResponse,
} from '@angular/ssr/node';
import express, { type NextFunction, type Request, type Response } from 'express';
import { join } from 'node:path';
import { GoogleGenAI } from '@google/genai';
import firebaseConfig from '../firebase-applet-config.json';
import { DISH_TEMPLATES, imageKeyForCuisine } from './app/data/migrated-catalog';
import { convertUsdToLocal, getCurrencyForCountry } from './app/utils/currency.util';
import type {
  CurrencyProfile,
  DailyDish,
  GoogleReviewSnippet,
  PriceTier,
  Restaurant,
  SpiceLevel,
} from './app/models/restaurant.models';

const browserDistFolder = join(import.meta.dirname, '../browser');

const app = express();
const angularApp = new AngularNodeAppEngine({
  allowedHosts: ['*'],
});

app.disable('x-powered-by');
app.use(express.json({ limit: '512kb' }));

interface VerifiedUser {
  uid: string;
  email: string;
  emailVerified: boolean;
}

interface AuthedRequest extends Request {
  authUser?: VerifiedUser;
}

async function verifyFirebaseBearer(req: AuthedRequest, res: Response, next: NextFunction): Promise<void> {
  const authHeader = req.headers.authorization;
  if (!authHeader || !authHeader.startsWith('Bearer ')) {
    res.status(401).json({ error: 'Authentication required. Please sign in to continue.' });
    return;
  }

  const idToken = authHeader.slice('Bearer '.length).trim();
  if (!idToken || idToken.length > 8192) {
    res.status(401).json({ error: 'Invalid authentication token.' });
    return;
  }

  try {
    const lookupRes = await fetch(
      `https://identitytoolkit.googleapis.com/v1/accounts:lookup?key=${encodeURIComponent(firebaseConfig.apiKey)}`,
      {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ idToken }),
      }
    );

    if (!lookupRes.ok) {
      res.status(401).json({ error: 'Session expired or invalid. Please sign in again.' });
      return;
    }

    const payload = (await lookupRes.json()) as {
      users?: Array<{ localId?: string; email?: string; emailVerified?: boolean }>;
    };
    const account = payload.users?.[0];
    if (!account?.localId) {
      res.status(401).json({ error: 'Could not verify user account.' });
      return;
    }

    req.authUser = {
      uid: account.localId,
      email: account.email ?? '',
      emailVerified: Boolean(account.emailVerified),
    };
    next();
  } catch (error) {
    console.error('Firebase token verification error:', error);
    res.status(503).json({ error: 'Authentication service temporarily unavailable.' });
  }
}

function getGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env['GEMINI_API_KEY'];
  if (!apiKey || !apiKey.trim()) {
    return null;
  }
  return new GoogleGenAI({
    apiKey: apiKey.trim(),
    httpOptions: { headers: { 'User-Agent': 'aistudio-build' } },
  });
}

function getMapsApiKey(): string {
  return (
    process.env['GOOGLE_MAPS_API_KEY'] ||
    process.env['VITE_GOOGLE_MAPS_API_KEY'] ||
    ''
  ).trim();
}

function haversineMeters(lat1: number, lng1: number, lat2: number, lng2: number): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180;
  const R = 6371000;
  const dLat = toRad(lat2 - lat1);
  const dLng = toRad(lng2 - lng1);
  const a =
    Math.sin(dLat / 2) * Math.sin(dLat / 2) +
    Math.cos(toRad(lat1)) * Math.cos(toRad(lat2)) * Math.sin(dLng / 2) * Math.sin(dLng / 2);
  return Math.round(R * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a)));
}

function sanitizeFirestoreId(raw: string): string {
  const cleaned = raw.replace(/[^a-zA-Z0-9_-]/g, '_').replace(/_+/g, '_').slice(0, 120);
  return cleaned || `place_${Date.now()}`;
}

function hashSeed(input: string): number {
  let h = 2166136261;
  for (let i = 0; i < input.length; i++) {
    h ^= input.charCodeAt(i);
    h = Math.imul(h, 16777619);
  }
  return Math.abs(h);
}

function inferCuisineCategory(rawHint: string, countryCode: string): string {
  const lower = rawHint.toLowerCase();
  if (/south_indian|dosa|idli|udupi|andhra|chettinad|kerala|malabar|darshini|tiffin|sagar/.test(lower)) {
    return 'South Indian';
  }
  if (/indian|biryani|tandoor|curry|masala|mughlai|punjabi|chaat|dhaba|kabab|kebab|haldiram|bikaner/.test(lower)) {
    return countryCode === 'IN' && /dos|idli|filter/.test(lower) ? 'South Indian' : 'North Indian';
  }
  if (/ramen|sushi|japanese|izakaya|teriyaki|udon|asian|chinese|noodle|wok|dim_sum|korean/.test(lower)) {
    return 'Japanese';
  }
  if (/thai|vietnam|pho|burmese|malay|indonesian|southeast/.test(lower)) {
    return 'Thai & Southeast';
  }
  if (/pizza|pasta|italian|trattoria|risotto|gelato|pizzeria/.test(lower)) {
    return 'Italian';
  }
  if (/bakery|cafe|coffee|patisserie|boulangerie|croissant|tea|dessert|ice_cream|chai|starbucks/.test(lower)) {
    return 'Modern Bakery';
  }
  if (/seafood|grill|fish|bbq|steak|burger|coastal|taco|mexican/.test(lower)) {
    return 'Coastal Grill';
  }
  if (/mediterranean|greek|lebanese|falafel|shawarma|turkish|salad|bowl|healthy/.test(lower)) {
    return 'Mediterranean';
  }
  if (countryCode === 'IN') {
    return hashSeed(rawHint) % 2 === 0 ? 'South Indian' : 'North Indian';
  }
  if (countryCode === 'JP') return 'Japanese';
  return 'Mediterranean';
}

function priceMultiplierForTier(tier: PriceTier): number {
  switch (tier) {
    case '$':
      return 0.78;
    case '$$':
      return 1.0;
    case '$$$':
      return 1.48;
    case '$$$$':
      return 2.15;
  }
}

function mapGooglePriceLevel(level?: string, seed = 0): PriceTier {
  switch (level) {
    case 'PRICE_LEVEL_FREE':
    case 'PRICE_LEVEL_INEXPENSIVE':
      return '$';
    case 'PRICE_LEVEL_MODERATE':
      return '$$';
    case 'PRICE_LEVEL_EXPENSIVE':
      return '$$$';
    case 'PRICE_LEVEL_VERY_EXPENSIVE':
      return '$$$$';
    default:
      return seed % 5 === 0 ? '$' : seed % 4 === 0 ? '$$$' : '$$';
  }
}

function buildLocalizedMenu(
  id: string,
  cuisine: string,
  priceTier: PriceTier,
  currency: CurrencyProfile
): DailyDish[] {
  const templates = DISH_TEMPLATES[cuisine] ?? DISH_TEMPLATES['Mediterranean'];
  const tierFactor = priceMultiplierForTier(priceTier);
  return templates.map((tpl, idx) => ({
    id: `${id}-dish-${idx + 1}`,
    name: tpl.name,
    category: tpl.category,
    price: convertUsdToLocal(tpl.basePrice * tierFactor, currency),
    calories: tpl.calories,
    proteinGrams: tpl.protein,
    spice: tpl.spice,
    dietaryTags: [...tpl.dietary],
    availableToday: true,
    description: tpl.desc,
  }));
}

interface GeoContext {
  lat: number;
  lng: number;
  label: string;
  neighborhood: string;
  city: string;
  countryCode: string;
  countryName: string;
  currency: CurrencyProfile;
}

async function reverseGeocodeContext(lat: number, lng: number): Promise<GeoContext> {
  const mapsKey = getMapsApiKey();
  if (mapsKey) {
    try {
      const url = `https://maps.googleapis.com/maps/api/geocode/json?latlng=${lat},${lng}&key=${encodeURIComponent(mapsKey)}`;
      const res = await fetch(url, { signal: AbortSignal.timeout(4500) });
      if (res.ok) {
        const data = (await res.json()) as {
          status?: string;
          results?: Array<{
            formatted_address?: string;
            address_components?: Array<{
              long_name: string;
              short_name: string;
              types: string[];
            }>;
          }>;
        };
        if (data.status === 'OK' && data.results?.length) {
          const components = data.results[0].address_components ?? [];
          const findComp = (t: string) => components.find((c) => c.types.includes(t));
          const country = findComp('country');
          const city =
            findComp('locality')?.long_name ||
            findComp('administrative_area_level_2')?.long_name ||
            findComp('administrative_area_level_1')?.long_name ||
            'Nearby';
          const neighborhood =
            findComp('sublocality_level_1')?.long_name ||
            findComp('sublocality')?.long_name ||
            findComp('neighborhood')?.long_name ||
            city;
          const countryCode = country?.short_name || 'US';
          const countryName = country?.long_name || 'United States';
          const currency = getCurrencyForCountry(countryCode, countryName);
          return {
            lat,
            lng,
            label: neighborhood !== city ? `${neighborhood}, ${city}, ${countryName}` : `${city}, ${countryName}`,
            neighborhood,
            city,
            countryCode,
            countryName,
            currency,
          };
        }
      }
    } catch {
      // Fallback to Nominatim reverse geocode
    }
  }

  try {
    const osmUrl = `https://nominatim.openstreetmap.org/reverse?format=jsonv2&lat=${lat}&lon=${lng}&zoom=16&addressdetails=1`;
    const osmRes = await fetch(osmUrl, {
      headers: { 'User-Agent': 'foodie-discovery-app/1.0' },
      signal: AbortSignal.timeout(5000),
    });
    if (osmRes.ok) {
      const osm = (await osmRes.json()) as {
        display_name?: string;
        address?: {
          suburb?: string;
          neighbourhood?: string;
          city_district?: string;
          city?: string;
          town?: string;
          village?: string;
          state?: string;
          country?: string;
          country_code?: string;
        };
      };
      const addr = osm.address ?? {};
      const countryCode = (addr.country_code || 'US').toUpperCase();
      const countryName = addr.country || 'United States';
      const city = addr.city || addr.town || addr.village || addr.state || 'Local Area';
      const neighborhood = addr.suburb || addr.neighbourhood || addr.city_district || city;
      const currency = getCurrencyForCountry(countryCode, countryName);
      return {
        lat,
        lng,
        label: neighborhood !== city ? `${neighborhood}, ${city}, ${countryName}` : `${city}, ${countryName}`,
        neighborhood,
        city,
        countryCode,
        countryName,
        currency,
      };
    }
  } catch {
    // Fallback below
  }

  const fallbackCurrency = getCurrencyForCountry('IN', 'India');
  return {
    lat,
    lng,
    label: `Coordinates (${lat.toFixed(3)}, ${lng.toFixed(3)})`,
    neighborhood: 'Local Area',
    city: 'Local Area',
    countryCode: fallbackCurrency.countryCode,
    countryName: fallbackCurrency.countryName,
    currency: fallbackCurrency,
  };
}

interface PlacesNewResult {
  id?: string;
  displayName?: { text?: string };
  formattedAddress?: string;
  shortFormattedAddress?: string;
  location?: { latitude?: number; longitude?: number };
  rating?: number;
  userRatingCount?: number;
  priceLevel?: string;
  priceRange?: { startPrice?: { currencyCode?: string; units?: string }; endPrice?: { currencyCode?: string; units?: string } };
  primaryTypeDisplayName?: { text?: string };
  types?: string[];
  regularOpeningHours?: { openNow?: boolean };
  googleMapsUri?: string;
  websiteUri?: string;
  editorialSummary?: { text?: string };
  reviews?: Array<{
    authorAttribution?: { displayName?: string };
    rating?: number;
    text?: { text?: string };
    relativePublishTimeDescription?: string;
  }>;
}

async function fetchGooglePlacesNearby(
  lat: number,
  lng: number,
  radiusMeters: number,
  geo: GeoContext
): Promise<{ restaurants: Restaurant[]; ok: boolean }> {
  const mapsKey = getMapsApiKey();
  if (!mapsKey) return { restaurants: [], ok: false };

  try {
    const res = await fetch('https://places.googleapis.com/v1/places:searchNearby', {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        'X-Goog-Api-Key': mapsKey,
        'X-Goog-Maps-Solution-ID': 'gmp_mcp_codeassist_v1_aistudio',
        'X-Goog-FieldMask':
          'places.id,places.displayName,places.formattedAddress,places.shortFormattedAddress,places.location,places.rating,places.userRatingCount,places.priceLevel,places.priceRange,places.primaryTypeDisplayName,places.types,places.regularOpeningHours.openNow,places.googleMapsUri,places.websiteUri,places.editorialSummary,places.reviews',
      },
      body: JSON.stringify({
        includedTypes: ['restaurant', 'cafe', 'bakery', 'meal_takeaway'],
        maxResultCount: 20,
        rankPreference: 'DISTANCE',
        locationRestriction: {
          circle: {
            center: { latitude: lat, longitude: lng },
            radius: Math.min(Math.max(radiusMeters, 200), 15000),
          },
        },
      }),
      signal: AbortSignal.timeout(7000),
    });

    if (!res.ok) {
      return { restaurants: [], ok: false };
    }

    const payload = (await res.json()) as { places?: PlacesNewResult[] };
    const places = payload.places ?? [];
    if (places.length === 0) {
      return { restaurants: [], ok: true };
    }

    const restaurants: Restaurant[] = places
      .filter((p) => p.displayName?.text && p.location?.latitude != null && p.location?.longitude != null)
      .map((p) => {
        const name = p.displayName!.text!.slice(0, 115);
        const safeId = sanitizeFirestoreId(`gp_${p.id || hashSeed(name)}`);
        const seed = hashSeed(safeId + name);
        const rawTypes = [p.primaryTypeDisplayName?.text || '', ...(p.types || []), name].join(' ');
        const cuisine = inferCuisineCategory(rawTypes, geo.countryCode);
        const priceTier = mapGooglePriceLevel(p.priceLevel, seed);
        const dailyMenu = buildLocalizedMenu(safeId, cuisine, priceTier, geo.currency);
        const avgPrice = Math.round(dailyMenu.reduce((s, d) => s + d.price, 0) / dailyMenu.length);
        const dietarySet = new Set<string>();
        dailyMenu.forEach((d) => d.dietaryTags.forEach((t) => dietarySet.add(t)));

        const rating = Number((p.rating ?? 4.2).toFixed(2));
        const reviewCount = Math.max(1, p.userRatingCount ?? 25);
        const sentimentScore = Math.min(99, Math.max(60, Math.round(rating * 19.2)));
        const spiceLevel: SpiceLevel =
          cuisine === 'South Indian' || cuisine === 'Thai & Southeast'
            ? 'bold'
            : cuisine === 'North Indian' || cuisine === 'Coastal Grill'
              ? 'medium'
              : 'mild';

        const googleReviews: GoogleReviewSnippet[] = (p.reviews ?? [])
          .filter((r) => r.text?.text)
          .slice(0, 4)
          .map((r) => ({
            author: r.authorAttribution?.displayName || 'Local Diner',
            rating: r.rating ?? rating,
            text: r.text!.text!.slice(0, 320),
            relativeTime: r.relativePublishTimeDescription,
          }));

        let priceRangeLabel: string | undefined;
        if (p.priceRange?.startPrice?.units && p.priceRange?.endPrice?.units) {
          priceRangeLabel = `${geo.currency.currencySymbol}${p.priceRange.startPrice.units}–${geo.currency.currencySymbol}${p.priceRange.endPrice.units}`;
        }

        const pLat = p.location!.latitude!;
        const pLng = p.location!.longitude!;
        return {
          id: safeId,
          name,
          cuisine,
          neighborhood: geo.neighborhood,
          address: (p.shortFormattedAddress || p.formattedAddress || `${geo.neighborhood}, ${geo.city}`).slice(0, 195),
          lat: pLat,
          lng: pLng,
          priceTier,
          avgPrice,
          rating,
          reviewCount,
          sentimentScore,
          prepMinutes: 12 + (seed % 18),
          spiceLevel,
          dietaryOptions: Array.from(dietarySet).slice(0, 8),
          dailyMenu,
          dimensionScores: {
            flavor: Math.min(99, Math.round(70 + rating * 5.2)),
            freshness: Math.min(99, Math.round(69 + rating * 5.1)),
            value: priceTier === '$' ? 92 : priceTier === '$$' ? 86 : 76,
            speed: 82 + (seed % 14),
            dietaryClarity: 80 + (seed % 15),
          },
          weeklyTrend: Array.from({ length: 7 }, (_, i) =>
            Number(Math.min(5, Math.max(3.2, rating - 0.08 + i * 0.015)).toFixed(2))
          ),
          imageKey: imageKeyForCuisine(cuisine),
          isActive: true,
          ownerId: 'system_places',
          source: 'google_places',
          countryCode: geo.countryCode,
          currencyCode: geo.currency.currencyCode,
          currencySymbol: geo.currency.currencySymbol,
          priceRangeLabel,
          openNow: p.regularOpeningHours?.openNow ?? null,
          googleMapsUri: p.googleMapsUri || `https://www.google.com/maps/search/?api=1&query=${pLat},${pLng}`,
          websiteUri: p.websiteUri,
          editorialSummary: p.editorialSummary?.text,
          googleReviews,
        };
      });

    return { restaurants, ok: true };
  } catch {
    return { restaurants: [], ok: false };
  }
}

interface OsmPlaceRaw {
  place_id: number;
  osm_type?: string;
  osm_id?: number;
  lat: string;
  lon: string;
  name?: string;
  display_name?: string;
  type?: string;
  category?: string;
  address?: {
    house_number?: string;
    road?: string;
    suburb?: string;
    neighbourhood?: string;
    city?: string;
    town?: string;
    state?: string;
  };
  extratags?: {
    cuisine?: string;
    opening_hours?: string;
    website?: string;
    'diet:vegetarian'?: string;
    'diet:vegan'?: string;
    'diet:halal'?: string;
  };
}

async function fetchNominatimNearby(
  lat: number,
  lng: number,
  radiusMeters: number,
  geo: GeoContext
): Promise<Restaurant[]> {
  const buildViewbox = (meters: number) => {
    const latDelta = meters / 111320;
    const lngDelta = meters / (111320 * Math.max(0.2, Math.cos((lat * Math.PI) / 180)));
    return `${(lng - lngDelta).toFixed(6)},${(lat + latDelta).toFixed(6)},${(lng + lngDelta).toFixed(6)},${(lat - latDelta).toFixed(6)}`;
  };

  const viewboxes = Array.from(
    new Set([buildViewbox(Math.min(radiusMeters, 1500)), buildViewbox(Math.max(radiusMeters, 2000))])
  );
  const terms = ['restaurant', 'cafe', 'fast_food'];

  const requests: Promise<OsmPlaceRaw[]>[] = [];
  for (const vb of viewboxes) {
    for (const term of terms) {
      const url = `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(term)}&limit=20&bounded=1&viewbox=${vb}&addressdetails=1&extratags=1`;
      requests.push(
        fetch(url, {
          headers: { 'User-Agent': 'foodie-discovery-app/1.0' },
          signal: AbortSignal.timeout(6500),
        })
          .then((r) => (r.ok ? (r.json() as Promise<OsmPlaceRaw[]>) : []))
          .catch(() => [])
      );
    }
  }

  const batches = await Promise.all(requests);
  const seen = new Set<string>();
  const out: Restaurant[] = [];

  for (const list of batches) {
    for (const item of list) {
      const pLat = Number(item.lat);
      const pLng = Number(item.lon);
      if (!Number.isFinite(pLat) || !Number.isFinite(pLng)) continue;

      const rawName = (item.name || item.display_name?.split(',')[0] || '').trim();
      if (!rawName || rawName.length < 2) continue;
      const dedupeKey = `${rawName.toLowerCase()}_${pLat.toFixed(4)}_${pLng.toFixed(4)}`;
      if (seen.has(dedupeKey)) continue;
      seen.add(dedupeKey);

      const safeId = sanitizeFirestoreId(`osm_${item.osm_type || 'n'}_${item.osm_id || item.place_id}`);
      const seed = hashSeed(safeId + rawName);
      const rawCuisine = [item.extratags?.cuisine || '', item.type || '', rawName].join(' ');
      const cuisine = inferCuisineCategory(rawCuisine, geo.countryCode);
      const priceTier: PriceTier = item.type === 'fast_food' || item.type === 'cafe' ? '$' : seed % 4 === 0 ? '$$$' : '$$';
      const dailyMenu = buildLocalizedMenu(safeId, cuisine, priceTier, geo.currency);
      const avgPrice = Math.round(dailyMenu.reduce((s, d) => s + d.price, 0) / dailyMenu.length);

      const dietarySet = new Set<string>();
      dailyMenu.forEach((d) => d.dietaryTags.forEach((t) => dietarySet.add(t)));
      if (item.extratags?.['diet:vegetarian'] === 'yes' || item.extratags?.['diet:vegetarian'] === 'only') {
        dietarySet.add('Vegetarian');
      }
      if (item.extratags?.['diet:vegan'] === 'yes' || item.extratags?.['diet:vegan'] === 'only') {
        dietarySet.add('Vegan');
      }
      if (item.extratags?.['diet:halal'] === 'yes' || item.extratags?.['diet:halal'] === 'only') {
        dietarySet.add('Halal');
      }

      const addrParts = [
        item.address?.house_number,
        item.address?.road,
        item.address?.suburb || item.address?.neighbourhood || geo.neighborhood,
        item.address?.city || item.address?.town || geo.city,
      ].filter(Boolean);

      const rating = Number((4.05 + ((seed % 75) / 100)).toFixed(2));
      const reviewCount = 24 + (seed % 190);
      const sentimentScore = Math.min(97, Math.round(rating * 19));
      const spiceLevel: SpiceLevel =
        cuisine === 'South Indian' || cuisine === 'Thai & Southeast'
          ? 'bold'
          : cuisine === 'North Indian' || cuisine === 'Coastal Grill'
            ? 'medium'
            : 'mild';

      out.push({
        id: safeId,
        name: rawName.slice(0, 115),
        cuisine,
        neighborhood: (item.address?.suburb || item.address?.neighbourhood || geo.neighborhood).slice(0, 75),
        address: (addrParts.join(', ') || item.display_name || `${geo.neighborhood}, ${geo.city}`).slice(0, 195),
        lat: pLat,
        lng: pLng,
        priceTier,
        avgPrice,
        rating,
        reviewCount,
        sentimentScore,
        prepMinutes: 10 + (seed % 18),
        spiceLevel,
        dietaryOptions: Array.from(dietarySet).slice(0, 8),
        dailyMenu,
        dimensionScores: {
          flavor: Math.min(98, Math.round(70 + rating * 5)),
          freshness: Math.min(98, Math.round(69 + rating * 5)),
          value: priceTier === '$' ? 92 : 84,
          speed: 80 + (seed % 14),
          dietaryClarity: 78 + (seed % 16),
        },
        weeklyTrend: Array.from({ length: 7 }, (_, i) =>
          Number(Math.min(5, Math.max(3.5, rating - 0.1 + i * 0.018)).toFixed(2))
        ),
        imageKey: imageKeyForCuisine(cuisine),
        isActive: true,
        ownerId: 'system_osm',
        source: 'openstreetmap',
        countryCode: geo.countryCode,
        currencyCode: geo.currency.currencyCode,
        currencySymbol: geo.currency.currencySymbol,
        priceRangeLabel: `${geo.currency.currencySymbol}${Math.round(avgPrice * 0.75)}–${geo.currency.currencySymbol}${Math.round(avgPrice * 1.45)}`,
        openNow: null,
        googleMapsUri: `https://www.google.com/maps/search/?api=1&query=${encodeURIComponent(`${rawName} ${geo.city}`)}`,
        websiteUri: item.extratags?.website,
        editorialSummary: item.extratags?.cuisine
          ? `Serving ${item.extratags.cuisine.replace(/;/g, ', ')} in ${item.address?.suburb || geo.neighborhood}.`
          : `Local dining spot in ${item.address?.suburb || geo.neighborhood}.`,
      });
    }
  }

  return out;
}

async function fetchGeminiMapsGroundedPlaces(
  lat: number,
  lng: number,
  geo: GeoContext
): Promise<Array<{ name: string; url: string }>> {
  const ai = getGeminiClient();
  if (!ai) return [];

  try {
    const interaction = await Promise.race([
      ai.interactions.create({
        model: 'gemini-4-hydrogen',
        store: false,
        input: `List the real restaurants and cafes closest to coordinates (${lat}, ${lng}) in ${geo.label}, starting from 10 meters outward.`,
        tools: [{ type: 'google_maps', latitude: lat, longitude: lng }],
      }),
      new Promise<null>((resolve) => setTimeout(() => resolve(null), 6500)),
    ]);

    if (!interaction) return [];

    const grounded: Array<{ name: string; url: string }> = [];
    const outputs = (interaction as unknown as { outputs?: Array<Record<string, unknown>> }).outputs ?? [];
    for (const out of outputs) {
      if (out['type'] === 'google_maps_result' && Array.isArray(out['result'])) {
        for (const place of out['result'] as Array<{ name?: string; url?: string }>) {
          if (place.name && place.url) {
            grounded.push({ name: place.name, url: place.url });
          }
        }
      } else if (out['type'] === 'text' && Array.isArray(out['annotations'])) {
        for (const ann of out['annotations'] as Array<{ source?: Array<{ type?: string; name?: string; url?: string }> }>) {
          if (ann.source && Array.isArray(ann.source)) {
            for (const src of ann.source) {
              if (src.type === 'place_citation' && src.name && src.url) {
                grounded.push({ name: src.name, url: src.url });
              }
            }
          }
        }
      }
    }
    return grounded;
  } catch {
    return [];
  }
}

app.get('/api/health', (_req: Request, res: Response) => {
  res.json({ status: 'ok', timestamp: new Date().toISOString() });
});

app.get('/api/config', (_req: Request, res: Response) => {
  const mapsApiKey = getMapsApiKey();
  const geminiConfigured = Boolean(process.env['GEMINI_API_KEY']?.trim());
  res.setHeader('Cache-Control', 'no-store');
  res.json({
    mapsApiKeyConfigured: Boolean(mapsApiKey),
    mapsApiKey,
    geminiConfigured,
  });
});

app.get('/api/places/geocode', verifyFirebaseBearer, async (req: AuthedRequest, res: Response) => {
  const q = typeof req.query['q'] === 'string' ? req.query['q'].trim().slice(0, 180) : '';
  if (!q) {
    res.status(400).json({ error: 'Search location query "q" is required.' });
    return;
  }

  const mapsKey = getMapsApiKey();
  if (mapsKey) {
    try {
      const gRes = await fetch(
        `https://maps.googleapis.com/maps/api/geocode/json?address=${encodeURIComponent(q)}&key=${encodeURIComponent(mapsKey)}`,
        { signal: AbortSignal.timeout(5000) }
      );
      if (gRes.ok) {
        const gData = (await gRes.json()) as {
          status?: string;
          results?: Array<{
            formatted_address?: string;
            geometry?: { location?: { lat: number; lng: number } };
            address_components?: Array<{ long_name: string; short_name: string; types: string[] }>;
          }>;
        };
        const hit = gData.results?.[0];
        if (gData.status === 'OK' && hit?.geometry?.location) {
          const countryComp = hit.address_components?.find((c) => c.types.includes('country'));
          const countryCode = countryComp?.short_name || 'US';
          const countryName = countryComp?.long_name || 'United States';
          res.json({
            lat: hit.geometry.location.lat,
            lng: hit.geometry.location.lng,
            label: hit.formatted_address || q,
            countryCode,
            countryName,
            currency: getCurrencyForCountry(countryCode, countryName),
          });
          return;
        }
      }
    } catch {
      // Fallback to Nominatim forward search
    }
  }

  try {
    const nRes = await fetch(
      `https://nominatim.openstreetmap.org/search?format=jsonv2&q=${encodeURIComponent(q)}&limit=1&addressdetails=1`,
      {
        headers: { 'User-Agent': 'foodie-discovery-app/1.0' },
        signal: AbortSignal.timeout(6000),
      }
    );
    if (nRes.ok) {
      const rows = (await nRes.json()) as Array<{
        lat: string;
        lon: string;
        display_name?: string;
        address?: {
          suburb?: string;
          neighbourhood?: string;
          city?: string;
          town?: string;
          state?: string;
          country?: string;
          country_code?: string;
        };
      }>;
      const hit = rows[0];
      if (hit) {
        const lat = Number(hit.lat);
        const lng = Number(hit.lon);
        const addr = hit.address ?? {};
        const countryCode = (addr.country_code || 'US').toUpperCase();
        const countryName = addr.country || 'United States';
        const locality = addr.suburb || addr.neighbourhood || addr.city || addr.town || addr.state || q;
        res.json({
          lat,
          lng,
          label: `${locality}, ${countryName}`,
          countryCode,
          countryName,
          currency: getCurrencyForCountry(countryCode, countryName),
        });
        return;
      }
    }
  } catch {
    // Error handled below
  }

  res.status(404).json({ error: `Could not locate "${q}". Try adding a neighborhood or city name.` });
});

app.post('/api/places/nearby', verifyFirebaseBearer, async (req: AuthedRequest, res: Response) => {
  try {
    const body = req.body as {
      lat?: unknown;
      lng?: unknown;
      minDistanceMeters?: unknown;
      maxDistanceMeters?: unknown;
    };

    const lat = Number(body.lat);
    const lng = Number(body.lng);
    if (!Number.isFinite(lat) || !Number.isFinite(lng) || Math.abs(lat) > 90 || Math.abs(lng) > 180) {
      res.status(400).json({ error: 'Valid latitude and longitude coordinates are required.' });
      return;
    }

    const minDistanceMeters = Math.max(10, Math.min(2000, Number(body.minDistanceMeters) || 10));
    const maxDistanceMeters = Math.max(300, Math.min(15000, Number(body.maxDistanceMeters) || 5000));

    const geo = await reverseGeocodeContext(lat, lng);

    // 1. Try Google Places API (New) first
    const googleResult = await fetchGooglePlacesNearby(lat, lng, maxDistanceMeters, geo);
    let places = googleResult.restaurants;
    let source = googleResult.ok && places.length > 0 ? 'google_places' : 'openstreetmap';

    // 2. Supplement or fallback with Nominatim real local venues + Gemini Google Maps grounding
    let groundedPlaces: Array<{ name: string; url: string }> = [];
    if (!googleResult.ok || places.length < 6) {
      const [osmPlaces, geminiMapsLinks] = await Promise.all([
        fetchNominatimNearby(lat, lng, maxDistanceMeters, geo),
        fetchGeminiMapsGroundedPlaces(lat, lng, geo),
      ]);
      groundedPlaces = geminiMapsLinks;

      if (places.length === 0) {
        places = osmPlaces;
      } else {
        const existingNames = new Set(places.map((p) => p.name.toLowerCase()));
        for (const op of osmPlaces) {
          if (!existingNames.has(op.name.toLowerCase())) {
            places.push(op);
          }
        }
      }

      // Attach verified Google Maps URLs discovered by Gemini grounding when name matches
      if (groundedPlaces.length > 0) {
        if (source === 'openstreetmap' && places.length > 0) {
          source = 'google_maps_and_osm';
        }
        for (const rest of places) {
          const match = groundedPlaces.find(
            (gp) =>
              rest.name.toLowerCase().includes(gp.name.toLowerCase()) ||
              gp.name.toLowerCase().includes(rest.name.toLowerCase())
          );
          if (match) {
            rest.googleMapsUri = match.url;
          }
        }
      }
    }

    // Attach distanceMeters, filter >= minDistanceMeters (10 m outward), sort closest first
    const withDist = places
      .map((r) => ({
        restaurant: r,
        dist: haversineMeters(lat, lng, r.lat, r.lng),
      }))
      .sort((a, b) => a.dist - b.dist);

    let filtered = withDist.filter((item) => item.dist >= minDistanceMeters && item.dist <= maxDistanceMeters);
    if (filtered.length === 0) {
      filtered = withDist.filter((item) => item.dist >= minDistanceMeters).slice(0, 25);
    }
    if (filtered.length === 0) {
      filtered = withDist.slice(0, 20);
    }

    res.json({
      geo,
      source,
      minDistanceMeters,
      maxDistanceMeters,
      groundedPlaces,
      restaurants: filtered.map((item) => item.restaurant),
    });
  } catch (error) {
    console.error('Nearby places lookup error:', error);
    res.status(500).json({ error: 'Unable to look up nearby real restaurants right now.' });
  }
});

app.post('/api/ai/recommend', verifyFirebaseBearer, async (req: AuthedRequest, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to enable AI concierge recommendations.',
    });
    return;
  }

  try {
    const body = req.body as {
      query?: unknown;
      userProfile?: unknown;
      candidates?: unknown;
      locationLabel?: unknown;
      currency?: Partial<CurrencyProfile>;
    };

    const userQuery = typeof body.query === 'string' ? body.query.slice(0, 400).trim() : '';
    const locationLabel = typeof body.locationLabel === 'string' ? body.locationLabel.slice(0, 120) : 'Nearby';
    const candidates = Array.isArray(body.candidates) ? body.candidates.slice(0, 12) : [];
    const currencyCode = typeof body.currency?.currencyCode === 'string' ? body.currency.currencyCode : 'USD';
    const currencySymbol = typeof body.currency?.currencySymbol === 'string' ? body.currency.currencySymbol : '$';
    const countryName = typeof body.currency?.countryName === 'string' ? body.currency.countryName : 'Local Area';

    if (candidates.length === 0) {
      res.status(400).json({ error: 'No nearby real restaurant candidates provided for recommendation.' });
      return;
    }

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction: `You are the live trained Gemini culinary recommendation engine for foodie. Always refer to venues as Restaurants. The user is located in ${countryName} (${locationLabel}), where local prices are in ${currencyCode} (${currencySymbol}). Rank and explain dishes strictly from the provided real nearby restaurants, preserving exact distance in meters/km and quoting ALL prices strictly in ${currencyCode} (${currencySymbol})—never in USD unless the location is in the US.`,
      input: JSON.stringify({
        cravingQuery: userQuery || 'Best nearby meal starting from 10m outward matching my dietary profile',
        locationLabel,
        localCurrency: { currencyCode, currencySymbol, countryName },
        userPreferences: body.userProfile ?? {},
        nearbyRestaurants: candidates,
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            headline: { type: 'string', description: 'Short 6-10 word personalized recommendation headline.' },
            summary: { type: 'string', description: 'Concise 2-sentence overview of why these real nearby restaurants fit.' },
            picks: {
              type: 'array',
              items: {
                type: 'object',
                properties: {
                  restaurantId: { type: 'string' },
                  restaurantName: { type: 'string' },
                  dishName: { type: 'string' },
                  price: { type: 'number' },
                  dietaryFit: { type: 'string' },
                  reason: { type: 'string' },
                },
                required: ['restaurantId', 'restaurantName', 'dishName', 'price', 'dietaryFit', 'reason'],
              },
            },
            diningTip: { type: 'string', description: 'One practical tip on ordering or timing in local currency.' },
          },
          required: ['headline', 'summary', 'picks', 'diningTip'],
        },
      },
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Gemini returned an empty recommendation response.' });
      return;
    }

    const parsed = JSON.parse(text) as Record<string, unknown>;
    res.json({
      ...parsed,
      modelUsed: 'gemini-4-hydrogen',
    });
  } catch (error) {
    console.error('Gemini recommendation error:', error);
    const message = error instanceof Error ? error.message : 'Failed to generate AI recommendations.';
    res.status(500).json({ error: message });
  }
});

app.post('/api/ai/analyze-restaurant', verifyFirebaseBearer, async (req: AuthedRequest, res: Response) => {
  const ai = getGeminiClient();
  if (!ai) {
    res.status(503).json({
      error: 'Gemini API key is not configured yet. Add GEMINI_API_KEY in Settings > Secrets to generate AI restaurant intelligence.',
    });
    return;
  }

  try {
    const body = req.body as {
      restaurant?: unknown;
      recentReviews?: unknown;
      userProfile?: unknown;
      currency?: Partial<CurrencyProfile>;
    };

    if (!body.restaurant || typeof body.restaurant !== 'object') {
      res.status(400).json({ error: 'Restaurant payload is required.' });
      return;
    }

    const recentReviews = Array.isArray(body.recentReviews) ? body.recentReviews.slice(0, 12) : [];
    const currencyCode = typeof body.currency?.currencyCode === 'string' ? body.currency.currencyCode : 'USD';
    const currencySymbol = typeof body.currency?.currencySymbol === 'string' ? body.currency.currencySymbol : '$';

    const interaction = await ai.interactions.create({
      model: 'gemini-4-hydrogen',
      store: false,
      system_instruction: `You are a restaurant quality and menu analyst for foodie. Always refer to venues as Restaurants. Quote all monetary values strictly in ${currencyCode} (${currencySymbol}). Analyze the venue details, menu, dietary breadth, value ratio, and real reviews concisely using only the provided data.`,
      input: JSON.stringify({
        restaurant: body.restaurant,
        localCurrency: { currencyCode, currencySymbol },
        recentReviews,
        userPreferences: body.userProfile ?? {},
      }),
      response_format: {
        type: 'text',
        mime_type: 'application/json',
        schema: {
          type: 'object',
          properties: {
            executiveSummary: { type: 'string' },
            standoutDish: { type: 'string' },
            dietaryAssessment: { type: 'string' },
            sentimentDrivers: {
              type: 'array',
              items: { type: 'string' },
            },
            valueVerdict: { type: 'string' },
          },
          required: ['executiveSummary', 'standoutDish', 'dietaryAssessment', 'sentimentDrivers', 'valueVerdict'],
        },
      },
    });

    const text = interaction.output_text?.trim();
    if (!text) {
      res.status(502).json({ error: 'Gemini returned an empty analysis response.' });
      return;
    }

    const parsed = JSON.parse(text) as Record<string, unknown>;
    res.json({
      ...parsed,
      modelUsed: 'gemini-4-hydrogen',
    });
  } catch (error) {
    console.error('Gemini restaurant analysis error:', error);
    const message = error instanceof Error ? error.message : 'Failed to analyze restaurant.';
    res.status(500).json({ error: message });
  }
});

// Serve static browser build assets with long cache lifetimes
app.use(
  express.static(browserDistFolder, {
    maxAge: '1y',
    index: false,
    redirect: false,
  })
);

// Angular SSR / client-shell fallback
app.use((req: Request, res: Response, next: NextFunction) => {
  angularApp
    .handle(req)
    .then((response) => (response ? writeResponseToNodeResponse(response, res) : next()))
    .catch(next);
});

if (isMainModule(import.meta.url) || process.env['pm_id']) {
  const port = Number(process.env['DEFAULT_APP_PORT'] || process.env['PORT'] || 3000);
  app.listen(port, '0.0.0.0', () => {
    console.log(`foodie server listening on http://0.0.0.0:${port}`);
  });
}

export const reqHandler = createNodeRequestHandler(app);
