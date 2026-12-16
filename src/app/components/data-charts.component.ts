import { Component, computed, inject, input, signal } from '@angular/core';
import type {
  ModelWeights,
  RatingSnapshot,
  Restaurant,
  ReviewFeedback,
} from '../models/restaurant.models';
import { AnalyticsService } from '../services/analytics.service';

@Component({
  selector: 'app-restaurant-analytics-panel',
  standalone: true,
  template: `
    <div class="space-y-6">
      <!-- A. Overall Customer Rating Header -->
      <div class="grid grid-cols-1 sm:grid-cols-3 gap-4">
        <div class="p-4 rounded-2xl bg-[#FAF8F5] border border-stone-200/80">
          <p class="text-xs font-medium text-stone-500">Overall Rating</p>
          @if (restaurant().rating != null) {
            <p class="mt-1 font-stats text-3xl font-bold text-stone-900 tabular-nums">
              {{ restaurant().rating!.toFixed(2) }} <span class="text-amber-500 text-2xl">★</span>
            </p>
            <p class="mt-1 text-xs text-stone-600">
              {{ restaurant().reviewCount.toLocaleString() }} total reviews · {{ sourceLabel() }}
            </p>
          } @else {
            <p class="mt-1 font-display text-lg font-semibold text-stone-700">No verified rating yet</p>
            <p class="mt-1 text-xs text-stone-500">Provider has no rating for this venue yet.</p>
          }
          @if (restaurant().lastFetchedAt) {
            <p class="mt-1.5 text-[11px] text-stone-400">
              Updated {{ formatTimestamp(restaurant().lastFetchedAt!) }}
            </p>
          }
        </div>

        <!-- C. Customer Sentiment Summary -->
        <div class="sm:col-span-2 p-4 rounded-2xl bg-[#FAF8F5] border border-stone-200/80 flex flex-col justify-between">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <p class="text-xs font-medium text-stone-500">Customer Sentiment Analysis</p>
              <p class="text-xs text-stone-600">{{ insights().sentiment.methodLabel }}</p>
            </div>
            <span class="font-stats text-xs font-semibold text-stone-700 tabular-nums">
              Sample: {{ insights().sentiment.sampleSize }} review{{ insights().sentiment.sampleSize === 1 ? '' : 's' }}
            </span>
          </div>

          @if (insights().sentiment.sampleSize === 0) {
            <p class="mt-3 text-sm text-stone-600">
              Not enough customer review text available yet to compute sentiment percentages.
            </p>
          } @else {
            <div class="mt-3 space-y-2.5">
              <div class="h-3 w-full rounded-full overflow-hidden flex bg-stone-200" role="img" aria-label="Customer sentiment distribution">
                <div
                  class="bg-emerald-600 h-full transition-all"
                  [style.width.%]="insights().sentiment.positivePct"
                  [title]="'Positive: ' + insights().sentiment.positivePct + '%'"
                ></div>
                <div
                  class="bg-amber-400 h-full transition-all"
                  [style.width.%]="insights().sentiment.neutralPct"
                  [title]="'Neutral: ' + insights().sentiment.neutralPct + '%'"
                ></div>
                <div
                  class="bg-rose-600 h-full transition-all"
                  [style.width.%]="insights().sentiment.negativePct"
                  [title]="'Negative: ' + insights().sentiment.negativePct + '%'"
                ></div>
              </div>
              <div class="flex flex-wrap items-center gap-4 text-xs font-stats tabular-nums">
                <span class="inline-flex items-center gap-1.5 text-emerald-800 font-semibold">
                  <span class="w-2.5 h-2.5 rounded-full bg-emerald-600"></span>
                  Positive: {{ insights().sentiment.positivePct }}% ({{ insights().sentiment.positiveCount }})
                </span>
                <span class="inline-flex items-center gap-1.5 text-amber-800 font-semibold">
                  <span class="w-2.5 h-2.5 rounded-full bg-amber-400"></span>
                  Neutral: {{ insights().sentiment.neutralPct }}% ({{ insights().sentiment.neutralCount }})
                </span>
                <span class="inline-flex items-center gap-1.5 text-rose-800 font-semibold">
                  <span class="w-2.5 h-2.5 rounded-full bg-rose-600"></span>
                  Negative: {{ insights().sentiment.negativePct }}% ({{ insights().sentiment.negativeCount }})
                </span>
              </div>
            </div>
          }
        </div>
      </div>

      <!-- What Diners Say -->
      <div class="p-5 rounded-2xl bg-white border border-stone-200/80 space-y-4">
        <div class="flex flex-wrap items-center justify-between gap-2">
          <div>
            <p class="text-xs font-medium text-[#C83228]">Review-Driven Breakdown</p>
            <h4 class="font-display text-lg font-semibold text-stone-900">What Diners Say</h4>
          </div>
          <span class="text-xs text-stone-500 font-stats tabular-nums">
            Based on {{ insights().combinedReviewSampleCount }} accessible review{{ insights().combinedReviewSampleCount === 1 ? '' : 's' }}
          </span>
        </div>

        <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
          @for (cat of insights().dinerCategories; track cat.id) {
            <div class="p-3.5 rounded-xl bg-[#FAF8F5] border border-stone-200/70 space-y-2">
              <div class="flex items-center justify-between gap-2">
                <div class="flex items-center gap-2 min-w-0">
                  <span class="w-7 h-7 rounded-lg bg-white border border-stone-200 flex items-center justify-center text-stone-700 shrink-0" aria-hidden="true">
                    @switch (cat.icon) {
                      @case ('food') { 🍽 }
                      @case ('service') { ⏱ }
                      @case ('value') { 💳 }
                      @case ('hygiene') { ✨ }
                      @case ('ambience') { 🪑 }
                      @case ('portion') { 🥣 }
                      @case ('dietary') { 🥗 }
                    }
                  </span>
                  <span class="text-xs font-semibold text-stone-900 truncate">{{ cat.label }}</span>
                </div>
                <span
                  class="text-[11px] font-semibold px-2 py-0.5 rounded-md whitespace-nowrap"
                  [class]="!cat.hasEnoughData
                    ? 'bg-stone-200/70 text-stone-600'
                    : cat.scorePct >= 70
                      ? 'bg-emerald-100 text-emerald-800'
                      : cat.scorePct >= 45
                        ? 'bg-amber-100 text-amber-800'
                        : 'bg-rose-100 text-rose-800'"
                >
                  {{ cat.qualitativeLabel }}
                </span>
              </div>

              @if (cat.hasEnoughData && cat.supportingReviews > 0) {
                <div class="h-2 w-full rounded-full bg-stone-200 overflow-hidden" [title]="cat.scorePct + '% positive across ' + cat.supportingReviews + ' reviews'">
                  <div
                    class="h-full rounded-full transition-all duration-300"
                    [class]="cat.scorePct >= 70 ? 'bg-emerald-600' : cat.scorePct >= 45 ? 'bg-amber-500' : 'bg-rose-600'"
                    [style.width.%]="cat.scorePct"
                  ></div>
                </div>
              }

              <p class="text-xs text-stone-600 leading-relaxed">{{ cat.summary }}</p>
              @if (cat.disclaimer) {
                <p class="text-[11px] text-stone-400">{{ cat.disclaimer }}</p>
              }
            </div>
          }
        </div>
      </div>

      <!-- B. Rating Distribution & D. Historical Rating Trends -->
      <div class="grid grid-cols-1 lg:grid-cols-2 gap-5">
        <!-- Rating Distribution -->
        <div class="p-5 rounded-2xl bg-white border border-stone-200/80 space-y-3">
          <div>
            <h4 class="font-display text-base font-semibold text-stone-900">Rating Distribution</h4>
            <p class="text-xs text-stone-500">
              Accessible sample: {{ insights().combinedReviewSampleCount }} reviews
              @if (restaurant().reviewCount > insights().combinedReviewSampleCount) {
                <span> (out of {{ restaurant().reviewCount.toLocaleString() }} total external reviews)</span>
              }
            </p>
          </div>

          @if (insights().combinedReviewSampleCount === 0) {
            <p class="text-sm text-stone-500 py-4">No individual customer reviews accessible yet for a star breakdown.</p>
          } @else {
            <div class="space-y-2 pt-1">
              @for (bar of insights().ratingDistribution; track bar.stars) {
                <div class="flex items-center gap-3 text-xs">
                  <span class="font-stats font-semibold text-stone-700 w-8 tabular-nums">{{ bar.stars }}★</span>
                  <div class="flex-1 h-2.5 rounded-full bg-stone-100 overflow-hidden" [title]="bar.count + ' reviews (' + bar.pct + '%)'">
                    <div class="h-full rounded-full bg-amber-500 transition-all" [style.width.%]="bar.pct"></div>
                  </div>
                  <span class="font-stats text-stone-600 w-14 text-right tabular-nums">{{ bar.count }} ({{ bar.pct }}%)</span>
                </div>
              }
            </div>
          }
        </div>

        <!-- Historical Rating Trends -->
        <div class="p-5 rounded-2xl bg-white border border-stone-200/80 space-y-3">
          <div class="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h4 class="font-display text-base font-semibold text-stone-900">Historical Rating Trend</h4>
              <p class="text-xs text-stone-500">Recorded over time in Cloud Firestore</p>
            </div>
            <div class="inline-flex rounded-lg bg-stone-100 p-0.5 text-xs">
              @for (p of periods; track p.id) {
                <button
                  type="button"
                  (click)="selectedPeriod.set(p.id)"
                  class="px-2.5 py-1 rounded-md font-medium transition-colors"
                  [class]="selectedPeriod() === p.id ? 'bg-white text-stone-900 shadow-xs' : 'text-stone-600 hover:text-stone-900'"
                >
                  {{ p.label }}
                </button>
              }
            </div>
          </div>

          @if (filteredHistory().length < 2) {
            <div class="py-6 text-center rounded-xl bg-[#FAF8F5] border border-dashed border-stone-200">
              <p class="text-sm font-medium text-stone-700">Rating history is not available yet</p>
              <p class="mt-1 text-xs text-stone-500 max-w-xs mx-auto">
                Historical snapshots build automatically as this venue is tracked over time. Foodie never fabricates past ratings.
              </p>
            </div>
          } @else {
            <svg viewBox="0 0 280 130" class="w-full h-32 block" role="img" aria-label="Historical rating trend chart">
              <line x1="28" y1="20" x2="266" y2="20" stroke="#E7E5E4" stroke-dasharray="3 3" />
              <line x1="28" y1="62" x2="266" y2="62" stroke="#E7E5E4" stroke-dasharray="3 3" />
              <line x1="28" y1="104" x2="266" y2="104" stroke="#E7E5E4" stroke-dasharray="3 3" />
              <text x="4" y="24" class="fill-stone-400 text-[9px] font-stats">5.0</text>
              <text x="4" y="66" class="fill-stone-400 text-[9px] font-stats">4.0</text>
              <text x="4" y="108" class="fill-stone-400 text-[9px] font-stats">3.0</text>
              <path [attr.d]="historyLinePath()" fill="none" stroke="#C83228" stroke-width="2.25" stroke-linecap="round" />
              @for (pt of historyPoints(); track pt.label) {
                <circle [attr.cx]="pt.x" [attr.cy]="pt.y" r="3.5" fill="#FFFFFF" stroke="#C83228" stroke-width="2">
                  <title>{{ pt.label }}: {{ pt.rating.toFixed(2) }}★</title>
                </circle>
              }
            </svg>
          }
        </div>
      </div>

      <!-- E, F, G: Appreciated Features, Common Complaints, Popular Dishes -->
      <div class="grid grid-cols-1 md:grid-cols-3 gap-4">
        <div class="p-4 rounded-2xl bg-white border border-stone-200/80 space-y-2.5">
          <h4 class="font-display text-sm font-semibold text-stone-900">Most Appreciated</h4>
          @if (insights().appreciatedFeatures.length === 0) {
            <p class="text-xs text-stone-500">Not enough review text to extract highlights yet.</p>
          } @else {
            <ul class="space-y-1.5 text-xs">
              @for (item of insights().appreciatedFeatures; track item.label) {
                <li class="flex items-center justify-between gap-2 text-stone-700">
                  <span>{{ item.label }}</span>
                  <span class="font-stats font-semibold text-emerald-700 tabular-nums">{{ item.count }}</span>
                </li>
              }
            </ul>
          }
        </div>

        <div class="p-4 rounded-2xl bg-white border border-stone-200/80 space-y-2.5">
          <h4 class="font-display text-sm font-semibold text-stone-900">Common Complaints</h4>
          @if (insights().commonComplaints.length === 0) {
            <p class="text-xs text-stone-500">No recurring complaints detected in accessible reviews.</p>
          } @else {
            <ul class="space-y-1.5 text-xs">
              @for (item of insights().commonComplaints; track item.label) {
                <li class="flex items-center justify-between gap-2 text-stone-700">
                  <span>{{ item.label }}</span>
                  <span class="font-stats font-semibold text-rose-700 tabular-nums">{{ item.count }}</span>
                </li>
              }
            </ul>
          }
        </div>

        <div class="p-4 rounded-2xl bg-white border border-stone-200/80 space-y-2.5">
          <h4 class="font-display text-sm font-semibold text-stone-900">Popular Dishes (Review Mentions)</h4>
          @if (insights().popularDishes.length === 0) {
            <p class="text-xs text-stone-500">No dish mentions recorded in reviews yet.</p>
          } @else {
            <ul class="space-y-2 text-xs">
              @for (d of insights().popularDishes; track d.dishName) {
                <li class="flex items-start justify-between gap-2">
                  <div>
                    <p class="font-medium text-stone-900">{{ d.dishName }}</p>
                    <p class="text-[11px] text-stone-400">{{ d.sourceLabel }}</p>
                  </div>
                  <span class="font-stats font-semibold text-[#C83228] tabular-nums shrink-0">{{ d.mentions }}×</span>
                </li>
              }
            </ul>
          }
        </div>
      </div>
    </div>
  `,
})
export class RestaurantAnalyticsPanelComponent {
  private readonly analytics = inject(AnalyticsService);

