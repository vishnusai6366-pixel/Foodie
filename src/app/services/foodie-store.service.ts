import { DestroyRef, Injectable, PLATFORM_ID, computed, inject, signal } from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import {
  type User,
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  addDoc,
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  orderBy,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
} from 'firebase/firestore';
import {
  OperationType,
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  testFirestoreConnection,
} from '../../lib/firebase';
import { CITY_HUBS } from '../data/migrated-catalog';
import type {
  AiRecommendationResponse,
  AiRestaurantAnalysis,
  CurrencyProfile,
  DailyDish,
  MatchFeedbackChoice,
  PriceTier,
  RatingSnapshot,
  Restaurant,
  ReviewFeedback,
  ScoredRestaurant,
  SpiceLevel,
  UserProfile,
} from '../models/restaurant.models';
import {
  convertAmountWithRates,
  formatIsoPrice,
  getCurrencyForCountry,
} from '../utils/currency.util';
import { RecommendationService } from './recommendation.service';

@Injectable({ providedIn: 'root' })
export class FoodieStoreService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly recommender = inject(RecommendationService);

  readonly authReady = signal(false);
  readonly currentUser = signal<User | null>(null);
  readonly userProfile = signal<UserProfile | null>(null);
  readonly isAdminUser = signal(false);

  readonly nearbyRestaurants = signal<Restaurant[]>([]);
  readonly firestoreOverrides = signal<Map<string, Restaurant>>(new Map());
  readonly liveReviews = signal<ReviewFeedback[]>([]);
  readonly groundedLinks = signal<Array<{ name: string; url: string }>>([]);

  readonly loadingPlaces = signal(false);
  readonly placesError = signal<string | null>(null);
  readonly placesSource = signal<string>('live');
  readonly placesProviderStatus = signal<string>('');
  readonly lastPlacesUpdatedAt = signal<string | null>(null);
  readonly dataReady = signal(false);
  readonly syncError = signal<string | null>(null);

  // Location, Radius & Currency
  readonly activeHubId = signal<string>('blr');
  readonly userLat = signal<number>(CITY_HUBS[0].lat);
  readonly userLng = signal<number>(CITY_HUBS[0].lng);
  readonly locationLabel = signal<string>('Bengaluru, India');
  readonly usingLiveGps = signal<boolean>(false);
  readonly currency = signal<CurrencyProfile>(getCurrencyForCountry('IN', 'India'));
  readonly displayCurrencyCode = signal<string>('LOCAL');
  readonly fxRates = signal<Record<string, number> | null>(null);
  readonly fxUpdatedAt = signal<string | null>(null);
  readonly fxError = signal<string | null>(null);

  readonly minDistanceMeters = signal<number>(10);
  readonly maxDistanceMeters = signal<number>(5000);

  readonly searchQuery = signal<string>('');
  readonly selectedCuisine = signal<string>('All');
  readonly selectedDietary = signal<string>('All');
  readonly sortMode = signal<'recommended_nearby' | 'nearest_only' | 'top_rated'>('recommended_nearby');

  readonly mapsApiKey = signal<string>('');
  readonly mapsConfigured = signal<boolean>(false);
  readonly geminiConfigured = signal<boolean>(false);
  readonly geminiModel = signal<string>('gemini-4-hydrogen');

  private unsubRestaurants: (() => void) | null = null;
  private unsubReviews: (() => void) | null = null;
  private unsubAuth: (() => void) | null = null;
  private periodicRefreshHandle: ReturnType<typeof setInterval> | null = null;

  readonly isSignedIn = computed(() => Boolean(this.currentUser()));
  readonly isEmailVerified = computed(() => Boolean(this.currentUser()?.emailVerified));

  // Merge real nearby restaurants with any live Firestore menu edits or ratings
  readonly restaurants = computed<Restaurant[]>(() => {
    const overrides = this.firestoreOverrides();
    return this.nearbyRestaurants().map((r) => {
      const ov = overrides.get(r.id);
      if (!ov) return r;
      const mergedMenu = Array.isArray(ov.dailyMenu) && ov.dailyMenu.length > 0 ? ov.dailyMenu : r.dailyMenu;
      const hasMenu = mergedMenu.length > 0;
      return {
        ...r,
        ownerId: ov.ownerId || r.ownerId,
        dailyMenu: mergedMenu,
        hasVerifiedMenu: hasMenu ? (ov.hasVerifiedMenu ?? true) : false,
        menuType: hasMenu ? (ov.menuType ?? 'regular') : 'unavailable',
        menuSource: hasMenu ? (ov.menuSource ?? 'owner') : 'none',
        menuUpdatedAt: ov.menuUpdatedAt ?? r.menuUpdatedAt,
        dietaryOptions: ov.dietaryOptions?.length ? ov.dietaryOptions : r.dietaryOptions,
        avgPrice: ov.avgPrice ?? r.avgPrice,
        rating: ov.rating ?? r.rating,
        reviewCount: Math.max(r.reviewCount, ov.reviewCount ?? 0),
        hasVerifiedRating: ov.hasVerifiedRating ?? r.hasVerifiedRating,
      };
    });
  });

  readonly totalCommunityReviews = computed(() => this.liveReviews().length);

  readonly rankedRestaurants = computed<ScoredRestaurant[]>(() => {
    const profile: UserProfile = this.userProfile() ?? {
      uid: this.currentUser()?.uid ?? 'guest',
      email: this.currentUser()?.email ?? '',
      displayName: this.currentUser()?.displayName ?? 'Foodie Explorer',
      preferredCuisines: ['North Indian', 'South Indian', 'Mediterranean'],
      dietaryTags: ['Vegetarian'],
      budgetTier: '$$',
      spiceTolerance: 'medium',
      modelWeights: this.recommender.defaultWeights,
      feedbackCount: 0,
    };

    const q = this.searchQuery().trim().toLowerCase();
    const cuisineFilter = this.selectedCuisine();
    const dietaryFilter = this.selectedDietary();

    const filtered = this.restaurants().filter((r) => {
      if (cuisineFilter !== 'All' && !r.cuisine.toLowerCase().includes(cuisineFilter.toLowerCase())) {
        return false;
      }
      if (
        dietaryFilter !== 'All' &&
        !r.dietaryOptions.some((opt) => opt.toLowerCase().includes(dietaryFilter.toLowerCase()))
      ) {
        return false;
      }
      if (q) {
        const hay = `${r.name} ${r.cuisine} ${r.neighborhood} ${r.address} ${r.dailyMenu.map((d) => d.name).join(' ')}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });

    return this.recommender.rankRestaurants(
      filtered,
      this.userLat(),
      this.userLng(),
      profile,
      this.sortMode(),
      this.currency(),
      this.liveReviews()
    );
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      void this.loadRuntimeConfig();
      this.initAuthObserver();
      this.periodicRefreshHandle = setInterval(() => {
        if (this.isSignedIn() && this.isEmailVerified() && !this.loadingPlaces()) {
          void this.loadNearbyPlaces(this.userLat(), this.userLng(), true);
        }
      }, 5 * 60 * 1000);
      this.destroyRef.onDestroy(() => {
        this.teardownListeners();
        if (this.periodicRefreshHandle) {
          clearInterval(this.periodicRefreshHandle);
          this.periodicRefreshHandle = null;
        }
      });
    }
  }

  canEditRestaurantMenu(restaurant: Restaurant): boolean {
    const user = this.currentUser();
    if (!user || !user.emailVerified) return false;
    if (this.isAdminUser()) return true;
    return restaurant.ownerId === user.uid && restaurant.ownerId !== 'system_places' && restaurant.ownerId !== 'system_osm';
  }

  formatDisplayPrice(
    amount: number | null | undefined,
    sourceCurrencyCode?: string
  ): { text: string; convertedNote: string | null } {
    if (amount == null || !Number.isFinite(amount)) {
      return { text: 'Price unavailable', convertedNote: null };
    }
    const baseCode = (sourceCurrencyCode || this.currency().currencyCode || 'USD').toUpperCase();
    const prefCode = this.displayCurrencyCode();
    if (!prefCode || prefCode === 'LOCAL' || prefCode === baseCode) {
      return {
        text: formatIsoPrice(amount, baseCode),
        convertedNote: null,
      };
    }

    const res = convertAmountWithRates(amount, baseCode, prefCode, this.fxRates());
    if (!res.converted) {
      return {
        text: formatIsoPrice(amount, baseCode),
        convertedNote: null,
      };
    }
    return {
      text: formatIsoPrice(res.amount, res.currencyCode),
      convertedNote: `Converted from ${formatIsoPrice(amount, baseCode)}`,
    };
  }

  async setDisplayCurrency(code: string): Promise<void> {
    this.displayCurrencyCode.set(code);
    if (code !== 'LOCAL' && !this.fxRates()) {
      await this.loadExchangeRates();
    }
    const user = this.currentUser();
    const profile = this.userProfile();
    if (user && profile) {
      try {
        await updateDoc(doc(db, 'users', user.uid), {
          preferredCurrencyCode: code,
          updatedAt: serverTimestamp(),
        });
        this.userProfile.set({ ...profile, preferredCurrencyCode: code });
      } catch {
        // Non-blocking preference update
      }
    }
  }

  async loadExchangeRates(): Promise<void> {
    this.fxError.set(null);
    try {
      const res = await fetch('/api/currency/rates');
      const data = (await res.json()) as {
        available?: boolean;
        rates?: Record<string, number>;
        updatedAt?: string;
        error?: string;
      };
      if (!res.ok || !data.available || !data.rates) {
        this.fxError.set(data.error || 'Exchange rates currently unavailable.');
        return;
      }
      this.fxRates.set(data.rates);
      this.fxUpdatedAt.set(data.updatedAt ?? null);
    } catch {
      this.fxError.set('Unable to reach exchange rate service.');
    }
  }

  private async loadRuntimeConfig(): Promise<void> {
    try {
      const res = await fetch('/api/config');
      if (res.ok) {
        const cfg = (await res.json()) as {
          mapsApiKeyConfigured?: boolean;
          mapsApiKey?: string;
          geminiConfigured?: boolean;
          geminiModel?: string;
        };
        this.mapsConfigured.set(Boolean(cfg.mapsApiKeyConfigured));
        this.mapsApiKey.set(cfg.mapsApiKey ?? '');
        this.geminiConfigured.set(Boolean(cfg.geminiConfigured));
        if (cfg.geminiModel) {
          this.geminiModel.set(cfg.geminiModel);
        }
      }
    } catch {
      // Non-blocking config check
    }
  }

  private async ensureVerifiedTokenClaim(user: User, force = false): Promise<void> {
    if (force) {
      await user.getIdToken(true);
      return;
    }
    const tokenResult = await user.getIdTokenResult();
    if (user.emailVerified && tokenResult.claims['email_verified'] !== true) {
      await user.getIdToken(true);
    }
  }

  private formatSyncErrorMessage(error: unknown): string {
    const raw = error instanceof Error ? error.message : String(error);
    if (raw.startsWith('{')) {
      try {
        const parsed = JSON.parse(raw) as { error?: string };
        if (parsed.error?.includes('Missing or insufficient permissions')) {
          return 'Cloud Firestore permission check failed. Please sign out and sign back in or click Retry Cloud Sync.';
        }
        return parsed.error || 'Unable to sync with Google Cloud Firestore.';
      } catch {
        // Fallback to raw text
      }
    }
    return raw || 'Unable to sync with Google Cloud Firestore.';
  }

  private initAuthObserver(): void {
    this.unsubAuth = onAuthStateChanged(auth, async (user) => {
      this.currentUser.set(user);
      this.authReady.set(true);

      if (user && user.emailVerified) {
        await this.ensureVerifiedTokenClaim(user);
        await testFirestoreConnection();
        await this.checkAdminStatus(user);
        await this.bootstrapCloudWorkspace(user);
      } else {
        this.teardownDataListeners();
        this.userProfile.set(null);
        this.isAdminUser.set(false);
      }
    });
  }

  private async checkAdminStatus(user: User): Promise<void> {
    if ((user.email || '').toLowerCase() === 'vishnusai6366@gmail.com') {
      this.isAdminUser.set(true);
      return;
    }
    try {
      const snap = await getDoc(doc(db, 'admins', user.uid));
      this.isAdminUser.set(snap.exists());
    } catch {
      this.isAdminUser.set(false);
    }
  }

  async refreshAuthUser(): Promise<boolean> {
    if (!auth.currentUser) return false;
    await auth.currentUser.reload();
    const refreshed = auth.currentUser;
    if (refreshed && refreshed.emailVerified) {
      await this.ensureVerifiedTokenClaim(refreshed, true);
    }
    this.currentUser.set(refreshed);
    if (refreshed && refreshed.emailVerified) {
      await this.checkAdminStatus(refreshed);
      await this.bootstrapCloudWorkspace(refreshed);
      return true;
    }
    return false;
  }

  private async bootstrapCloudWorkspace(user: User): Promise<void> {
    this.syncError.set(null);
    try {
      await this.ensureVerifiedTokenClaim(user);
      this.attachLiveListeners();
      await this.ensureUserProfile(user);

      let usedAutoGps = false;
      if (isPlatformBrowser(this.platformId) && navigator.permissions && navigator.geolocation) {
        try {
          const perm = await navigator.permissions.query({ name: 'geolocation' });
          if (perm.state === 'granted') {
            await this.detectLiveLocation();
            usedAutoGps = true;
          }
        } catch {
          // Permissions API unavailable; proceed with current anchor
        }
      }

      if (!usedAutoGps && this.nearbyRestaurants().length === 0) {
        await this.loadNearbyPlaces(this.userLat(), this.userLng());
      }
    } catch (error) {
      this.syncError.set(this.formatSyncErrorMessage(error));
      this.dataReady.set(true);
    }
  }

  async resyncCloudDatabase(): Promise<void> {
    const user = this.currentUser();
    if (!user) {
      throw new Error('Verified sign-in required to sync Cloud Firestore.');
    }
    await user.reload();
    if (!user.emailVerified) {
      throw new Error('Verified sign-in required to sync Cloud Firestore.');
    }
    await this.ensureVerifiedTokenClaim(user, true);
    await this.bootstrapCloudWorkspace(user);
    await this.loadNearbyPlaces(this.userLat(), this.userLng(), true);
  }

  private async ensureUserProfile(user: User): Promise<void> {
    const userPath = `users/${user.uid}`;
    const ref = doc(db, 'users', user.uid);

    let existingSnap;
    try {
      existingSnap = await getDoc(ref);
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }

    if (existingSnap.exists()) {
      const data = existingSnap.data() as UserProfile;
      this.userProfile.set(data);
      if (data.preferredCurrencyCode && data.preferredCurrencyCode !== 'LOCAL') {
        this.displayCurrencyCode.set(data.preferredCurrencyCode);
        void this.loadExchangeRates();
      }
      return;
    }

    const fresh: UserProfile = {
      uid: user.uid,
      email: (user.email ?? '').slice(0, 200),
      displayName: (user.displayName || user.email?.split('@')[0] || 'Foodie Member').slice(0, 80),
      preferredCuisines: ['North Indian', 'South Indian', 'Mediterranean'],
      dietaryTags: ['Vegetarian', 'High-Protein'],
      budgetTier: '$$',
      spiceTolerance: 'medium',
      preferredCurrencyCode: 'LOCAL',
      modelWeights: this.recommender.defaultWeights,
      feedbackCount: 0,
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };

    try {
      await setDoc(ref, fresh);
    } catch (error) {
      const errMsg = error instanceof Error ? error.message : String(error);
      if (errMsg.toLowerCase().includes('permission') || errMsg.includes('PERMISSION_DENIED')) {
        await user.getIdToken(true);
        await new Promise((resolve) => setTimeout(resolve, 250));
        try {
          await setDoc(ref, fresh);
        } catch (retryError) {
          handleFirestoreError(retryError, OperationType.CREATE, userPath);
        }
      } else {
        handleFirestoreError(error, OperationType.CREATE, userPath);
      }
    }

    try {
      const created = await getDoc(ref);
      if (created.exists()) {
        this.userProfile.set(created.data() as UserProfile);
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, userPath);
    }
  }

  private attachLiveListeners(): void {
    this.teardownDataListeners();

    const restQuery = query(
      collection(db, 'restaurants'),
      where('isActive', '==', true),
      limit(150)
    );
    this.unsubRestaurants = onSnapshot(
      restQuery,
      (snap) => {
        const nextMap = new Map<string, Restaurant>();
        for (const d of snap.docs) {
          const data = d.data() as Restaurant;
          nextMap.set(d.id, data);
        }
        this.firestoreOverrides.set(nextMap);
      },
      (error) => {
        this.syncError.set(
          error instanceof Error ? error.message : 'Unable to sync Restaurant updates from Firestore.'
        );
      }
    );

    const revQuery = query(
      collection(db, 'reviews'),
      where('isPublished', '==', true),
      limit(80)
    );
    this.unsubReviews = onSnapshot(
      revQuery,
      (snap) => {
        const rows = snap.docs
          .map((d) => ({
            id: d.id,
            ...(d.data() as Omit<ReviewFeedback, 'id'>),
          }))
          .sort((a, b) => {
            const ta = (a.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
            const tb = (b.createdAt as { toMillis?: () => number } | undefined)?.toMillis?.() ?? 0;
            return tb - ta;
          });
        this.liveReviews.set(rows);
      },
      (error) => {
        this.syncError.set(
          error instanceof Error ? error.message : 'Unable to stream live reviews.'
        );
      }
    );
  }

  private teardownDataListeners(): void {
    this.unsubRestaurants?.();
    this.unsubRestaurants = null;
    this.unsubReviews?.();
    this.unsubReviews = null;
  }

  private teardownListeners(): void {
    this.teardownDataListeners();
    this.unsubAuth?.();
    this.unsubAuth = null;
  }

  // --- Auth Actions ---
  async loginWithGoogle(): Promise<void> {
    await signInWithPopup(auth, googleProvider);
  }

  async loginWithEmail(email: string, password: string): Promise<void> {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }

  async registerWithEmail(displayName: string, email: string, password: string): Promise<void> {
    const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
    if (displayName.trim()) {
      await updateProfile(cred.user, { displayName: displayName.trim().slice(0, 80) });
    }
    await sendEmailVerification(cred.user);
  }

  async resendVerificationEmail(): Promise<void> {
    if (auth.currentUser) {
      await sendEmailVerification(auth.currentUser);
    }
  }

  async sendPasswordReset(email: string): Promise<void> {
    await sendPasswordResetEmail(auth, email.trim());
  }

  async logout(): Promise<void> {
    this.teardownDataListeners();
    await signOut(auth);
  }

  // --- Real Nearby Places, Geocoding & Radius Controls ---
  async loadNearbyPlaces(lat: number, lng: number, forceRefresh = false): Promise<void> {
    this.loadingPlaces.set(true);
    this.placesError.set(null);
    try {
      const res = await this.authFetch('/api/places/nearby', {
        lat,
        lng,
        minDistanceMeters: this.minDistanceMeters(),
        maxDistanceMeters: this.maxDistanceMeters(),
        forceRefresh,
      });
      let data: {
        error?: string;
        source?: string;
        providerStatus?: string;
        fetchedAt?: string;
        geo?: {
          label?: string;
          countryCode?: string;
          countryName?: string;
          currency?: CurrencyProfile;
        };
        groundedPlaces?: Array<{ name: string; url: string }>;
        restaurants?: Restaurant[];
      } = {};
      try {
        data = (await res.json()) as typeof data;
      } catch {
        data = { error: `Server response error (${res.status} ${res.statusText})` };
      }

      if (!res.ok) {
        throw new Error(data.error || `Could not load nearby real restaurants (${res.status}).`);
      }

      if (data.geo?.currency) {
        this.currency.set(data.geo.currency);
      } else if (data.geo?.countryCode) {
        this.currency.set(getCurrencyForCountry(data.geo.countryCode, data.geo.countryName));
      }
      if (data.geo?.label) {
        this.locationLabel.set(data.geo.label);
      }

      this.placesSource.set(data.source || 'live');
      this.placesProviderStatus.set(data.providerStatus || '');
      this.lastPlacesUpdatedAt.set(data.fetchedAt || new Date().toISOString());
      this.groundedLinks.set(data.groundedPlaces ?? []);
      this.nearbyRestaurants.set(data.restaurants ?? []);
      this.dataReady.set(true);
    } catch (error) {
      this.placesError.set(
        error instanceof Error ? error.message : 'Unable to fetch nearby real restaurants.'
      );
      this.dataReady.set(true);
    } finally {
      this.loadingPlaces.set(false);
    }
  }

  async selectCityHub(hubId: string): Promise<void> {
    const hub = CITY_HUBS.find((h) => h.id === hubId);
    if (!hub) return;
    this.activeHubId.set(hub.id);
    this.userLat.set(hub.lat);
    this.userLng.set(hub.lng);
    this.locationLabel.set(`${hub.name}, ${hub.country}`);
    this.currency.set(getCurrencyForCountry(hub.countryCode, hub.country));
    this.usingLiveGps.set(false);
    await this.loadNearbyPlaces(hub.lat, hub.lng);
  }

  async searchLocation(locationQuery: string): Promise<string> {
    const clean = locationQuery.trim();
    if (!clean) throw new Error('Enter a street, neighborhood, or city.');
    this.loadingPlaces.set(true);
    this.placesError.set(null);

    try {
      await auth.authStateReady();
      const user = auth.currentUser;
      if (!user) throw new Error('Sign in required.');
      const token = await user.getIdToken();

      const res = await fetch(`/api/places/geocode?q=${encodeURIComponent(clean)}`, {
        headers: { Authorization: `Bearer ${token}` },
      });
      const data = (await res.json()) as {
        error?: string;
        lat?: number;
        lng?: number;
        label?: string;
        countryCode?: string;
        countryName?: string;
        currency?: CurrencyProfile;
      };
      if (!res.ok || data.lat == null || data.lng == null) {
        throw new Error(data.error || `Could not locate "${clean}".`);
      }

      this.activeHubId.set('custom');
      this.usingLiveGps.set(false);
      this.userLat.set(data.lat);
      this.userLng.set(data.lng);
      this.locationLabel.set(data.label || clean);
      this.currency.set(data.currency ?? getCurrencyForCountry(data.countryCode, data.countryName));
      await this.loadNearbyPlaces(data.lat, data.lng);
      return this.locationLabel();
    } catch (error) {
      this.loadingPlaces.set(false);
      throw error;
    }
  }

  async setRadiusRange(maxMeters: number): Promise<void> {
    this.maxDistanceMeters.set(maxMeters);
    await this.loadNearbyPlaces(this.userLat(), this.userLng());
  }

  detectLiveLocation(): Promise<string> {
    return new Promise((resolve, reject) => {
      if (!isPlatformBrowser(this.platformId) || !navigator.geolocation) {
        reject(new Error('Geolocation is not supported by your browser.'));
        return;
      }
      navigator.geolocation.getCurrentPosition(
        async (pos) => {
          const lat = Number(pos.coords.latitude.toFixed(6));
          const lng = Number(pos.coords.longitude.toFixed(6));
          this.activeHubId.set('gps');
          this.userLat.set(lat);
          this.userLng.set(lng);
          this.usingLiveGps.set(true);
          this.locationLabel.set(`Live GPS (${lat.toFixed(4)}, ${lng.toFixed(4)})`);
          await this.loadNearbyPlaces(lat, lng);
          resolve(this.locationLabel());
        },
        (err) => {
          reject(new Error(err.message || 'Location permission was declined.'));
        },
        { enableHighAccuracy: true, timeout: 10000, maximumAge: 30000 }
      );
    });
  }

  // --- Historical Rating Snapshots (Genuine Over-Time Collection) ---
  async loadRatingHistory(restaurant: Restaurant): Promise<RatingSnapshot[]> {
    const restId = restaurant.id;
    const histRef = collection(db, 'restaurants', restId, 'ratingHistory');
    try {
      const q = query(histRef, orderBy('recordedAtMs', 'asc'), limit(90));
      const snap = await getDocs(q);
      const rows = snap.docs.map((d) => ({
        id: d.id,
        ...(d.data() as Omit<RatingSnapshot, 'id'>),
      }));

      // Record today's genuine snapshot if a verified rating exists and today isn't recorded yet
      if (
        this.firestoreOverrides().has(restId) &&
        typeof restaurant.rating === 'number' &&
        restaurant.rating > 0
      ) {
        const dayKey = `day_${new Date().toISOString().slice(0, 10).replace(/-/g, '_')}`;
        const alreadyToday = rows.some((r) => r.id === dayKey);
        if (!alreadyToday) {
          const payload: Omit<RatingSnapshot, 'id'> = {
            rating: restaurant.rating,
            reviewCount: restaurant.reviewCount,
            recordedAtMs: Date.now(),
            source: restaurant.source || 'firestore',
            createdAt: serverTimestamp(),
          };
          await setDoc(doc(db, 'restaurants', restId, 'ratingHistory', dayKey), payload).catch(() => {});
          rows.push({ id: dayKey, ...payload });
        }
      }
      return rows;
    } catch {
      return [];
    }
  }

  // --- Canonical Firestore Serialization for Discovered Places ---
  private buildCanonicalFirestoreRestaurant(r: Restaurant, ownerUid: string, includeMenu: boolean) {
    const cleanMenu = includeMenu ? r.dailyMenu.slice(0, 12) : [];
    const safeAvgPrice =
      typeof r.avgPrice === 'number' && Number.isFinite(r.avgPrice)
        ? Math.max(1, Math.min(100000, Math.round(r.avgPrice * 100) / 100))
        : null;

    return {
      id: r.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120),
      name: r.name.slice(0, 118),
      cuisine: r.cuisine.slice(0, 58),
      neighborhood: r.neighborhood.slice(0, 78),
      address: r.address.slice(0, 198),
      lat: Number(r.lat),
      lng: Number(r.lng),
      priceTier: r.priceTier ?? null,
      avgPrice: safeAvgPrice,
      rating: typeof r.rating === 'number' ? Math.max(0, Math.min(5, Number(r.rating))) : null,
      reviewCount: Math.max(0, Math.round(r.reviewCount)),
      hasVerifiedRating: Boolean(r.hasVerifiedRating),
      hasVerifiedMenu: cleanMenu.length > 0,
      menuType: cleanMenu.length > 0 ? (r.menuType ?? 'regular') : 'unavailable',
      menuSource: cleanMenu.length > 0 ? (r.menuSource ?? 'owner') : 'none',
      dietaryOptions: r.dietaryOptions.slice(0, 10),
      dailyMenu: cleanMenu,
      currencyCode: r.currencyCode || this.currency().currencyCode,
      isActive: true,
      ownerId: ownerUid,
      menuUpdatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  }

  private async ensureRestaurantPersistedInFirestore(
    restaurant: Restaurant,
    uid: string,
    includeMenu = false
  ): Promise<void> {
    if (this.firestoreOverrides().has(restaurant.id)) {
      return;
    }
    const payload = this.buildCanonicalFirestoreRestaurant(restaurant, uid, includeMenu);
    try {
      await setDoc(doc(db, 'restaurants', payload.id), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `restaurants/${payload.id}`);
    }
  }

  // --- User Preferences & Adaptive Scoring Weights ---
  async saveUserPreferences(prefs: {
    preferredCuisines: string[];
    dietaryTags: string[];
    budgetTier: PriceTier;
    spiceTolerance: SpiceLevel;
  }): Promise<void> {
    const user = this.currentUser();
    const current = this.userProfile();
    if (!user || !current) return;

    const ref = doc(db, 'users', user.uid);
    const updatedPayload = {
      displayName: current.displayName,
      preferredCuisines: prefs.preferredCuisines.slice(0, 8),
      dietaryTags: prefs.dietaryTags.slice(0, 8),
      budgetTier: prefs.budgetTier,
      spiceTolerance: prefs.spiceTolerance,
      preferredCurrencyCode: current.preferredCurrencyCode ?? this.displayCurrencyCode(),
      modelWeights: current.modelWeights,
      feedbackCount: current.feedbackCount,
      updatedAt: serverTimestamp(),
    };

    try {
      await updateDoc(ref, updatedPayload);
      this.userProfile.set({
        ...current,
        ...prefs,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  }

  async submitFeedback(params: {
    restaurant: Restaurant;
    dishName: string;
    isUserSubmittedDish: boolean;
    rating: number;
    tasteRating: number;
    portionRating: number;
    valueRating: number;
    matchSentiment: MatchFeedbackChoice;
    comment: string;
    dietaryMatch: string;
  }): Promise<void> {
    const user = this.currentUser();
    const profile = this.userProfile();
    if (!user || !profile) throw new Error('Sign in required to submit review.');

    const restId = params.restaurant.id;
    const alreadyInFirestore = this.firestoreOverrides().has(restId);

    // Ensure the real nearby restaurant anchor exists in Firestore (without fabricating an official menu)
    await this.ensureRestaurantPersistedInFirestore(params.restaurant, user.uid, false);

    const helpfulVote: 'up' | 'down' =
      params.matchSentiment === 'not_my_taste' || params.matchSentiment === 'avoid_similar' || params.rating <= 2
        ? 'down'
        : 'up';

    const reviewPayload: Omit<ReviewFeedback, 'id'> = {
      restaurantId: restId,
      restaurantName: params.restaurant.name.slice(0, 118),
      dishName: params.dishName.trim().slice(0, 118),
      isUserSubmittedDish: params.isUserSubmittedDish,
      authorUid: user.uid,
      authorName: profile.displayName.slice(0, 78),
      rating: Math.max(1, Math.min(5, Math.round(params.rating))),
      tasteRating: Math.max(1, Math.min(5, Math.round(params.tasteRating))),
      portionRating: Math.max(1, Math.min(5, Math.round(params.portionRating))),
      valueRating: Math.max(1, Math.min(5, Math.round(params.valueRating))),
      matchSentiment: params.matchSentiment,
      helpfulVote,
      comment: params.comment.trim().slice(0, 590),
      dietaryMatch: (params.dietaryMatch || 'Not specified').slice(0, 58),
      isPublished: true,
      createdAt: serverTimestamp(),
    };

    try {
      await addDoc(collection(db, 'reviews'), reviewPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'reviews');
    }

    const prevCount = params.restaurant.reviewCount;
    const prevRating = params.restaurant.rating ?? 0;
    const newCount = prevCount + 1;
    const newRating =
      prevCount > 0 && prevRating > 0
        ? Number(((prevRating * prevCount + params.rating) / newCount).toFixed(2))
        : Number(params.rating.toFixed(2));

    try {
      if (alreadyInFirestore) {
        await updateDoc(doc(db, 'restaurants', restId), {
          rating: newRating,
          reviewCount: newCount,
          hasVerifiedRating: true,
          updatedAt: serverTimestamp(),
        });
      }
      this.nearbyRestaurants.update((list) =>
        list.map((r) =>
          r.id === restId
            ? {
                ...r,
                rating: newRating,
                reviewCount: newCount,
                hasVerifiedRating: true,
              }
            : r
        )
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restId}`);
    }

    // Update user's personal preference weights in Firestore
    const nextWeights = this.recommender.updateWeightsFromFeedback(
      profile.modelWeights,
      params.restaurant,
      profile,
      params.matchSentiment,
      params.rating
    );
    const nextFeedbackCount = (profile.feedbackCount ?? 0) + 1;

    try {
      await updateDoc(doc(db, 'users', user.uid), {
        modelWeights: nextWeights,
        feedbackCount: nextFeedbackCount,
        updatedAt: serverTimestamp(),
      });
      this.userProfile.set({
        ...profile,
        modelWeights: nextWeights,
        feedbackCount: nextFeedbackCount,
      });
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `users/${user.uid}`);
    }
  }

  async syncOfficialMenuUpdate(
    restaurant: Restaurant,
    updatedMenu: DailyDish[],
    menuType: 'daily' | 'regular'
  ): Promise<void> {
    const user = this.currentUser();
    if (!user) throw new Error('Sign in required to update restaurant menu.');
    if (!this.canEditRestaurantMenu(restaurant)) {
      throw new Error('Only authorized restaurant owners or administrators can edit official menus.');
    }

    const cleanMenu = updatedMenu.slice(0, 12).map((d) => ({
      ...d,
      originalPrice: d.originalPrice ?? d.price,
      currencyCode: d.currencyCode || restaurant.currencyCode || this.currency().currencyCode,
      source: this.isAdminUser() ? ('admin' as const) : ('owner' as const),
    }));
    if (cleanMenu.length === 0) {
      throw new Error('Menu must include at least one verified dish.');
    }

    const dietarySet = new Set<string>(restaurant.dietaryOptions);
    for (const d of cleanMenu) {
      for (const t of d.dietaryTags) {
        dietarySet.add(t);
      }
    }
    const rawAvg = Math.round((cleanMenu.reduce((sum, d) => sum + d.price, 0) / cleanMenu.length) * 100) / 100;
    const avgPrice = Math.max(1, Math.min(100000, rawAvg));
    const updatedDietary = Array.from(dietarySet).slice(0, 10);
    const menuSource = this.isAdminUser() ? 'admin' : 'owner';

    const alreadyInFirestore = this.firestoreOverrides().has(restaurant.id);
    if (!alreadyInFirestore) {
      await this.ensureRestaurantPersistedInFirestore(
        {
          ...restaurant,
          dailyMenu: cleanMenu,
          hasVerifiedMenu: true,
          menuType,
          menuSource,
          dietaryOptions: updatedDietary,
          avgPrice,
        },
        user.uid,
        true
      );
    } else {
      try {
        await updateDoc(doc(db, 'restaurants', restaurant.id), {
          dailyMenu: cleanMenu,
          hasVerifiedMenu: true,
          menuType,
          menuSource,
          dietaryOptions: updatedDietary,
          avgPrice,
          currencyCode: restaurant.currencyCode || this.currency().currencyCode,
          menuUpdatedAt: serverTimestamp(),
          updatedAt: serverTimestamp(),
        });
      } catch (error) {
        handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restaurant.id}`);
      }
    }

    this.nearbyRestaurants.update((list) =>
      list.map((r) =>
        r.id === restaurant.id
          ? {
              ...r,
              dailyMenu: cleanMenu,
              hasVerifiedMenu: true,
              menuType,
              menuSource,
              dietaryOptions: updatedDietary,
              avgPrice,
            }
          : r
      )
    );
  }

  // --- Server-Side Gemini AI Calls ---
  private async authFetch(url: string, body: unknown): Promise<Response> {
    await auth.authStateReady();
    const user = auth.currentUser;
    if (!user) throw new Error('Sign in required.');
    const token = await user.getIdToken();
    return fetch(url, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${token}`,
      },
      body: JSON.stringify(body),
    });
  }

  async testGeminiConnectivity(): Promise<{ ok: boolean; model: string; message: string }> {
    const res = await this.authFetch('/api/ai/test', {});
    const data = (await res.json()) as { ok?: boolean; model?: string; error?: string; responsePreview?: string };
    if (!res.ok || !data.ok) {
      return {
        ok: false,
        model: data.model || this.geminiModel(),
        message: data.error || `Gemini health check failed (HTTP ${res.status}).`,
      };
    }
    return {
      ok: true,
      model: data.model || this.geminiModel(),
      message: `Connected to ${data.model} (response: ${data.responsePreview}).`,
    };
  }

  async getAiRecommendations(cravingQuery: string): Promise<AiRecommendationResponse> {
    const uid = this.currentUser()?.uid;
    const recentUserReviews = this.liveReviews()
      .filter((r) => r.authorUid === uid)
      .slice(0, 8)
      .map((r) => ({
        restaurantName: r.restaurantName,
        dishName: r.dishName,
        rating: r.rating,
        matchSentiment: r.matchSentiment,
      }));

    const candidates = this.rankedRestaurants()
      .slice(0, 12)
      .map((s) => ({
        id: s.restaurant.id,
        name: s.restaurant.name,
        cuisine: s.restaurant.cuisine,
        address: s.restaurant.address,
        straightLineDistanceMeters: s.distanceMeters,
        routeDistanceKm: s.routeDistanceKm ?? null,
        etaMinutes: s.etaMinutes,
        rating: s.restaurant.rating,
        reviewCount: s.restaurant.reviewCount,
        priceTier: s.restaurant.priceTier,
        avgPrice: s.restaurant.avgPrice,
        priceRangeLabel: s.restaurant.priceRangeLabel,
        currencyCode: s.restaurant.currencyCode || this.currency().currencyCode,
        openNow: s.restaurant.openNow ?? null,
        goodForGroups: s.restaurant.goodForGroups ?? null,
        goodForChildren: s.restaurant.goodForChildren ?? null,
        servesVegetarianFood: s.restaurant.servesVegetarianFood ?? null,
        dietaryOptions: s.restaurant.dietaryOptions,
        verifiedMenu: s.restaurant.dailyMenu
          .filter((d) => d.availableToday)
          .slice(0, 6)
          .map((d) => ({
            name: d.name,
            price: d.price,
            currencyCode: d.currencyCode || s.restaurant.currencyCode || this.currency().currencyCode,
            calories: d.calories ?? null,
            proteinGrams: d.proteinGrams ?? null,
            dietaryTags: d.dietaryTags,
          })),
        reviewHighlights: (s.restaurant.googleReviews ?? []).slice(0, 2).map((rv) => rv.text),
      }));

    const res = await this.authFetch('/api/ai/recommend', {
      query: cravingQuery,
      locationLabel: this.locationLabel(),
      currency: this.currency(),
      userProfile: this.userProfile(),
      recentUserReviews,
      candidates,
    });
    let data: Record<string, unknown> = {};
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      data = { error: `AI recommendation service error (${res.status})` };
    }
    if (!res.ok) {
      throw new Error((data['error'] as string) || 'AI recommendation request failed.');
    }
    return data as unknown as AiRecommendationResponse;
  }

  async analyzeRestaurant(restaurant: Restaurant): Promise<AiRestaurantAnalysis> {
    const uid = this.currentUser()?.uid;
    const communityReviews = this.liveReviews()
      .filter((r) => r.restaurantId === restaurant.id)
      .slice(0, 12);
    const previousUserReviews = this.liveReviews()
      .filter((r) => r.authorUid === uid)
      .slice(0, 8)
      .map((r) => ({
        restaurantName: r.restaurantName,
        dishName: r.dishName,
        rating: r.rating,
        matchSentiment: r.matchSentiment,
      }));

    const res = await this.authFetch('/api/ai/analyze-restaurant', {
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        cuisine: restaurant.cuisine,
        neighborhood: restaurant.neighborhood,
        address: restaurant.address,
        rating: restaurant.rating,
        reviewCount: restaurant.reviewCount,
        priceTier: restaurant.priceTier,
        avgPrice: restaurant.avgPrice,
        priceRangeLabel: restaurant.priceRangeLabel,
        currencyCode: restaurant.currencyCode || this.currency().currencyCode,
        openNow: restaurant.openNow ?? null,
        openingHours: restaurant.openingHours ?? [],
        servesVegetarianFood: restaurant.servesVegetarianFood ?? null,
        goodForGroups: restaurant.goodForGroups ?? null,
        goodForChildren: restaurant.goodForChildren ?? null,
        editorialSummary: restaurant.editorialSummary,
        dietaryOptions: restaurant.dietaryOptions,
        verifiedMenu: restaurant.dailyMenu,
        menuType: restaurant.menuType ?? 'unavailable',
        dataSource: restaurant.source ?? 'unknown',
      },
      currency: this.currency(),
      googleReviews: restaurant.googleReviews ?? [],
      communityReviews,
      previousUserReviews,
      userProfile: this.userProfile(),
    });
    let data: Record<string, unknown> = {};
    try {
      data = (await res.json()) as Record<string, unknown>;
    } catch {
      data = { error: `AI analysis service error (${res.status})` };
    }
    if (!res.ok) {
      throw new Error((data['error'] as string) || 'AI analysis request failed.');
    }
    return data as unknown as AiRestaurantAnalysis;
  }
}
