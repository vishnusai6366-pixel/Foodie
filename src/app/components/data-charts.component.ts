import { Component, computed, input } from '@angular/core';
import type {
  DimensionScores,
  ModelWeights,
  Restaurant,
} from '../models/restaurant.models';

@Component({
  selector: 'app-restaurant-radar-chart',
  standalone: true,
  template: `
    <div class="grid grid-cols-1 md:grid-cols-2 gap-6">
      <!-- 5-Axis Quality Radar -->
      <div class="p-5 rounded-2xl bg-[#FAF9F6] border border-stone-200/80">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="text-xs font-medium text-stone-500">Quality Profile</p>
            <h4 class="text-sm font-semibold text-stone-900">5-Axis Restaurant Index</h4>
          </div>
          <span class="font-mono text-xs font-semibold text-[#C83228] tabular-nums">
            Avg {{ averageScore() }}/100
          </span>
        </div>

        <svg viewBox="0 0 260 230" class="w-full max-w-[260px] mx-auto block" role="img" aria-label="Restaurant 5-axis quality radar chart">
          <!-- Concentric Grid Pentagons -->
          @for (ring of rings; track ring) {
            <polygon
              [attr.points]="pentagonPoints(ring)"
              fill="none"
              stroke="#E7E5E4"
              stroke-width="1"
            />
          }

          <!-- Spokes -->
          @for (axis of axes(); track axis.label) {
            <line
              x1="130"
              y1="115"
              [attr.x2]="axis.outerX"
              [attr.y2]="axis.outerY"
              stroke="#E7E5E4"
              stroke-width="1"
            />
          }

          <!-- Data Polygon -->
          <polygon
            [attr.points]="dataPolygon()"
            fill="rgba(200, 50, 40, 0.16)"
            stroke="#C83228"
            stroke-width="2"
            stroke-linejoin="round"
          />

          <!-- Vertices & Labels -->
          @for (axis of axes(); track axis.label) {
            <circle
              [attr.cx]="axis.valueX"
              [attr.cy]="axis.valueY"
              r="3.5"
              fill="#C83228"
            />
            <text
              [attr.x]="axis.labelX"
              [attr.y]="axis.labelY"
              text-anchor="middle"
              dominant-baseline="middle"
              class="fill-stone-600 text-[10px] font-medium"
            >
              {{ axis.label }}
            </text>
            <text
              [attr.x]="axis.labelX"
              [attr.y]="axis.labelY + 12"
              text-anchor="middle"
              dominant-baseline="middle"
              class="fill-stone-900 text-[10px] font-mono font-semibold"
            >
              {{ axis.value }}
            </text>
          }
        </svg>
      </div>

      <!-- 7-Day Rating Trajectory -->
      <div class="p-5 rounded-2xl bg-[#FAF9F6] border border-stone-200/80 flex flex-col justify-between">
        <div class="flex items-center justify-between mb-3">
          <div>
            <p class="text-xs font-medium text-stone-500">Rolling Feedback</p>
            <h4 class="text-sm font-semibold text-stone-900">7-Day Rating Trajectory</h4>
          </div>
          <span class="font-mono text-xs font-semibold text-emerald-700 tabular-nums">
            {{ latestTrend() }}★
          </span>
        </div>

        <svg viewBox="0 0 280 150" class="w-full h-40 block" role="img" aria-label="7-day restaurant rating sparkline">
          <defs>
            <linearGradient id="trendGrad" x1="0" y1="0" x2="0" y2="1">
              <stop offset="0%" stop-color="#C83228" stop-opacity="0.22" />
              <stop offset="100%" stop-color="#C83228" stop-opacity="0" />
            </linearGradient>
          </defs>

          <!-- Horizontal Reference Lines -->
          <line x1="28" y1="22" x2="266" y2="22" stroke="#E7E5E4" stroke-dasharray="3 3" />
          <line x1="28" y1="68" x2="266" y2="68" stroke="#E7E5E4" stroke-dasharray="3 3" />
          <line x1="28" y1="114" x2="266" y2="114" stroke="#E7E5E4" stroke-dasharray="3 3" />

          <text x="4" y="25" class="fill-stone-400 text-[9px] font-mono">5.0</text>
          <text x="4" y="71" class="fill-stone-400 text-[9px] font-mono">4.4</text>
          <text x="4" y="117" class="fill-stone-400 text-[9px] font-mono">3.8</text>

          <path [attr.d]="trendAreaPath()" fill="url(#trendGrad)" />
          <path
            [attr.d]="trendLinePath()"
            fill="none"
            stroke="#C83228"
            stroke-width="2.25"
            stroke-linecap="round"
            stroke-linejoin="round"
          />

          @for (pt of trendPoints(); track pt.day) {
            <circle [attr.cx]="pt.x" [attr.cy]="pt.y" r="3.5" fill="#FFFFFF" stroke="#C83228" stroke-width="2" />
            <text [attr.x]="pt.x" y="138" text-anchor="middle" class="fill-stone-500 text-[9px] font-mono">
              {{ pt.day }}
            </text>
          }
        </svg>

        <div class="pt-3 border-t border-stone-200/80 flex items-center justify-between text-xs text-stone-600">
          <span>Dietary clarity index</span>
          <span class="font-mono font-semibold text-stone-900 tabular-nums">{{ scores().dietaryClarity }}%</span>
        </div>
      </div>
    </div>
  `,
})
export class RestaurantRadarChartComponent {
  readonly scores = input.required<DimensionScores>();
  readonly weeklyTrend = input.required<number[]>();

