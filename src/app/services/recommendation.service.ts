import { Injectable } from '@angular/core';
import type {
  CurrencyProfile,
  DailyDish,
  ModelWeights,
  PriceTier,
  Restaurant,
  ScoredDish,
  ScoredRestaurant,
  UserProfile,
} from '../models/restaurant.models';
import { CURRENCY_BY_COUNTRY, formatDistanceLabel } from '../utils/currency.util';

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
        dish.dietaryTags.includes(tag)
      );
      if (matchedTags.length > 0) {
        score += Math.min(28, matchedTags.length * 14);
        reasons.push(`Fits ${matchedTags.join(', ')}`);
      }
    } else if (dish.dietaryTags.length >= 2) {
      score += 6;
    }

    if (dish.spice === profile.spiceTolerance) {
      score += 10;
      reasons.push(`Matches ${profile.spiceTolerance} spice`);
    }

    const maxBudget = currency.budgetCeilings[profile.budgetTier] ?? 22;
    if (dish.price <= maxBudget) {
      score += 10;
      reasons.push(`Within ${profile.budgetTier} budget`);
    } else {
      const overRatio = (dish.price - maxBudget) / Math.max(1, maxBudget);
      score -= Math.min(14, Math.round(overRatio * 18));
    }

    if (dish.proteinGrams >= 25) {
      score += 4;
    }

    if (reasons.length === 0) {
      reasons.push(`${restaurant.cuisine} local favorite`);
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
    currency: CurrencyProfile = CURRENCY_BY_COUNTRY['US']
  ): ScoredRestaurant[] {
    const weights = profile.modelWeights ?? this.defaultWeights;

    const scored = restaurants.map((restaurant) => {
      const distanceKm = this.haversineDistanceKm(
        userLat,
        userLng,
        restaurant.lat,
        restaurant.lng
      );
      const distanceMeters = Math.max(10, Math.round(distanceKm * 1000));
      const etaMinutes = Math.max(2, Math.round(distanceKm * 3.2 + restaurant.prepMinutes * 0.25));

      const rankedDishes = restaurant.dailyMenu
        .map((d) => this.scoreDish(d, restaurant, profile, currency))
        .sort((a, b) => b.score - a.score);
      const topDish = rankedDishes[0];

      // Feature vector scores [0..1]
      const cuisineScore =
        profile.preferredCuisines.length === 0
          ? 0.72
          : profile.preferredCuisines.some(
                (c) =>
                  restaurant.cuisine.toLowerCase().includes(c.toLowerCase()) ||
                  c.toLowerCase().includes(restaurant.cuisine.toLowerCase())
              )
            ? 1.0
            : 0.35;

      const dietaryScore =
        profile.dietaryTags.length === 0
          ? 0.78
          : profile.dietaryTags.filter((t) => restaurant.dietaryOptions.includes(t)).length /
            profile.dietaryTags.length;

      // Exponential distance decay starting right at 10m
      const distanceScore = Math.exp(-distanceKm / 2.4);

      const ratingScore =
        restaurant.rating > 0
          ? Math.max(0.15, Math.min(1, (restaurant.rating - 3.2) / 1.8))
          : 0.55;

      const budgetDiff = Math.abs(
        this.budgetTierIndex(restaurant.priceTier) - this.budgetTierIndex(profile.budgetTier)
      );
      const valueScore = Math.max(0.25, 1 - budgetDiff * 0.25);

      const combined =
        weights.cuisineWeight * cuisineScore +
        weights.dietaryWeight * dietaryScore +
        weights.distanceWeight * distanceScore +
        weights.ratingWeight * ratingScore +
        weights.valueWeight * valueScore;

      const matchScore = Math.max(40, Math.min(99, Math.round(combined * 100)));

      const matchReasons: string[] = [];
      if (distanceMeters <= 1500) {
        matchReasons.push(`${formatDistanceLabel(distanceKm)} away`);
      }
      if (
        profile.preferredCuisines.some((c) =>
          restaurant.cuisine.toLowerCase().includes(c.toLowerCase())
        )
      ) {
        matchReasons.push(`Matches ${restaurant.cuisine}`);
      }
      const dietaryMatches = profile.dietaryTags.filter((t) =>
        restaurant.dietaryOptions.includes(t)
      );
      if (dietaryMatches.length > 0) {
        matchReasons.push(`${dietaryMatches.join(' & ')} options`);
      }
      if (restaurant.rating >= 4.4) {
        matchReasons.push(`${restaurant.rating.toFixed(1)}★ rated`);
      }
      if (matchReasons.length === 0) {
        matchReasons.push(`${restaurant.neighborhood} local spot`);
      }

      return {
        restaurant,
        distanceKm,
        distanceMeters,
        etaMinutes,
        matchScore,
        topDish,
        rankedDishes,
        rank: 0,
        matchReasons,
      };
    });

    if (sortMode === 'nearest_only') {
      scored.sort((a, b) => a.distanceMeters - b.distanceMeters || b.matchScore - a.matchScore);
    } else if (sortMode === 'top_rated') {
      scored.sort((a, b) => b.restaurant.rating - a.restaurant.rating || a.distanceMeters - b.distanceMeters);
    } else {
      scored.sort((a, b) => {
        const aComposite = a.matchScore * 0.62 + Math.exp(-a.distanceKm / 2.2) * 38;
        const bComposite = b.matchScore * 0.62 + Math.exp(-b.distanceKm / 2.2) * 38;
        return bComposite - aComposite;
      });
    }

    return scored.map((item, idx) => ({
      ...item,
      rank: idx + 1,
    }));
  }

  retrainWeightsFromFeedback(
    current: ModelWeights,
    restaurant: Restaurant,
    profile: UserProfile,
    helpfulVote: 'up' | 'down',
    rating: number
  ): ModelWeights {
    const lr = 0.025;
    const signal = helpfulVote === 'up' && rating >= 4 ? 1 : rating <= 2 || helpfulVote === 'down' ? -0.6 : 0.3;

    const next: ModelWeights = {
      cuisineWeight:
        current.cuisineWeight +
        (profile.preferredCuisines.includes(restaurant.cuisine) ? lr * signal : 0),
      dietaryWeight:
        current.dietaryWeight +
        (profile.dietaryTags.some((t) => restaurant.dietaryOptions.includes(t)) ? lr * signal : 0),
      distanceWeight: current.distanceWeight + lr * 0.5 * signal,
      ratingWeight: current.ratingWeight + (rating >= 4 ? lr * 0.7 : 0),
      valueWeight: current.valueWeight + (restaurant.priceTier === profile.budgetTier ? lr * 0.6 * signal : 0),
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
}
