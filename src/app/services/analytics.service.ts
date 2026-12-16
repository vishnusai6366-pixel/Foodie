import { Injectable } from '@angular/core';
import type {
  GoogleReviewSnippet,
  RatingSnapshot,
  Restaurant,
  ReviewFeedback,
} from '../models/restaurant.models';

export interface DinerCategoryInsight {
  id: string;
  label: string;
  icon: 'food' | 'service' | 'value' | 'hygiene' | 'ambience' | 'portion' | 'dietary';
  supportingReviews: number;
  positiveCount: number;
  negativeCount: number;
  scorePct: number;
  qualitativeLabel: string;
  summary: string;
  hasEnoughData: boolean;
  disclaimer?: string;
}

export interface RatingDistributionBar {
  stars: 5 | 4 | 3 | 2 | 1;
  count: number;
  pct: number;
}

export interface SentimentSummary {
  sampleSize: number;
  positiveCount: number;
  neutralCount: number;
  negativeCount: number;
  positivePct: number;
  neutralPct: number;
  negativePct: number;
  methodLabel: string;
}

export interface ReviewMentionItem {
  label: string;
  count: number;
}

export interface RestaurantInsights {
  combinedReviewSampleCount: number;
  googleSampleCount: number;
  communityReviewCount: number;
  dinerCategories: DinerCategoryInsight[];
  ratingDistribution: RatingDistributionBar[];
  sentiment: SentimentSummary;
  appreciatedFeatures: ReviewMentionItem[];
  commonComplaints: ReviewMentionItem[];
  popularDishes: Array<{ dishName: string; mentions: number; sourceLabel: string }>;
}

interface UnifiedReviewText {
  rating: number;
  text: string;
  dishName?: string;
}

const POSITIVE_WORDS = [
  'great', 'amazing', 'delicious', 'excellent', 'fresh', 'friendly', 'fast', 'quick',
  'clean', 'tasty', 'authentic', 'good', 'love', 'loved', 'best', 'warm', 'generous',
  'flavorful', 'comfortable', 'cozy', 'attentive', 'polite', 'worth', 'reasonable', 'crispy',
  'wonderful', 'fantastic', 'perfect', 'superb', 'recommended', 'nice',
];

const NEGATIVE_WORDS = [
  'slow', 'cold', 'overpriced', 'expensive', 'dirty', 'rude', 'bland', 'salty', 'oily',
  'wait', 'waited', 'delayed', 'stale', 'bad', 'poor', 'mediocre', 'terrible', 'worst',
  'disappointing', 'small', 'tiny', 'noisy', 'crowded', 'undercooked', 'overcooked',
  'burnt', 'unhelpful', 'inconsistent', 'horrible', 'average',
];

const CATEGORY_SPECS: Array<{
  id: DinerCategoryInsight['id'];
  label: string;
  icon: DinerCategoryInsight['icon'];
  keywords: RegExp;
  disclaimer?: string;
}> = [
  {
    id: 'food',
    label: 'Food Taste & Quality',
    icon: 'food',
    keywords: /\b(food|taste|tasty|flavor|flavour|delicious|fresh|dish|meal|cook|spicy|crispy|authentic|bland|stale|burnt)\b/i,
  },
  {
    id: 'service',
    label: 'Service & Waiting Time',
    icon: 'service',
    keywords: /\b(service|staff|server|waiter|waitress|wait|waiting|quick|fast|slow|delay|delayed|attentive|polite|rude|friendly)\b/i,
  },
  {
    id: 'value',
    label: 'Value for Money',
    icon: 'value',
    keywords: /\b(price|value|worth|affordable|cheap|reasonable|expensive|overpriced|cost|budget|money)\b/i,
  },
  {
    id: 'hygiene',
    label: 'Cleanliness & Hygiene Feedback',
    icon: 'hygiene',
    keywords: /\b(clean|hygiene|hygienic|tidy|spotless|neat|dirty|messy|unclean|sanitary)\b/i,
    disclaimer: 'Based solely on diner remarks, not an official health inspection.',
  },
  {
    id: 'ambience',
    label: 'Ambience & Comfort',
    icon: 'ambience',
    keywords: /\b(ambience|ambiance|atmosphere|decor|seating|comfortable|cozy|vibe|quiet|noisy|loud|music|family|interior)\b/i,
  },
  {
    id: 'portion',
    label: 'Portion Size',
    icon: 'portion',
    keywords: /\b(portion|portions|serving|size|generous|filling|huge|small|tiny|quantity|enough)\b/i,
  },
  {
    id: 'dietary',
    label: 'Dietary Options',
    icon: 'dietary',
    keywords: /\b(vegetarian|vegan|gluten|halal|dairy|keto|nut|allergy|dietary|plant-based|jain)\b/i,
    disclaimer: 'Confirm allergen safety directly with restaurant staff.',
  },
];