  readonly restaurant = input.required<Restaurant>();
  readonly communityReviews = input.required<ReviewFeedback[]>();
  readonly ratingSnapshots = input<RatingSnapshot[]>([]);

  readonly selectedPeriod = signal<'7d' | '30d' | '90d'>('30d');
  readonly periods = [
    { id: '7d' as const, label: '7D' },
    { id: '30d' as const, label: '30D' },
    { id: '90d' as const, label: '90D' },
  ];

  readonly insights = computed(() => {
    const rest = this.restaurant();
    return this.analytics.analyzeRestaurantReviews(
      rest,
      rest.googleReviews ?? [],
      this.communityReviews()
    );
  });

  readonly filteredHistory = computed(() =>
    this.analytics.filterSnapshotsByPeriod(this.ratingSnapshots(), this.selectedPeriod())
  );

  readonly historyPoints = computed(() => {
    const rows = this.filteredHistory();
    return rows.map((r, i) => {
      const x = 36 + (i / Math.max(1, rows.length - 1)) * 224;
      const clamped = Math.max(3.0, Math.min(5.0, r.rating));
      const y = 104 - ((clamped - 3.0) / 2.0) * 84;
      return {
        x: Number(x.toFixed(1)),
        y: Number(y.toFixed(1)),
        rating: r.rating,
        label: new Date(r.recordedAtMs).toLocaleDateString(),
      };
    });
  });

