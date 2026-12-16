import { Injectable } from '@angular/core';
import type {
  CurrencyProfile,
  DailyDish,
  MatchFeedbackChoice,
  ModelWeights,
  PriceTier,
  Restaurant,
  ReviewFeedback,
  ScoredDish,
  ScoredRestaurant,
  UserProfile,
} from '../models/restaurant.models';
import { CURRENCY_BY_COUNTRY, formatDistanceLabel } from '../utils/currency.util';

/**
 * Explainable multi-factor weighted scoring engine with bounded online
 * preference-weight adaptation.
 *
 * NOTE: This is a transparent rule-based / weighted linear scoring model,
 * NOT a trained deep learning or offline supervised ML model.
 */
@Injectable({ providedIn: 'root' })
export class RecommendationService {
  readonly defaultWeights: ModelWeights = {
    cuisineWeight: 0.28,
    dietaryWeight: 0.24,
    distanceWeight: 0.25,
    ratingWeight: 0.14,
    valueWeight: 0.09,
  };

  haversineDistanceKm(lat1: number, lng1: number, lat2: number, lng2: number): number {
    const toRad = (deg: number) => (deg * Math.PI) / 180;
    const R = 6371;
    const dLat = toRad(lat2 - lat1);
    const dLng = toRad(lng2 - lng1);
    const a =
      Math.sin(dLat / 2) * Math.sin(dLat / 2) +
      Math.cos(toRad(lat1)) *
        Math.cos(toRad(lat2)) *
        Math.sin(dLng / 2) *
        Math.sin(dLng / 2);
    const c = 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
    return Number((R * c).toFixed(3));
  }

  scoreDish(
    dish: DailyDish,
    restaurant: Restaurant,
    profile: UserProfile,
    currency: CurrencyProfile = CURRENCY_BY_COUNTRY['US']
  ): ScoredDish {
    let score = 55;
    const reasons: string[] = [];

    if (!dish.availableToday) {
      score -= 40;
    }

    if (profile.dietaryTags.length > 0) {
      const matchedTags = profile.dietaryTags.filter((tag) =>
        dish.dietaryTags.some((dt) => dt.toLowerCase().includes(tag.toLowerCase()))
      );
      if (matchedTags.length > 0) {
        score += Math.min(28, matchedTags.length * 14);
        reasons.push(`Fits ${matchedTags.join(', ')}`);
      }
    }

    if (dish.spice === profile.spiceTolerance) {
      score += 10;
      reasons.push(`Matches ${profile.spiceTolerance} spice preference`);
    }

    const maxBudget = currency.budgetCeilings[profile.budgetTier] ?? 28;
    if (dish.price > 0) {
      if (dish.price <= maxBudget) {
        score += 10;
        reasons.push(`Within ${profile.budgetTier} budget`);
      } else {
        const overRatio = (dish.price - maxBudget) / Math.max(1, maxBudget);
        score -= Math.min(14, Math.round(overRatio * 18));
      }
    }

    if (typeof dish.proteinGrams === 'number' && dish.proteinGrams >= 25) {
      score += 4;
    }

    if (reasons.length === 0) {
      reasons.push(`Verified ${restaurant.cuisine} menu item`);
    }

    return {
      dish,
      score: Math.max(10, Math.min(99, Math.round(score))),
      matchReasons: reasons,
    };
  }