@Injectable({ providedIn: 'root' })
export class AnalyticsService {
  analyzeRestaurantReviews(
    restaurant: Restaurant,
    googleReviews: GoogleReviewSnippet[],
    communityReviews: ReviewFeedback[]
  ): RestaurantInsights {
    const unified: UnifiedReviewText[] = [
      ...googleReviews.map((r) => ({ rating: r.rating, text: r.text || '' })),
      ...communityReviews.map((r) => ({
        rating: r.rating,
        text: `${r.comment || ''} ${r.dietaryMatch || ''}`.trim(),
        dishName: r.dishName,
      })),
    ];

    const dinerCategories = this.computeDinerCategories(unified, restaurant);
    const ratingDistribution = this.computeRatingDistribution(unified);
    const sentiment = this.computeSentiment(unified);
    const { appreciatedFeatures, commonComplaints } = this.extractHighlightsAndComplaints(unified);
    const popularDishes = this.extractPopularDishes(restaurant, communityReviews, googleReviews);

    return {
      combinedReviewSampleCount: unified.length,
      googleSampleCount: googleReviews.length,
      communityReviewCount: communityReviews.length,
      dinerCategories,
      ratingDistribution,
      sentiment,
      appreciatedFeatures,
      commonComplaints,
      popularDishes,
    };
  }

  private scoreTextPolarity(text: string, fallbackRating: number): 'pos' | 'neg' | 'neu' {
    const tokens = text.toLowerCase().match(/[a-z]+/g) ?? [];
    let posHits = 0;
    let negHits = 0;
    for (const token of tokens) {
      if (POSITIVE_WORDS.includes(token)) posHits++;
      if (NEGATIVE_WORDS.includes(token)) negHits++;
    }
    if (posHits > negHits) return 'pos';
    if (negHits > posHits) return 'neg';
    if (fallbackRating >= 4) return 'pos';
    if (fallbackRating > 0 && fallbackRating <= 2.5) return 'neg';
    return 'neu';
  }