  readonly historyLinePath = computed(() =>
    this.historyPoints()
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
      .join(' ')
  );

  readonly sourceLabel = computed(() => {
    switch (this.restaurant().source) {
      case 'google_places':
        return 'Google Places';
      case 'openstreetmap':
        return 'OpenStreetMap & Foodie';
      default:
        return 'Verified Records';
    }
  });

  formatTimestamp(iso: string): string {
    try {
      return new Date(iso).toLocaleString();
    } catch {
      return iso;
    }
  }
}

@Component({
  selector: 'app-cuisine-analytics-chart',
  standalone: true,
  template: `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <!-- Discovered Nearby Cuisine Distribution -->
      <div class="lg:col-span-7 p-6 rounded-2xl bg-white border border-stone-200/80">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <p class="text-xs font-medium text-stone-500">Live Area Summary</p>
            <h3 class="font-display text-xl font-semibold text-stone-900">
              Nearby Venues by Cuisine
            </h3>
          </div>
          <span class="font-stats text-xs text-stone-600 tabular-nums">
            {{ restaurants().length }} discovered · {{ totalReviewsCount().toLocaleString() }} provider reviews
          </span>
        </div>

        @if (cuisineStats().length === 0) {
          <p class="text-sm text-stone-500 py-6">Discover nearby restaurants above to view cuisine statistics.</p>
        } @else {
          <div class="space-y-3.5">
            @for (row of cuisineStats(); track row.cuisine) {
              <div>
                <div class="flex items-center justify-between text-xs mb-1.5 gap-2">
                  <span class="font-medium text-stone-800">{{ row.cuisine }} ({{ row.venueCount }})</span>
                  <span class="font-stats text-stone-600 tabular-nums">
                    @if (row.avgRating != null) {
                      {{ row.avgRating.toFixed(2) }}★ · {{ row.reviews.toLocaleString() }} reviews
                    } @else {
                      No provider rating yet
                    }
                  </span>
                </div>
                <div class="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden" [title]="row.venueCount + ' nearby venues'">
                  <div
                    class="h-full rounded-full bg-[#C83228] transition-all duration-300"
                    [style.width.%]="row.barPct"
                  ></div>
                </div>
              </div>
            }
          </div>
        }
      </div>

      <!-- Transparent Scoring Weights -->
      <div class="lg:col-span-5 p-6 rounded-2xl bg-white border border-stone-200/80 flex flex-col justify-between">
        <div>
          <p class="text-xs font-medium text-stone-500">Explainable Weighted Algorithm</p>
          <h3 class="font-display text-xl font-semibold text-stone-900">
            Your Ranking Preference Weights
          </h3>
          <p class="mt-1.5 text-xs text-stone-600 leading-relaxed">
            Foodie ranks nearby restaurants using these transparent preference weights stored in Cloud Firestore, adjusted slightly each time you submit a review.
          </p>
        </div>

        <div class="my-6 space-y-3.5">
          @for (w of weightRows(); track w.label) {
            <div>
              <div class="flex items-center justify-between text-xs mb-1">
                <span class="font-medium text-stone-800">{{ w.label }}</span>
                <span class="font-stats font-semibold text-stone-900 tabular-nums">{{ w.pct }}%</span>
              </div>
              <div class="h-2 w-full rounded-full bg-stone-100 overflow-hidden">
                <div
                  class="h-full rounded-full transition-all duration-300"
                  [class]="w.colorClass"
                  [style.width.%]="w.barScale"
                ></div>
              </div>
            </div>
          }
        </div>

        <div class="pt-4 border-t border-stone-200/80 flex items-center justify-between text-xs text-stone-600">
          <span>Your submitted reviews</span>
          <span class="font-stats font-semibold text-stone-900 tabular-nums">{{ feedbackCount() }}</span>
        </div>
      </div>
    </div>
  `,
})
export class CuisineAnalyticsChartComponent {
  readonly restaurants = input.required<Restaurant[]>();
  readonly weights = input.required<ModelWeights>();
  readonly feedbackCount = input<number>(0);

