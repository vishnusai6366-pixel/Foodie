import { describe, it, expect } from 'vitest';
import { AnalyticsService } from './analytics.service';
import { RecommendationService } from './recommendation.service';
import type { Restaurant, UserProfile } from '../models/restaurant.models';
import {
  convertAmountWithRates,
  formatIsoPrice,
  getCurrencyForCountry,
} from '../utils/currency.util';

describe('Currency Utility (ISO 4217 + Intl.NumberFormat)', () => {
  it('formats international currencies accurately', () => {
    expect(formatIsoPrice(350, 'INR', 'en-IN')).toContain('350');
    expect(formatIsoPrice(15.99, 'USD', 'en-US')).toBe('$15.99');
    expect(formatIsoPrice(12.5, 'GBP', 'en-GB')).toBe('£12.50');
    expect(formatIsoPrice(1500, 'JPY', 'ja-JP')).toContain('1,500');
  });

  it('maps Eurozone and listed countries correctly', () => {
    expect(getCurrencyForCountry('IN').currencyCode).toBe('INR');
    expect(getCurrencyForCountry('DE', 'Germany').currencyCode).toBe('EUR');
    expect(getCurrencyForCountry('SA', 'Saudi Arabia').currencyCode).toBe('SAR');
    expect(getCurrencyForCountry('AE', 'UAE').currencyCode).toBe('AED');
  });

  it('converts currencies only when exchange rates are available', () => {
    const missing = convertAmountWithRates(100, 'INR', 'USD', null);
    expect(missing.converted).toBe(false);
    expect(missing.currencyCode).toBe('INR');

    const ok = convertAmountWithRates(840, 'INR', 'USD', { INR: 84, USD: 1 });
    expect(ok.converted).toBe(true);
    expect(ok.currencyCode).toBe('USD');
    expect(ok.amount).toBe(10);
  });
});

describe('AnalyticsService (Review-Driven Insights)', () => {
  const analytics = new AnalyticsService();

  const sampleRestaurant: Restaurant = {
    id: 'gp_test_1',
    name: 'Test Bistro',
    cuisine: 'Mediterranean',
    neighborhood: 'Indiranagar',
    address: '100 Feet Road, Bengaluru',
    lat: 12.9716,
    lng: 77.5946,
    priceTier: '$$',
    avgPrice: 650,
    rating: 4.5,
    reviewCount: 40,
    dietaryOptions: ['Vegetarian Options'],
    dailyMenu: [],
    isActive: true,
    ownerId: 'system_places',
    servesVegetarianFood: true,
  };

  it('returns not enough feedback when zero reviews exist', () => {
    const res = analytics.analyzeRestaurantReviews(sampleRestaurant, [], []);
    expect(res.sentiment.sampleSize).toBe(0);
    const foodCat = res.dinerCategories.find((c) => c.id === 'food');
    expect(foodCat?.hasEnoughData).toBe(false);
  });

  it('computes sentiment and What Diners Say from actual review texts', () => {
    const res = analytics.analyzeRestaurantReviews(
      sampleRestaurant,
      [
        { author: 'A', rating: 5, text: 'Delicious fresh food and friendly quick service.' },
        { author: 'B', rating: 2, text: 'Overpriced and slow service, had to wait long.' },
      ],
      []
    );
    expect(res.sentiment.sampleSize).toBe(2);
    expect(res.sentiment.positiveCount).toBe(1);
    expect(res.sentiment.negativeCount).toBe(1);
    const serviceCat = res.dinerCategories.find((c) => c.id === 'service');
    expect(serviceCat?.supportingReviews).toBe(2);
  });
});

describe('RecommendationService (Weighted Scoring & Feedback)', () => {
  const recommender = new RecommendationService();
  const profile: UserProfile = {
    uid: 'u1',
    email: 'test@example.com',
    displayName: 'Test Diner',
    preferredCuisines: ['South Indian'],
    dietaryTags: ['Vegetarian'],
    budgetTier: '$$',
    spiceTolerance: 'medium',
    modelWeights: recommender.defaultWeights,
    feedbackCount: 0,
  };

  const baseRest: Restaurant = {
    id: 'r1',
    name: 'Sagar Tiffin',
    cuisine: 'South Indian',
    neighborhood: 'Jayanagar',
    address: 'Bengaluru',
    lat: 12.9716,
    lng: 77.5946,
    priceTier: '$$',
    avgPrice: null,
    rating: null,
    reviewCount: 0,
    dietaryOptions: ['Vegetarian'],
    dailyMenu: [],
    isActive: true,
    ownerId: 'system_osm',
  };

  it('handles restaurants without verified menus or ratings without fabricating dishes', () => {
    const ranked = recommender.rankRestaurants(
      [baseRest],
      12.9716,
      77.5946,
      profile,
      'recommended_nearby',
      getCurrencyForCountry('IN')
    );
    expect(ranked).toHaveLength(1);
    expect(ranked[0].topDish).toBeNull();
    expect(ranked[0].rankedDishes).toHaveLength(0);
    expect(ranked[0].recommendationSummary).toContain('Recommended because');
  });

  it('updates weights within bounded ranges on user feedback', () => {
    const next = recommender.updateWeightsFromFeedback(
      recommender.defaultWeights,
      baseRest,
      profile,
      'exact_match',
      5
    );
    const sum =
      next.cuisineWeight +
      next.dietaryWeight +
      next.distanceWeight +
      next.ratingWeight +
      next.valueWeight;
    expect(sum).toBeCloseTo(1, 2);
  });
});