  private computeDinerCategories(
    reviews: UnifiedReviewText[],
    restaurant: Restaurant
  ): DinerCategoryInsight[] {
    return CATEGORY_SPECS.map((spec) => {
      const matching = reviews.filter((r) => spec.keywords.test(r.text));
      let positiveCount = 0;
      let negativeCount = 0;

      for (const item of matching) {
        const polarity = this.scoreTextPolarity(item.text, item.rating);
        if (polarity === 'pos') positiveCount++;
        else if (polarity === 'neg') negativeCount++;
      }

      // Dietary verified signal from provider if no text mentions yet
      if (spec.id === 'dietary' && matching.length === 0 && restaurant.servesVegetarianFood === true) {
        return {
          id: spec.id,
          label: spec.label,
          icon: spec.icon,
          supportingReviews: 0,
          positiveCount: 0,
          negativeCount: 0,
          scorePct: 0,
          qualitativeLabel: 'Vegetarian options listed',
          summary: 'Provider indicates vegetarian dishes are served; no detailed diner dietary reviews yet.',
          hasEnoughData: true,
          disclaimer: spec.disclaimer,
        };
      }

      if (matching.length === 0) {
        return {
          id: spec.id,
          label: spec.label,
          icon: spec.icon,
          supportingReviews: 0,
          positiveCount: 0,
          negativeCount: 0,
          scorePct: 0,
          qualitativeLabel: 'Not enough customer feedback',
          summary: 'Not enough customer feedback mentioning this aspect yet.',
          hasEnoughData: false,
          disclaimer: spec.disclaimer,
        };
      }

      const decisive = positiveCount + negativeCount;
      const scorePct =
        decisive > 0
          ? Math.round((positiveCount / decisive) * 100)
          : Math.round(
              (matching.reduce((s, m) => s + (m.rating || 3), 0) / matching.length / 5) * 100
            );

      const qualitativeLabel =
        spec.id === 'service'
          ? scorePct >= 75
            ? 'Generally quick & attentive'
            : scorePct >= 50
              ? 'Mixed wait times'
              : 'Service delays reported'
          : scorePct >= 80
            ? 'Highly appreciated'
            : scorePct >= 55
              ? 'Generally positive'
              : scorePct >= 40
                ? 'Mixed feedback'
                : 'Needs improvement';

      const summary = `${positiveCount} positive and ${negativeCount} critical mention${negativeCount === 1 ? '' : 's'} across ${matching.length} review${matching.length === 1 ? '' : 's'}.`;

      return {
        id: spec.id,
        label: spec.label,
        icon: spec.icon,
        supportingReviews: matching.length,
        positiveCount,
        negativeCount,
        scorePct,
        qualitativeLabel,
        summary,
        hasEnoughData: true,
        disclaimer: spec.disclaimer,
      };
    });
  }

  private computeRatingDistribution(reviews: UnifiedReviewText[]): RatingDistributionBar[] {
    const counts: Record<1 | 2 | 3 | 4 | 5, number> = { 5: 0, 4: 0, 3: 0, 2: 0, 1: 0 };
    let validCount = 0;
    for (const r of reviews) {
      const rounded = Math.round(r.rating);
      if (rounded >= 1 && rounded <= 5) {
        counts[rounded as 1 | 2 | 3 | 4 | 5] += 1;
        validCount += 1;
      }
    }
    const stars: Array<5 | 4 | 3 | 2 | 1> = [5, 4, 3, 2, 1];
    return stars.map((s) => ({
      stars: s,
      count: counts[s],
      pct: validCount > 0 ? Math.round((counts[s] / validCount) * 100) : 0,
    }));
  }

  private computeSentiment(reviews: UnifiedReviewText[]): SentimentSummary {
    let positiveCount = 0;
    let neutralCount = 0;
    let negativeCount = 0;

    for (const r of reviews) {
      const polarity = this.scoreTextPolarity(r.text, r.rating);
      if (polarity === 'pos') positiveCount++;
      else if (polarity === 'neg') negativeCount++;
      else neutralCount++;
    }

    const total = reviews.length;
    return {
      sampleSize: total,
      positiveCount,
      neutralCount,
      negativeCount,
      positivePct: total > 0 ? Math.round((positiveCount / total) * 100) : 0,
      neutralPct: total > 0 ? Math.round((neutralCount / total) * 100) : 0,
      negativePct: total > 0 ? Math.round((negativeCount / total) * 100) : 0,
      methodLabel: 'Lexicon & star-rating heuristic over accessible customer reviews (non-LLM)',
    };
  }

