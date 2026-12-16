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
  limit,
  onSnapshot,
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
  PriceTier,
  Restaurant,
  ReviewFeedback,
  ScoredRestaurant,
  SpiceLevel,
  UserProfile,
} from '../models/restaurant.models';
import { getCurrencyForCountry } from '../utils/currency.util';
import { RecommendationService } from './recommendation.service';

@Injectable({ providedIn: 'root' })
export class FoodieStoreService {
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);
  private readonly recommender = inject(RecommendationService);

  readonly authReady = signal(false);
  readonly currentUser = signal<User | null>(null);
  readonly userProfile = signal<UserProfile | null>(null);

  readonly nearbyRestaurants = signal<Restaurant[]>([]);
  readonly firestoreOverrides = signal<Map<string, Restaurant>>(new Map());
  readonly liveReviews = signal<ReviewFeedback[]>([]);
  readonly groundedLinks = signal<Array<{ name: string; url: string }>>([]);

  readonly loadingPlaces = signal(false);
  readonly placesError = signal<string | null>(null);
  readonly placesSource = signal<string>('live');
  readonly dataReady = signal(false);
  readonly syncError = signal<string | null>(null);

  // Location, Radius (starting at 10 m) & Currency
  readonly activeHubId = signal<string>('blr');
  readonly userLat = signal<number>(CITY_HUBS[0].lat);
  readonly userLng = signal<number>(CITY_HUBS[0].lng);
  readonly locationLabel = signal<string>('Bengaluru, India');
  readonly usingLiveGps = signal<boolean>(false);
  readonly currency = signal<CurrencyProfile>(getCurrencyForCountry('IN', 'India'));
  readonly minDistanceMeters = signal<number>(10);
  readonly maxDistanceMeters = signal<number>(5000);

  readonly searchQuery = signal<string>('');
  readonly selectedCuisine = signal<string>('All');
  readonly selectedDietary = signal<string>('All');
  readonly sortMode = signal<'recommended_nearby' | 'nearest_only' | 'top_rated'>('recommended_nearby');

  readonly mapsApiKey = signal<string>('');
  readonly mapsConfigured = signal<boolean>(false);
  readonly geminiConfigured = signal<boolean>(true);

  private unsubRestaurants: (() => void) | null = null;
  private unsubReviews: (() => void) | null = null;
  private unsubAuth: (() => void) | null = null;

  readonly isSignedIn = computed(() => Boolean(this.currentUser()));
  readonly isEmailVerified = computed(() => Boolean(this.currentUser()?.emailVerified));

  // Merge real nearby restaurants with any live Firestore menu edits or ratings
  readonly restaurants = computed<Restaurant[]>(() => {
    const overrides = this.firestoreOverrides();
    return this.nearbyRestaurants().map((r) => {
      const ov = overrides.get(r.id);
      if (!ov) return r;
      return {
        ...r,
        dailyMenu: ov.dailyMenu,
        dietaryOptions: ov.dietaryOptions,
        avgPrice: ov.avgPrice,
        rating: ov.rating,
        reviewCount: ov.reviewCount,
        sentimentScore: ov.sentimentScore,
        dimensionScores: ov.dimensionScores,
        weeklyTrend: ov.weeklyTrend,
      };
    });
  });

  readonly totalMigratedReviews = computed(() => {
    const venueSum = this.restaurants().reduce((sum, r) => sum + r.reviewCount, 0);
    return venueSum + this.liveReviews().length;
  });

  readonly reviewBatches = signal<Array<{ id: string; batchIndex: number; reviewCount: number; avgRating: number; sampleReviews: Array<{ restaurantName: string; comment: string }> }>>([]);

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
      if (cuisineFilter !== 'All' && r.cuisine !== cuisineFilter) return false;
      if (dietaryFilter !== 'All' && !r.dietaryOptions.includes(dietaryFilter)) return false;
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
      this.currency()
    );
  });

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      this.loadRuntimeConfig();
      this.initAuthObserver();
      this.destroyRef.onDestroy(() => {
        this.teardownListeners();
      });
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
        };
        this.mapsConfigured.set(Boolean(cfg.mapsApiKeyConfigured));
        this.mapsApiKey.set(cfg.mapsApiKey ?? '');
        this.geminiConfigured.set(cfg.geminiConfigured !== false);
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
        await this.bootstrapCloudWorkspace(user);
      } else {
        this.teardownDataListeners();
        this.userProfile.set(null);
      }
    });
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

      // Auto-detect browser GPS immediately if user already granted permission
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
    await this.loadNearbyPlaces(this.userLat(), this.userLng());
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
      this.userProfile.set(existingSnap.data() as UserProfile);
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
      limit(60)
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
  async loadNearbyPlaces(lat: number, lng: number): Promise<void> {
    this.loadingPlaces.set(true);
    this.placesError.set(null);
    try {
      const res = await this.authFetch('/api/places/nearby', {
        lat,
        lng,
        minDistanceMeters: this.minDistanceMeters(),
        maxDistanceMeters: this.maxDistanceMeters(),
      });
      let data: {
        error?: string;
        source?: string;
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

  // --- Canonical Firestore Serialization for Discovered Places ---
  private buildCanonicalFirestoreRestaurant(r: Restaurant, ownerUid: string) {
    return {
      id: r.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 120),
      name: r.name.slice(0, 118),
      cuisine: r.cuisine.slice(0, 58),
      neighborhood: r.neighborhood.slice(0, 78),
      address: r.address.slice(0, 198),
      lat: Number(r.lat),
      lng: Number(r.lng),
      priceTier: r.priceTier,
      avgPrice: Math.max(1, Math.min(100000, Math.round(r.avgPrice))),
      rating: Math.max(0, Math.min(5, Number(r.rating))),
      reviewCount: Math.max(0, Math.round(r.reviewCount)),
      sentimentScore: Math.max(0, Math.min(100, Math.round(r.sentimentScore))),
      prepMinutes: Math.max(1, Math.min(180, Math.round(r.prepMinutes))),
      spiceLevel: r.spiceLevel,
      dietaryOptions: r.dietaryOptions.slice(0, 10),
      dailyMenu: r.dailyMenu.slice(0, 12),
      dimensionScores: r.dimensionScores,
      weeklyTrend: r.weeklyTrend.slice(0, 7),
      imageKey: r.imageKey.slice(0, 78),
      isActive: true,
      ownerId: ownerUid,
      menuUpdatedAt: serverTimestamp(),
      createdAt: serverTimestamp(),
      updatedAt: serverTimestamp(),
    };
  }

  private async ensureRestaurantPersistedInFirestore(restaurant: Restaurant, uid: string): Promise<void> {
    if (this.firestoreOverrides().has(restaurant.id)) {
      return;
    }
    const payload = this.buildCanonicalFirestoreRestaurant(restaurant, uid);
    try {
      await setDoc(doc(db, 'restaurants', payload.id), payload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, `restaurants/${payload.id}`);
    }
  }

  // --- User Preferences & Continuous Learning ---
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
    rating: number;
    helpfulVote: 'up' | 'down';
    comment: string;
    dietaryMatch: string;
  }): Promise<void> {
    const user = this.currentUser();
    const profile = this.userProfile();
    if (!user || !profile) throw new Error('Sign in required to submit feedback.');

    const restId = params.restaurant.id;
    const alreadyInFirestore = this.firestoreOverrides().has(restId);

    // Ensure the real nearby restaurant exists in Firestore before attaching a review
    await this.ensureRestaurantPersistedInFirestore(params.restaurant, user.uid);

    const reviewPayload: Omit<ReviewFeedback, 'id'> = {
      restaurantId: restId,
      restaurantName: params.restaurant.name.slice(0, 118),
      dishName: params.dishName.slice(0, 118),
      authorUid: user.uid,
      authorName: profile.displayName.slice(0, 78),
      rating: Math.max(1, Math.min(5, Math.round(params.rating))),
      helpfulVote: params.helpfulVote,
      comment: (params.comment.trim() || 'Rated via foodie live recommendation feedback.').slice(0, 590),
      dietaryMatch: (params.dietaryMatch || 'Matched').slice(0, 58),
      isPublished: true,
      createdAt: serverTimestamp(),
    };

    try {
      await addDoc(collection(db, 'reviews'), reviewPayload);
    } catch (error) {
      handleFirestoreError(error, OperationType.CREATE, 'reviews');
    }

    const prevCount = params.restaurant.reviewCount;
    const newCount = prevCount + 1;
    const newRating = Number(
      ((params.restaurant.rating * prevCount + params.rating) / newCount).toFixed(2)
    );
    const sentimentDelta = params.helpfulVote === 'up' ? 1 : -1;
    const newSentiment = Math.max(
      50,
      Math.min(99, params.restaurant.sentimentScore + sentimentDelta)
    );
    const updatedTrend = [
      ...params.restaurant.weeklyTrend.slice(1),
      Number(Math.min(5, Math.max(1, params.rating)).toFixed(2)),
    ];
    const updatedDims = {
      ...params.restaurant.dimensionScores,
      flavor: Math.min(99, Math.max(50, params.restaurant.dimensionScores.flavor + sentimentDelta)),
    };

    try {
      if (alreadyInFirestore) {
        await updateDoc(doc(db, 'restaurants', restId), {
          rating: newRating,
          reviewCount: newCount,
          sentimentScore: newSentiment,
          dimensionScores: updatedDims,
          weeklyTrend: updatedTrend,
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
                sentimentScore: newSentiment,
                dimensionScores: updatedDims,
                weeklyTrend: updatedTrend,
              }
            : r
        )
      );
    } catch (error) {
      handleFirestoreError(error, OperationType.UPDATE, `restaurants/${restId}`);
    }

    // Retrain user's adaptive ML weights in real time
    const nextWeights = this.recommender.retrainWeightsFromFeedback(
      profile.modelWeights,
      params.restaurant,
      profile,
      params.helpfulVote,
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

  async syncDailyMenuUpdate(restaurant: Restaurant, updatedMenu: DailyDish[]): Promise<void> {
    const user = this.currentUser();
    if (!user) throw new Error('Sign in required to sync menu.');

    const cleanMenu = updatedMenu.slice(0, 12);
    if (cleanMenu.length === 0) {
      throw new Error('Daily menu must include at least one dish.');
    }
    const dietarySet = new Set<string>();
    for (const d of cleanMenu) {
      for (const t of d.dietaryTags) {
        dietarySet.add(t);
      }
    }
    const rawAvg = Math.round(cleanMenu.reduce((sum, d) => sum + d.price, 0) / cleanMenu.length);
    const avgPrice = Math.max(1, Math.min(100000, rawAvg));
    const updatedDietary = Array.from(dietarySet).slice(0, 10);

    const alreadyInFirestore = this.firestoreOverrides().has(restaurant.id);
    if (!alreadyInFirestore) {
      await this.ensureRestaurantPersistedInFirestore(
        {
          ...restaurant,
          dailyMenu: cleanMenu,
          dietaryOptions: updatedDietary,
          avgPrice,
        },
        user.uid
      );
    } else {
      try {
        await updateDoc(doc(db, 'restaurants', restaurant.id), {
          dailyMenu: cleanMenu,
          dietaryOptions: updatedDietary,
          avgPrice,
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

  async getAiRecommendations(cravingQuery: string): Promise<AiRecommendationResponse> {
    const candidates = this.rankedRestaurants()
      .slice(0, 10)
      .map((s) => ({
        id: s.restaurant.id,
        name: s.restaurant.name,
        cuisine: s.restaurant.cuisine,
        address: s.restaurant.address,
        distanceMeters: s.distanceMeters,
        distanceKm: s.distanceKm,
        rating: s.restaurant.rating,
        reviewCount: s.restaurant.reviewCount,
        priceTier: s.restaurant.priceTier,
        openNow: s.restaurant.openNow ?? null,
        dietaryOptions: s.restaurant.dietaryOptions,
        dailyMenu: s.restaurant.dailyMenu
          .filter((d) => d.availableToday)
          .slice(0, 4)
          .map((d) => ({
            name: d.name,
            price: d.price,
            calories: d.calories,
            dietaryTags: d.dietaryTags,
          })),
      }));

    const res = await this.authFetch('/api/ai/recommend', {
      query: cravingQuery,
      locationLabel: this.locationLabel(),
      currency: this.currency(),
      userProfile: this.userProfile(),
      candidates,
    });
    let data: any = {};
    try {
      data = await res.json();
    } catch {
      data = { error: `AI recommendation service error (${res.status})` };
    }
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || 'AI recommendation request failed.');
    }
    return data as AiRecommendationResponse;
  }

  async analyzeRestaurant(restaurant: Restaurant): Promise<AiRestaurantAnalysis> {
    const recentReviews = this.liveReviews()
      .filter((r) => r.restaurantId === restaurant.id)
      .slice(0, 8);

    const res = await this.authFetch('/api/ai/analyze-restaurant', {
      restaurant: {
        id: restaurant.id,
        name: restaurant.name,
        cuisine: restaurant.cuisine,
        neighborhood: restaurant.neighborhood,
        address: restaurant.address,
        rating: restaurant.rating,
        reviewCount: restaurant.reviewCount,
        sentimentScore: restaurant.sentimentScore,
        priceTier: restaurant.priceTier,
        avgPrice: restaurant.avgPrice,
        priceRangeLabel: restaurant.priceRangeLabel,
        openNow: restaurant.openNow ?? null,
        editorialSummary: restaurant.editorialSummary,
        googleReviews: restaurant.googleReviews ?? [],
        dietaryOptions: restaurant.dietaryOptions,
        dimensionScores: restaurant.dimensionScores,
        dailyMenu: restaurant.dailyMenu,
      },
      currency: this.currency(),
      recentReviews,
      userProfile: this.userProfile(),
    });
    let data: any = {};
    try {
      data = await res.json();
    } catch {
      data = { error: `AI analysis service error (${res.status})` };
    }
    if (!res.ok) {
      throw new Error((data as { error?: string }).error || 'AI analysis request failed.');
    }
    return data as AiRestaurantAnalysis;
  }
}