  rankRestaurants(
    restaurants: Restaurant[],
    userLat: number,
    userLng: number,
    profile: UserProfile,
    sortMode: 'recommended_nearby' | 'nearest_only' | 'top_rated' = 'recommended_nearby',
    currency: CurrencyProfile = CURRENCY_BY_COUNTRY['US'],
    userPastReviews: ReviewFeedback[] = []
  ): ScoredRestaurant[] {
    const weights = profile.modelWeights ?? this.defaultWeights;

    // Build user feedback affinity maps from genuine Firestore reviews
    const likedRestaurants = new Set<string>();
    const dislikedRestaurants = new Set<string>();
    for (const rev of userPastReviews) {
      if (rev.authorUid !== profile.uid) continue;
      if (rev.matchSentiment === 'avoid_similar' || rev.rating <= 2) {
        dislikedRestaurants.add(rev.restaurantId);
      } else if (rev.rating >= 4 || rev.matchSentiment === 'exact_match' || rev.matchSentiment === 'liked') {
        likedRestaurants.add(rev.restaurantId);
      }
    }

    const scored = restaurants.map((restaurant) => {
      const distanceKm = this.haversineDistanceKm(userLat, userLng, restaurant.lat, restaurant.lng);
      const distanceMeters = Math.max(10, Math.round(distanceKm * 1000));
      const routeDistanceKm =
        typeof restaurant.routeDistanceMeters === 'number'
          ? Number((restaurant.routeDistanceMeters / 1000).toFixed(2))
          : null;

      const etaMinutes =
        typeof restaurant.routeDurationMinutes === 'number'
          ? restaurant.routeDurationMinutes
          : Math.max(2, Math.round(distanceKm * 3.2));
      const etaSource: ScoredRestaurant['etaSource'] =
        typeof restaurant.routeDurationMinutes === 'number' ? 'google_routes' : 'straight_line_estimate';

      const verifiedDishes = restaurant.dailyMenu ?? [];
      const rankedDishes = verifiedDishes
        .map((d) => this.scoreDish(d, restaurant, profile, currency))
        .sort((a, b) => b.score - a.score);
      const topDish = rankedDishes[0] ?? null;

      const cuisineMatched =
        profile.preferredCuisines.length > 0 &&
        profile.preferredCuisines.some(
          (c) =>
            restaurant.cuisine.toLowerCase().includes(c.toLowerCase()) ||
            c.toLowerCase().includes(restaurant.cuisine.toLowerCase())
        );

      const cuisineScore =
        profile.preferredCuisines.length === 0 ? 0.65 : cuisineMatched ? 1.0 : 0.32;

      const matchedDietary = profile.dietaryTags.filter((tag) =>
        restaurant.dietaryOptions.some((opt) => opt.toLowerCase().includes(tag.toLowerCase()))
      );
      const dietaryScore =
        profile.dietaryTags.length === 0
          ? 0.7
          : restaurant.dietaryOptions.length === 0
            ? 0.45
            : matchedDietary.length / profile.dietaryTags.length;

      const effectiveKm = routeDistanceKm ?? distanceKm;
      const distanceScore = Math.exp(-effectiveKm / 2.6);

      const ratingScore =
        typeof restaurant.rating === 'number' && restaurant.rating > 0
          ? Math.max(0.15, Math.min(1, (restaurant.rating - 3.0) / 2.0))
          : 0.5; // Neutral prior when provider does not supply a rating

      const valueScore = restaurant.priceTier
        ? Math.max(
            0.25,
            1 - Math.abs(this.budgetTierIndex(restaurant.priceTier) - this.budgetTierIndex(profile.budgetTier)) * 0.25
          )
        : 0.6;

      let feedbackDelta = 0;
      if (likedRestaurants.has(restaurant.id)) feedbackDelta += 0.08;
      if (dislikedRestaurants.has(restaurant.id)) feedbackDelta -= 0.14;

      const combined =
        weights.cuisineWeight * cuisineScore +
        weights.dietaryWeight * dietaryScore +
        weights.distanceWeight * distanceScore +
        weights.ratingWeight * ratingScore +
        weights.valueWeight * valueScore +
        feedbackDelta;

      const matchScore = Math.max(25, Math.min(99, Math.round(combined * 100)));

      const matchReasons: string[] = [];
      if (matchedDietary.length > 0) {
        matchReasons.push(`your ${matchedDietary.join(' & ')} preference`);
      }
      if (cuisineMatched) {
        matchReasons.push(`your ${restaurant.cuisine} cuisine preference`);
      }
      if (restaurant.priceTier && restaurant.priceTier === profile.budgetTier) {
        matchReasons.push(`your ${profile.budgetTier} budget`);
      }
      if (distanceMeters <= 1500) {
        matchReasons.push(`close proximity (${formatDistanceLabel(distanceKm)})`);
      }
      if (typeof restaurant.rating === 'number' && restaurant.rating >= 4.4) {
        matchReasons.push(`strong customer rating (${restaurant.rating.toFixed(1)}★)`);
      }
      if (likedRestaurants.has(restaurant.id)) {
        matchReasons.push('your previous positive rating');
      }

      const recommendationSummary =
        matchReasons.length > 0
          ? `Recommended because it matches ${this.joinNaturalList(matchReasons)}.`
          : `Nearby ${restaurant.cuisine} restaurant ${formatDistanceLabel(distanceKm)} away.`;

      return {
        restaurant,
        distanceKm,
        distanceMeters,
        routeDistanceKm,
        etaMinutes,
        etaSource,
        matchScore,
        topDish,
        rankedDishes,
        rank: 0,
        matchReasons,
        recommendationSummary,
      };
    });

    if (sortMode === 'nearest_only') {
      scored.sort((a, b) => a.distanceMeters - b.distanceMeters || b.matchScore - a.matchScore);
    } else if (sortMode === 'top_rated') {
      scored.sort(
        (a, b) =>
          (b.restaurant.rating ?? 0) - (a.restaurant.rating ?? 0) ||
          b.restaurant.reviewCount - a.restaurant.reviewCount ||
          a.distanceMeters - b.distanceMeters
      );
    } else {
      scored.sort((a, b) => {
        const aComposite = a.matchScore * 0.65 + Math.exp(-a.distanceKm / 2.2) * 35;
        const bComposite = b.matchScore * 0.65 + Math.exp(-b.distanceKm / 2.2) * 35;
        return bComposite - aComposite;
      });
    }

    return scored.map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
  }