  private extractHighlightsAndComplaints(reviews: UnifiedReviewText[]): {
    appreciatedFeatures: ReviewMentionItem[];
    commonComplaints: ReviewMentionItem[];
  } {
    const posThemes: Array<{ label: string; regex: RegExp }> = [
      { label: 'Flavorful / fresh food', regex: /\b(delicious|tasty|fresh|flavorful|authentic|amazing food|great food)\b/i },
      { label: 'Friendly & attentive staff', regex: /\b(friendly|polite|attentive|great service|warm|welcoming)\b/i },
      { label: 'Fast turnaround', regex: /\b(fast|quick|prompt|timely)\b/i },
      { label: 'Good value for money', regex: /\b(worth|reasonable|good value|affordable|great price)\b/i },
      { label: 'Pleasant ambience', regex: /\b(cozy|clean|nice ambience|comfortable|great vibe|atmosphere)\b/i },
      { label: 'Generous portions', regex: /\b(generous|filling|big portion|good quantity)\b/i },
    ];

    const negThemes: Array<{ label: string; regex: RegExp }> = [
      { label: 'Slow service or wait times', regex: /\b(slow|long wait|waited|delayed|took forever)\b/i },
      { label: 'High pricing for portion', regex: /\b(expensive|overpriced|pricey|small portion|tiny portion)\b/i },
      { label: 'Inconsistent taste / temperature', regex: /\b(bland|cold|salty|oily|undercooked|overcooked|inconsistent)\b/i },
      { label: 'Crowded or noisy seating', regex: /\b(noisy|loud|crowded|cramped)\b/i },
      { label: 'Cleanliness concerns', regex: /\b(dirty|unclean|messy)\b/i },
    ];

    const appreciatedFeatures = posThemes
      .map((t) => ({
        label: t.label,
        count: reviews.filter((r) => t.regex.test(r.text)).length,
      }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count);

    const commonComplaints = negThemes
      .map((t) => ({
        label: t.label,
        count: reviews.filter((r) => t.regex.test(r.text)).length,
      }))
      .filter((item) => item.count > 0)
      .sort((a, b) => b.count - a.count);

    return { appreciatedFeatures, commonComplaints };
  }

  private extractPopularDishes(
    restaurant: Restaurant,
    communityReviews: ReviewFeedback[],
    googleReviews: GoogleReviewSnippet[]
  ): Array<{ dishName: string; mentions: number; sourceLabel: string }> {
    const counts = new Map<string, { display: string; count: number; source: string }>();

    for (const rev of communityReviews) {
      const name = rev.dishName?.trim();
      if (!name) continue;
      const key = name.toLowerCase();
      const prev = counts.get(key);
      counts.set(key, {
        display: prev?.display || name,
        count: (prev?.count || 0) + 1,
        source: rev.isUserSubmittedDish ? 'Customer-submitted reviews' : 'Foodie dish reviews',
      });
    }

    // Also match verified menu dish names mentioned in Google review text
    for (const dish of restaurant.dailyMenu) {
      const dishLower = dish.name.toLowerCase();
      let hits = 0;
      for (const gr of googleReviews) {
        if ((gr.text || '').toLowerCase().includes(dishLower)) {
          hits += 1;
        }
      }
      if (hits > 0) {
        const prev = counts.get(dishLower);
        counts.set(dishLower, {
          display: dish.name,
          count: (prev?.count || 0) + hits,
          source: 'Review mentions (not sales volume)',
        });
      }
    }

    return Array.from(counts.values())
      .sort((a, b) => b.count - a.count)
      .slice(0, 6)
      .map((item) => ({
        dishName: item.display,
        mentions: item.count,
        sourceLabel: item.source,
      }));
  }

  filterSnapshotsByPeriod(
    snapshots: RatingSnapshot[],
    period: '7d' | '30d' | '90d'
  ): RatingSnapshot[] {
    const days = period === '7d' ? 7 : period === '30d' ? 30 : 90;
    const cutoff = Date.now() - days * 24 * 60 * 60 * 1000;
    return snapshots
      .filter((s) => s.recordedAtMs >= cutoff)
      .sort((a, b) => a.recordedAtMs - b.recordedAtMs);
  }
}