  readonly rings = [0.25, 0.5, 0.75, 1];
  private readonly cx = 130;
  private readonly cy = 115;
  private readonly radius = 72;

  readonly averageScore = computed(() => {
    const s = this.scores();
    return Math.round((s.flavor + s.freshness + s.value + s.speed + s.dietaryClarity) / 5);
  });

  readonly axes = computed(() => {
    const s = this.scores();
    const items = [
      { label: 'Flavor', value: s.flavor },
      { label: 'Freshness', value: s.freshness },
      { label: 'Value', value: s.value },
      { label: 'Speed', value: s.speed },
      { label: 'Dietary', value: s.dietaryClarity },
    ];
    return items.map((item, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / 5;
      const ratio = Math.max(0.2, Math.min(1, item.value / 100));
      return {
        ...item,
        outerX: this.cx + Math.cos(angle) * this.radius,
        outerY: this.cy + Math.sin(angle) * this.radius,
        valueX: this.cx + Math.cos(angle) * this.radius * ratio,
        valueY: this.cy + Math.sin(angle) * this.radius * ratio,
        labelX: this.cx + Math.cos(angle) * (this.radius + 22),
        labelY: this.cy + Math.sin(angle) * (this.radius + 20),
      };
    });
  });

  readonly dataPolygon = computed(() =>
    this.axes()
      .map((a) => `${a.valueX.toFixed(1)},${a.valueY.toFixed(1)}`)
      .join(' ')
  );

  pentagonPoints(scale: number): string {
    return Array.from({ length: 5 }, (_, idx) => {
      const angle = -Math.PI / 2 + (idx * 2 * Math.PI) / 5;
      const x = this.cx + Math.cos(angle) * this.radius * scale;
      const y = this.cy + Math.sin(angle) * this.radius * scale;
      return `${x.toFixed(1)},${y.toFixed(1)}`;
    }).join(' ');
  }

  readonly trendPoints = computed(() => {
    const raw = this.weeklyTrend();
    const vals = raw.length > 0 ? raw : [4.4, 4.5, 4.5, 4.6, 4.6, 4.7, 4.7];
    const days = ['D-6', 'D-5', 'D-4', 'D-3', 'D-2', 'D-1', 'Today'];
    return vals.map((v, i) => {
      const x = 36 + (i / Math.max(1, vals.length - 1)) * 224;
      const clamped = Math.max(3.8, Math.min(5.0, v));
      const y = 114 - ((clamped - 3.8) / 1.2) * 92;
      return { x: Number(x.toFixed(1)), y: Number(y.toFixed(1)), val: v, day: days[i] ?? `D${i + 1}` };
    });
  });

  readonly latestTrend = computed(() => {
    const vals = this.weeklyTrend();
    return vals.length ? vals[vals.length - 1].toFixed(2) : '4.50';
  });