  /**
   * Adjusts personal preference weights via bounded step updates after user feedback.
   */
  updateWeightsFromFeedback(
    current: ModelWeights,
    restaurant: Restaurant,
    profile: UserProfile,
    matchChoice: MatchFeedbackChoice,
    rating: number
  ): ModelWeights {
    const lr = 0.025;
    const signal =
      matchChoice === 'exact_match' || (matchChoice === 'liked' && rating >= 4)
        ? 1.0
        : matchChoice === 'liked'
          ? 0.55
          : matchChoice === 'okay'
            ? 0.1
            : matchChoice === 'not_my_taste'
              ? -0.45
              : -0.85;

    const cuisineHit = profile.preferredCuisines.some((c) =>
      restaurant.cuisine.toLowerCase().includes(c.toLowerCase())
    );
    const dietaryHit = profile.dietaryTags.some((t) =>
      restaurant.dietaryOptions.some((opt) => opt.toLowerCase().includes(t.toLowerCase()))
    );

    const next: ModelWeights = {
      cuisineWeight: current.cuisineWeight + (cuisineHit ? lr * signal : 0),
      dietaryWeight: current.dietaryWeight + (dietaryHit ? lr * signal : 0),
      distanceWeight: current.distanceWeight + lr * 0.4 * signal,
      ratingWeight: current.ratingWeight + (rating >= 4 ? lr * 0.6 : rating <= 2 ? -lr * 0.4 : 0),
      valueWeight:
        current.valueWeight + (restaurant.priceTier === profile.budgetTier ? lr * 0.6 * signal : 0),
    };

    const clamped = {
      cuisineWeight: Math.max(0.08, Math.min(0.45, next.cuisineWeight)),
      dietaryWeight: Math.max(0.08, Math.min(0.45, next.dietaryWeight)),
      distanceWeight: Math.max(0.08, Math.min(0.45, next.distanceWeight)),
      ratingWeight: Math.max(0.08, Math.min(0.35, next.ratingWeight)),
      valueWeight: Math.max(0.05, Math.min(0.25, next.valueWeight)),
    };

    const sum =
      clamped.cuisineWeight +
      clamped.dietaryWeight +
      clamped.distanceWeight +
      clamped.ratingWeight +
      clamped.valueWeight;

    return {
      cuisineWeight: Number((clamped.cuisineWeight / sum).toFixed(4)),
      dietaryWeight: Number((clamped.dietaryWeight / sum).toFixed(4)),
      distanceWeight: Number((clamped.distanceWeight / sum).toFixed(4)),
      ratingWeight: Number((clamped.ratingWeight / sum).toFixed(4)),
      valueWeight: Number((clamped.valueWeight / sum).toFixed(4)),
    };
  }

  private budgetTierIndex(tier: PriceTier): number {
    return tier === '$' ? 1 : tier === '$$' ? 2 : tier === '$$$' ? 3 : 4;
  }

  private joinNaturalList(items: string[]): string {
    if (items.length <= 1) return items[0] ?? '';
    if (items.length === 2) return `${items[0]} and ${items[1]}`;
    return `${items.slice(0, -1).join(', ')}, and ${items[items.length - 1]}`;
  }
}