  readonly totalReviewsCount = computed(() =>
    this.restaurants().reduce((sum, r) => sum + r.reviewCount, 0)
  );

  readonly cuisineStats = computed(() => {
    const map = new Map<string, { reviews: number; ratingSum: number; ratedCount: number; venueCount: number }>();
    for (const r of this.restaurants()) {
      const prev = map.get(r.cuisine) ?? { reviews: 0, ratingSum: 0, ratedCount: 0, venueCount: 0 };
      const hasRating = typeof r.rating === 'number' && r.rating > 0;
      map.set(r.cuisine, {
        reviews: prev.reviews + r.reviewCount,
        ratingSum: prev.ratingSum + (hasRating ? r.rating! : 0),
        ratedCount: prev.ratedCount + (hasRating ? 1 : 0),
        venueCount: prev.venueCount + 1,
      });
    }
    const rows = Array.from(map.entries()).map(([cuisine, s]) => ({
      cuisine,
      venueCount: s.venueCount,
      reviews: s.reviews,
      avgRating: s.ratedCount > 0 ? s.ratingSum / s.ratedCount : null,
    }));
    const maxVenues = Math.max(1, ...rows.map((r) => r.venueCount));
    return rows
      .sort((a, b) => b.venueCount - a.venueCount)
      .slice(0, 8)
      .map((r) => ({
        ...r,
        barPct: Math.max(14, Math.round((r.venueCount / maxVenues) * 100)),
      }));
  });

  readonly weightRows = computed(() => {
    const w = this.weights();
    const rows = [
      { label: 'Cuisine Affinity', value: w.cuisineWeight, colorClass: 'bg-[#C83228]' },
      { label: 'Dietary Match', value: w.dietaryWeight, colorClass: 'bg-emerald-600' },
      { label: 'Distance Proximity', value: w.distanceWeight, colorClass: 'bg-amber-600' },
      { label: 'Customer Rating', value: w.ratingWeight, colorClass: 'bg-stone-800' },
      { label: 'Budget Fit', value: w.valueWeight, colorClass: 'bg-stone-500' },
    ];
    return rows.map((r) => ({
      ...r,
      pct: Math.round(r.value * 100),
      barScale: Math.min(100, Math.round(r.value * 210)),
    }));
  });
}