  readonly trendLinePath = computed(() =>
    this.trendPoints()
      .map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`)
      .join(' ')
  );

  readonly trendAreaPath = computed(() => {
    const pts = this.trendPoints();
    if (pts.length === 0) return '';
    const line = pts.map((p, idx) => `${idx === 0 ? 'M' : 'L'} ${p.x} ${p.y}`).join(' ');
    return `${line} L ${pts[pts.length - 1].x} 114 L ${pts[0].x} 114 Z`;
  });
}

@Component({
  selector: 'app-cuisine-analytics-chart',
  standalone: true,
  template: `
    <div class="grid grid-cols-1 lg:grid-cols-12 gap-6">
      <!-- Cuisine Volume & Sentiment Distribution -->
      <div class="lg:col-span-7 p-6 rounded-2xl bg-white border border-stone-200/80">
        <div class="flex flex-wrap items-center justify-between gap-3 mb-5">
          <div>
            <p class="text-xs font-medium text-stone-500">Cloud Dataset Telemetry</p>
            <h3 class="font-display text-xl font-semibold text-stone-900">
              Reviews &amp; Sentiment by Cuisine
            </h3>
          </div>
          <span class="font-mono text-xs text-stone-600 tabular-nums">
            {{ totalReviewsCount().toLocaleString() }} total reviews analyzed
          </span>
        </div>

        <div class="space-y-3.5">
          @for (row of cuisineStats(); track row.cuisine) {
            <div class="group">
              <div class="flex items-center justify-between text-xs mb-1.5">
                <span class="font-medium text-stone-800">{{ row.cuisine }}</span>
                <span class="font-mono text-stone-600 tabular-nums">
                  {{ row.reviews.toLocaleString() }} reviews · {{ row.avgRating.toFixed(2) }}★ · {{ row.sentiment }}% positive
                </span>
              </div>
              <div class="h-2.5 w-full rounded-full bg-stone-100 overflow-hidden">
                <div
                  class="h-full rounded-full bg-[#C83228] transition-all duration-300"
                  [style.width.%]="row.barPct"
                ></div>
              </div>
            </div>
          }
        </div>
      </div>

      <!-- Adaptive ML Model Feature Weights -->
      <div class="lg:col-span-5 p-6 rounded-2xl bg-white border border-stone-200/80 flex flex-col justify-between">
        <div>
          <p class="text-xs font-medium text-stone-500">Continuous Preference Training</p>
          <h3 class="font-display text-xl font-semibold text-stone-900">
            Personal Recommendation Weights
          </h3>
          <p class="mt-1.5 text-xs text-stone-600 leading-relaxed">
            Every rating and helpful vote updates these model weights in Cloud Firestore to refine your nearby rankings.
          </p>
        </div>

        <div class="my-6 space-y-3.5">
          @for (w of weightRows(); track w.label) {
            <div>
              <div class="flex items-center justify-between text-xs mb-1">
                <span class="font-medium text-stone-800">{{ w.label }}</span>
                <span class="font-mono font-semibold text-stone-900 tabular-nums">{{ w.pct }}%</span>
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
          <span>Your feedback updates</span>
          <span class="font-mono font-semibold text-stone-900 tabular-nums">{{ feedbackCount() }} submissions</span>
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
    const map = new Map<string, { reviews: number; ratingSum: number; sentimentSum: number; count: number }>();
    for (const r of this.restaurants()) {
      const prev = map.get(r.cuisine) ?? { reviews: 0, ratingSum: 0, sentimentSum: 0, count: 0 };
      map.set(r.cuisine, {
        reviews: prev.reviews + r.reviewCount,
        ratingSum: prev.ratingSum + r.rating,
        sentimentSum: prev.sentimentSum + r.sentimentScore,
        count: prev.count + 1,
      });
    }
    const rows = Array.from(map.entries()).map(([cuisine, s]) => ({
      cuisine,
      reviews: s.reviews,
      avgRating: s.ratingSum / Math.max(1, s.count),
      sentiment: Math.round(s.sentimentSum / Math.max(1, s.count)),
    }));
    const maxReviews = Math.max(1, ...rows.map((r) => r.reviews));
    return rows
      .sort((a, b) => b.reviews - a.reviews)
      .map((r) => ({
        ...r,
        barPct: Math.max(14, Math.round((r.reviews / maxReviews) * 100)),
      }));
  });

  readonly weightRows = computed(() => {
    const w = this.weights();
    const rows = [
      { label: 'Cuisine Affinity', value: w.cuisineWeight, colorClass: 'bg-[#C83228]' },
      { label: 'Dietary Match', value: w.dietaryWeight, colorClass: 'bg-emerald-600' },
      { label: 'Distance Proximity', value: w.distanceWeight, colorClass: 'bg-amber-600' },
      { label: 'Review Quality', value: w.ratingWeight, colorClass: 'bg-stone-800' },
      { label: 'Price Value Fit', value: w.valueWeight, colorClass: 'bg-stone-500' },
    ];
    return rows.map((r) => ({
      ...r,
      pct: Math.round(r.value * 100),
      barScale: Math.min(100, Math.round(r.value * 210)),
    }));
  });
}
