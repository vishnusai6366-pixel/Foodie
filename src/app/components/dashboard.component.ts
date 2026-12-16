import {
  Component,
  DestroyRef,
  PLATFORM_ID,
  computed,
  inject,
  signal,
} from '@angular/core';
import { isPlatformBrowser } from '@angular/common';
import { FormsModule } from '@angular/forms';
import {
  ALL_CUISINES,
  ALL_DIETARY_TAGS,
  CITY_HUBS,
  IMAGE_ASSET_MAP,
} from '../data/migrated-catalog';
import type {
  AiRecommendationResponse,
  AiRestaurantAnalysis,
  DailyDish,
  PriceTier,
  ScoredRestaurant,
  SpiceLevel,
} from '../models/restaurant.models';
import { FoodieStoreService } from '../services/foodie-store.service';
import {
  CuisineAnalyticsChartComponent,
  RestaurantRadarChartComponent,
} from './data-charts.component';
import { RestaurantMapComponent } from './restaurant-map.component';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    FormsModule,
    CuisineAnalyticsChartComponent,
    RestaurantRadarChartComponent,
    RestaurantMapComponent,
  ],
  template: `
    <div class="min-h-screen bg-[#FAF9F6] text-stone-900">
      <!-- 3-Zone Sticky Navigation Bar -->
      <header class="sticky top-0 z-40 bg-[#FAF9F6]/95 backdrop-blur border-b border-stone-200/80">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div class="flex items-center gap-3 min-w-0">
            <a
              href="#discover-section"
              (click)="scrollToSection('discover-section', $event)"
              class="font-display text-2xl font-semibold tracking-tight text-stone-900 no-underline whitespace-nowrap"
            >
              foodie
            </a>
            <span class="hidden sm:inline text-stone-300" aria-hidden="true">|</span>
            <span class="hidden sm:inline text-xs text-stone-500 truncate">
              {{ store.locationLabel() }}
            </span>
          </div>

          <nav class="hidden md:flex items-center gap-6" aria-label="Primary sections">
            <a
              href="#discover-section"
              (click)="scrollToSection('discover-section', $event)"
              class="text-sm font-medium text-stone-700 hover:text-[#C83228] transition-colors whitespace-nowrap"
            >
              Discover
            </a>
            <a
              href="#map-section"
              (click)="scrollToSection('map-section', $event)"
              class="text-sm font-medium text-stone-700 hover:text-[#C83228] transition-colors whitespace-nowrap"
            >
              Map
            </a>
            <a
              href="#concierge-section"
              (click)="scrollToSection('concierge-section', $event)"
              class="text-sm font-medium text-stone-700 hover:text-[#C83228] transition-colors whitespace-nowrap"
            >
              Concierge
            </a>
            <a
              href="#analytics-section"
              (click)="scrollToSection('analytics-section', $event)"
              class="text-sm font-medium text-stone-700 hover:text-[#C83228] transition-colors whitespace-nowrap"
            >
              Analytics
            </a>
            <a
              href="#preferences-section"
              (click)="scrollToSection('preferences-section', $event)"
              class="text-sm font-medium text-stone-700 hover:text-[#C83228] transition-colors whitespace-nowrap"
            >
              Preferences
            </a>
          </nav>

          <div class="flex items-center gap-3 shrink-0">
            <span class="hidden lg:inline text-xs font-medium text-stone-600 max-w-[160px] truncate">
              {{ store.userProfile()?.displayName || store.currentUser()?.email }}
            </span>
            <button
              type="button"
              (click)="store.logout()"
              class="px-3.5 py-1.5 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 transition-colors whitespace-nowrap"
            >
              Sign Out
            </button>
          </div>
        </div>

        <!-- Compact Mobile Nav -->
        <div class="md:hidden border-t border-stone-200/70 px-4 py-2 flex items-center justify-between gap-3 overflow-x-auto">
          <a href="#discover-section" (click)="scrollToSection('discover-section', $event)" class="text-xs font-medium text-stone-700 whitespace-nowrap">Discover</a>
          <a href="#map-section" (click)="scrollToSection('map-section', $event)" class="text-xs font-medium text-stone-700 whitespace-nowrap">Map</a>
          <a href="#concierge-section" (click)="scrollToSection('concierge-section', $event)" class="text-xs font-medium text-stone-700 whitespace-nowrap">Concierge</a>
          <a href="#analytics-section" (click)="scrollToSection('analytics-section', $event)" class="text-xs font-medium text-stone-700 whitespace-nowrap">Analytics</a>
          <a href="#preferences-section" (click)="scrollToSection('preferences-section', $event)" class="text-xs font-medium text-stone-700 whitespace-nowrap">Preferences</a>
        </div>
      </header>

      <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-12">
        @if (store.syncError()) {
          <div class="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm flex flex-wrap items-center justify-between gap-4">
            <span>{{ store.syncError() }}</span>
            <button
              type="button"
              (click)="handleResyncDatabase()"
              [disabled]="resyncBusy()"
              class="px-4 py-1.5 rounded-lg bg-red-900 text-white text-xs font-semibold hover:bg-red-800 disabled:opacity-50 shrink-0"
            >
              {{ resyncBusy() ? 'Syncing...' : 'Retry Cloud Sync' }}
            </button>
          </div>
        }

        <!-- Hero Discovery & Editorial Showcase -->
        <section id="discover-section" class="space-y-6 animate-fade-up">
          <div class="rounded-2xl bg-gradient-to-br from-white via-[#FAF9F6] to-[#F4ECE3] border border-stone-200/90 p-6 sm:p-8 shadow-sm">
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-6 items-center">
              <div class="lg:col-span-8 space-y-4">
                <div class="flex flex-wrap items-center gap-3 text-xs font-medium text-[#C83228]">
                  <span>Personalized Nearby Restaurants</span>
                  <span class="text-stone-300" aria-hidden="true">·</span>
                  <span class="text-stone-600 font-mono tabular-nums">{{ store.restaurants().length }} Restaurants</span>
                  <span class="text-stone-300" aria-hidden="true">·</span>
                  <span class="text-stone-600 font-mono tabular-nums">{{ store.totalMigratedReviews().toLocaleString() }} Reviews</span>
                </div>

                <h1 class="font-display text-3xl sm:text-4xl lg:text-[42px] font-semibold tracking-tight text-stone-900 leading-[1.12]">
                  Best Restaurants near you, ranked one by one
                </h1>

                <p class="text-sm sm:text-base text-stone-600 max-w-2xl leading-relaxed">
                  Ordered live by GPS proximity, dietary fit, daily menu pricing, and your continuously retrained recommendation model.
                </p>

                <!-- Location Switcher -->
                <div class="pt-1 flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    (click)="handleDetectGps()"
                    [disabled]="gpsBusy()"
                    class="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all active:scale-[0.98] whitespace-nowrap disabled:opacity-50"
                  >
                    <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                      <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10z"/>
                      <circle cx="12" cy="11" r="2.2"/>
                    </svg>
                    <span>{{ gpsBusy() ? 'Locating...' : 'Use Live GPS' }}</span>
                  </button>
                  @for (hub of cityHubs; track hub.id) {
                    <button
                      type="button"
                      (click)="store.selectCityHub(hub.id); visibleCount.set(12)"
                      class="px-3.5 py-2 rounded-xl border text-xs font-medium transition-all whitespace-nowrap"
                      [class]="!store.usingLiveGps() && store.activeHubId() === hub.id
                        ? 'border-[#C83228] bg-[#C83228] text-white font-semibold shadow-xs'
                        : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50'"
                    >
                      {{ hub.name }}
                    </button>
                  }
                </div>
              </div>

              <!-- Editorial Culinary Collage Preview -->
              <div class="hidden lg:grid lg:col-span-4 grid-cols-2 gap-2.5">
                <div class="col-span-2 h-28 rounded-xl overflow-hidden border border-stone-200/80 bg-stone-100">
                  <img
                    [src]="imageFor('hero_table')"
                    alt="Wood-fired artisan spread"
                    referrerpolicy="no-referrer"
                    class="w-full h-full object-cover"
                  />
                </div>
                <div class="h-24 rounded-xl overflow-hidden border border-stone-200/80 bg-stone-100">
                  <img
                    [src]="imageFor('indian_artisan')"
                    alt="Spiced Indian dishes"
                    referrerpolicy="no-referrer"
                    class="w-full h-full object-cover"
                  />
                </div>
                <div class="h-24 rounded-xl overflow-hidden border border-stone-200/80 bg-stone-100">
                  <img
                    [src]="imageFor('mediterranean_bowl')"
                    alt="Fresh Mediterranean harvest bowl"
                    referrerpolicy="no-referrer"
                    class="w-full h-full object-cover"
                  />
                </div>
              </div>
            </div>

            @if (gpsMessage()) {
              <p class="mt-3 text-xs text-stone-600">{{ gpsMessage() }}</p>
            }
          </div>

          <!-- Search, Sort, Cuisine & Dietary Filters -->
          <div class="p-4 sm:p-5 rounded-2xl bg-white border border-stone-200/80 space-y-4">
            <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div class="md:col-span-7">
                <label for="restaurantSearch" class="sr-only">Search Restaurants, dishes, or neighborhoods</label>
                <input
                  id="restaurantSearch"
                  type="search"
                  [ngModel]="store.searchQuery()"
                  (ngModelChange)="store.searchQuery.set($event); visibleCount.set(12)"
                  placeholder="Search Restaurants, daily dishes, neighborhoods..."
                  class="w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-[#FAF9F6] text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C83228]/20 focus:border-[#C83228]"
                />
              </div>
              <div class="md:col-span-5 flex items-center gap-2">
                <label for="sortModeSelect" class="text-xs font-medium text-stone-500 whitespace-nowrap">Rank by</label>
                <select
                  id="sortModeSelect"
                  [ngModel]="store.sortMode()"
                  (ngModelChange)="store.sortMode.set($event)"
                  class="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF9F6] text-sm font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C83228]/20 focus:border-[#C83228]"
                >
                  <option value="recommended_nearby">Best Recommended Nearby</option>
                  <option value="nearest_only">Closest Distance First</option>
                  <option value="top_rated">Highest Rated</option>
                </select>
              </div>
            </div>

            <!-- Cuisine Filter Buttons -->
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-xs font-medium text-stone-500 mr-1">Cuisine:</span>
              <button
                type="button"
                (click)="store.selectedCuisine.set('All'); visibleCount.set(12)"
                class="px-2.5 py-1 rounded-lg text-xs font-medium transition-colors"
                [class]="store.selectedCuisine() === 'All' ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'"
              >
                All
              </button>
              @for (cuisine of cuisines; track cuisine) {
                <button
                  type="button"
                  (click)="store.selectedCuisine.set(cuisine); visibleCount.set(12)"
                  class="px-2.5 py-1 rounded-lg text-xs font-medium transition-colors"
                  [class]="store.selectedCuisine() === cuisine ? 'bg-stone-900 text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'"
                >
                  {{ cuisine }}
                </button>
              }
            </div>

            <!-- Dietary Filter Buttons -->
            <div class="flex flex-wrap items-center gap-1.5">
              <span class="text-xs font-medium text-stone-500 mr-1">Dietary:</span>
              <button
                type="button"
                (click)="store.selectedDietary.set('All'); visibleCount.set(12)"
                class="px-2.5 py-1 rounded-lg text-xs font-medium transition-colors"
                [class]="store.selectedDietary() === 'All' ? 'bg-[#C83228] text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'"
              >
                Any
              </button>
              @for (tag of dietaryTags; track tag) {
                <button
                  type="button"
                  (click)="store.selectedDietary.set(tag); visibleCount.set(12)"
                  class="px-2.5 py-1 rounded-lg text-xs font-medium transition-colors"
                  [class]="store.selectedDietary() === tag ? 'bg-[#C83228] text-white' : 'bg-stone-100 text-stone-700 hover:bg-stone-200'"
                >
                  {{ tag }}
                </button>
              }
            </div>
          </div>

          <!-- #1 Best Nearby Restaurant Spotlight -->
          @if (!store.dataReady() && store.restaurants().length === 0) {
            <div class="p-8 rounded-2xl bg-white border border-stone-200/80 text-center space-y-2">
              <p class="font-display text-xl font-semibold text-stone-900">Loading nearby real restaurants and maps...</p>
              <p class="text-sm text-stone-600">Discovering real dining venues starting from 10 meters outward.</p>
            </div>
          } @else if (topMatch(); as best) {
            <article class="group rounded-2xl bg-white border border-stone-200/90 overflow-hidden shadow-sm hover:shadow-md transition-shadow animate-panel-in">
              <div class="grid grid-cols-1 lg:grid-cols-12">
                <div class="lg:col-span-5 relative min-h-[260px] bg-stone-100 overflow-hidden">
                  <img
                    [src]="imageFor(best.restaurant.imageKey)"
                    [alt]="best.restaurant.name"
                    referrerpolicy="no-referrer"
                    class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                  />
                  <div class="absolute inset-0 bg-gradient-to-t from-stone-950/60 via-transparent to-transparent"></div>
                  <div class="absolute top-4 left-4 px-3 py-1.5 rounded-lg bg-white/95 text-stone-900 text-xs font-semibold shadow-sm font-mono tabular-nums">
                    #1 Best Nearby Restaurant · {{ best.matchScore }}% match
                  </div>
                  <div class="absolute bottom-4 left-4 right-4 text-white">
                    <p class="text-xs font-mono opacity-90 tabular-nums">
                      {{ best.distanceKm.toFixed(1) }} km away · {{ best.etaMinutes }} min ETA · {{ best.restaurant.priceTier }}
                    </p>
                  </div>
                </div>

                <div class="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
                  <div class="space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="text-xs font-semibold text-[#C83228]">
                        {{ best.restaurant.cuisine }} · {{ best.restaurant.neighborhood }}
                      </p>
                      <span class="font-mono text-xs font-semibold text-stone-900 tabular-nums">
                        {{ best.restaurant.rating.toFixed(2) }}★ · {{ best.restaurant.reviewCount }} reviews · {{ best.restaurant.sentimentScore }}% positive
                      </span>
                    </div>

                    <h2 class="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
                      {{ best.restaurant.name }}
                    </h2>

                    <p class="text-sm text-stone-600">
                      {{ best.restaurant.address }}
                    </p>

                    <!-- Mini Quality Score Strip -->
                    <div class="grid grid-cols-5 gap-2 py-2 border-y border-stone-200/70 text-center">
                      <div>
                        <p class="text-[10px] text-stone-500">Flavor</p>
                        <p class="font-mono text-xs font-semibold text-stone-900 tabular-nums">{{ best.restaurant.dimensionScores.flavor }}</p>
                      </div>
                      <div>
                        <p class="text-[10px] text-stone-500">Fresh</p>
                        <p class="font-mono text-xs font-semibold text-stone-900 tabular-nums">{{ best.restaurant.dimensionScores.freshness }}</p>
                      </div>
                      <div>
                        <p class="text-[10px] text-stone-500">Value</p>
                        <p class="font-mono text-xs font-semibold text-stone-900 tabular-nums">{{ best.restaurant.dimensionScores.value }}</p>
                      </div>
                      <div>
                        <p class="text-[10px] text-stone-500">Speed</p>
                        <p class="font-mono text-xs font-semibold text-stone-900 tabular-nums">{{ best.restaurant.dimensionScores.speed }}</p>
                      </div>
                      <div>
                        <p class="text-[10px] text-stone-500">Dietary</p>
                        <p class="font-mono text-xs font-semibold text-[#C83228] tabular-nums">{{ best.restaurant.dimensionScores.dietaryClarity }}</p>
                      </div>
                    </div>

                    <p class="text-xs text-stone-600">
                      Why #1 for you: {{ best.matchReasons.join(' · ') }}
                    </p>

                    <!-- Top Recommended Daily Dish -->
                    <div class="p-4 rounded-xl bg-[#FAF9F6] border border-stone-200/80 space-y-1">
                      <div class="flex items-center justify-between gap-3">
                        <span class="text-xs font-medium text-stone-500">Top Recommended Today</span>
                        <span class="font-mono text-sm font-semibold text-stone-900 tabular-nums">
                          {{ store.currency().currencySymbol }}{{ best.topDish.dish.price }}
                        </span>
                      </div>
                      <p class="text-sm font-semibold text-stone-900">{{ best.topDish.dish.name }}</p>
                      <p class="text-xs text-stone-600 leading-relaxed">
                        {{ best.topDish.dish.description }}
                      </p>
                      <p class="text-xs text-stone-500 font-mono tabular-nums pt-1">
                        {{ best.topDish.dish.calories }} kcal · {{ best.topDish.dish.proteinGrams }}g protein · {{ best.topDish.dish.dietaryTags.join(', ') }}
                      </p>
                    </div>
                  </div>

                  <div class="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      (click)="openRestaurantDetail(best)"
                      class="px-5 py-2.5 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-sm font-semibold shadow-xs transition-all active:scale-[0.98]"
                    >
                      Open Daily Menu &amp; Analytics
                    </button>
                    <a
                      [href]="directionsUrl(best)"
                      target="_blank"
                      rel="noopener noreferrer"
                      class="px-4 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-900 text-sm font-semibold no-underline inline-flex items-center gap-1.5 transition-colors"
                    >
                      <span>Navigate in Google Maps</span>
                      <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                        <path d="M7 17L17 7M7 7h10v10"/>
                      </svg>
                    </a>
                  </div>
                </div>
              </div>
            </article>
          } @else if (store.restaurants().length === 0) {
            <div class="p-8 rounded-2xl bg-white border border-stone-200/80 text-center space-y-3">
              <p class="font-display text-xl font-semibold text-stone-900">No Restaurants loaded from Cloud Firestore yet</p>
              <p class="text-sm text-stone-600 max-w-lg mx-auto">
                Click below to migrate all 112 Restaurants, daily menus, and 12,700+ training reviews into your Cloud Firestore database.
              </p>
              <button
                type="button"
                (click)="handleResyncDatabase()"
                [disabled]="resyncBusy()"
                class="px-5 py-2.5 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-xs font-semibold disabled:opacity-50"
              >
                {{ resyncBusy() ? 'Migrating 112 Restaurants...' : 'Migrate & Sync Cloud Database Now' }}
              </button>
            </div>
          } @else {
            <div class="p-8 rounded-2xl bg-white border border-stone-200/80 text-center space-y-3">
              <p class="font-display text-xl font-semibold text-stone-900">No matching Restaurants found</p>
              <p class="text-sm text-stone-600">Try clearing a dietary filter or switching search terms.</p>
              <button
                type="button"
                (click)="resetFilters()"
                class="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold"
              >
                Reset Filters
              </button>
            </div>
          }

          <!-- Sequential Ranked Nearby Restaurants List (#1, #2, #3...) -->
          @if (rankedList().length > 0) {
            <div class="space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="font-display text-xl sm:text-2xl font-semibold text-stone-900">
                  Nearby Restaurant Rankings (1 by 1)
                </h2>
                <span class="font-mono text-xs text-stone-500 tabular-nums">
                  Showing {{ visibleRestaurants().length }} of {{ rankedList().length }} matched Restaurants
                </span>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                @for (item of visibleRestaurants(); track item.restaurant.id) {
                  <article class="group rounded-2xl bg-white border border-stone-200/80 overflow-hidden flex flex-col justify-between hover:border-stone-300 hover:shadow-md transition-all">
                    <div>
                      <div class="relative h-44 bg-stone-100 overflow-hidden">
                        <img
                          [src]="imageFor(item.restaurant.imageKey)"
                          [alt]="item.restaurant.name"
                          referrerpolicy="no-referrer"
                          loading="lazy"
                          class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                        />
                        <div class="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-white/95 text-stone-900 text-xs font-mono font-semibold shadow-sm tabular-nums">
                          #{{ item.rank }} · {{ item.distanceKm.toFixed(1) }} km
                        </div>
                        <div class="absolute top-3 right-3 px-2.5 py-1 rounded-md bg-stone-900/85 text-white text-xs font-mono font-semibold tabular-nums">
                          {{ item.matchScore }}% fit
                        </div>
                      </div>

                      <!-- Subtle Match Score Bar -->
                      <div class="h-1 w-full bg-stone-100">
                        <div class="h-full bg-[#C83228]" [style.width.%]="item.matchScore"></div>
                      </div>

                      <div class="p-5 space-y-3">
                        <div class="flex items-start justify-between gap-2">
                          <div class="min-w-0">
                            <p class="text-xs font-medium text-[#C83228]">
                              {{ item.restaurant.cuisine }} · {{ item.restaurant.neighborhood }}
                            </p>
                            <h3 class="font-display text-lg font-semibold text-stone-900 leading-snug truncate">
                              {{ item.restaurant.name }}
                            </h3>
                          </div>
                          <span class="font-mono text-xs font-semibold text-stone-900 shrink-0 tabular-nums">
                            {{ item.restaurant.rating.toFixed(1) }}★
                          </span>
                        </div>

                        <p class="text-xs text-stone-500 truncate">
                          {{ item.restaurant.address }}
                        </p>

                        <p class="text-xs text-stone-600 font-mono tabular-nums">
                          {{ item.etaMinutes }} min · Avg {{ store.currency().currencySymbol }}{{ item.restaurant.avgPrice }} ({{ item.restaurant.priceTier }}) · {{ item.restaurant.reviewCount }} reviews
                        </p>

                        <p class="text-xs text-stone-600 line-clamp-1">
                          Dietary: {{ item.restaurant.dietaryOptions.slice(0, 4).join(' · ') }}
                        </p>

                        <!-- Daily Menu Snapshot -->
                        <div class="p-3 rounded-xl bg-[#FAF9F6] border border-stone-200/70 space-y-1.5">
                          <p class="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                            Today's Top Menu Options
                          </p>
                          @for (sd of item.rankedDishes.slice(0, 2); track sd.dish.id) {
                            <div class="flex items-center justify-between gap-2 text-xs">
                              <span class="text-stone-800 truncate" [class.line-through]="!sd.dish.availableToday">
                                {{ sd.dish.name }}
                              </span>
                              <span class="font-mono font-semibold text-stone-900 shrink-0 tabular-nums">
                                {{ store.currency().currencySymbol }}{{ sd.dish.price }}
                              </span>
                            </div>
                          }
                        </div>
                      </div>
                    </div>

                    <div class="px-5 pb-5 pt-1 flex items-center gap-2.5">
                      <button
                        type="button"
                        (click)="openRestaurantDetail(item)"
                        class="flex-1 py-2.5 px-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition-colors"
                      >
                        Menu &amp; Analytics
                      </button>
                      <a
                        [href]="directionsUrl(item)"
                        target="_blank"
                        rel="noopener noreferrer"
                        class="py-2.5 px-3.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 text-xs font-semibold no-underline transition-colors whitespace-nowrap"
                      >
                        Maps
                      </a>
                    </div>
                  </article>
                }
              </div>

              @if (visibleRestaurants().length < rankedList().length) {
                <div class="flex justify-center pt-2">
                  <button
                    type="button"
                    (click)="loadMore()"
                    class="px-6 py-2.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-sm font-semibold text-stone-800 transition-colors"
                  >
                    Load More Restaurants ({{ rankedList().length - visibleRestaurants().length }} remaining)
                  </button>
                </div>
              }
            </div>
          }
        </section>

        <!-- Google Maps Proximity View -->
        <section id="map-section" class="space-y-4">
          <app-restaurant-map
            [restaurants]="rankedList()"
            [userLat]="store.userLat()"
            [userLng]="store.userLng()"
            [locationLabel]="store.locationLabel()"
            [mapsApiKey]="store.mapsApiKey()"
            [mapsConfigured]="store.mapsConfigured()"
            (selectRestaurant)="openRestaurantDetail($event)"
          />
        </section>

        <!-- Gemini AI Culinary Concierge -->
        <section id="concierge-section" class="p-6 sm:p-8 rounded-2xl bg-gradient-to-br from-white via-[#FAF9F6] to-[#F6EEE6] border border-stone-200/90 shadow-sm space-y-6">
          <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p class="text-xs font-semibold text-[#C83228] mb-1">Gemini Culinary Intelligence</p>
              <h2 class="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
                Ask the AI Dish Concierge
              </h2>
              <p class="mt-1 text-sm text-stone-600 max-w-2xl">
                Describe what you are craving and our LLM inspects live daily menus, prices, dietary tags, and distances near {{ store.locationLabel() }}.
              </p>
            </div>
          </div>

          <form (ngSubmit)="askAiConcierge()" class="flex flex-col sm:flex-row gap-3">
            <input
              type="text"
              name="cravingQuery"
              [(ngModel)]="cravingQuery"
              placeholder="e.g. High-protein gluten-free lunch closest to me under $18"
              class="flex-1 px-4 py-3 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C83228]/20 focus:border-[#C83228]"
            />
            <button
              type="submit"
              [disabled]="aiBusy()"
              class="px-6 py-3 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-sm font-semibold shadow-xs transition-all active:scale-[0.98] whitespace-nowrap disabled:opacity-50"
            >
              {{ aiBusy() ? 'Analyzing Menus...' : 'Recommend Dishes' }}
            </button>
          </form>

          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="text-stone-500">Quick prompts:</span>
            @for (preset of conciergePresets; track preset) {
              <button
                type="button"
                (click)="cravingQuery = preset; askAiConcierge()"
                class="px-3 py-1.5 rounded-lg bg-white border border-stone-200 hover:border-stone-300 text-stone-700 font-medium transition-colors"
              >
                {{ preset }}
              </button>
            }
          </div>

          @if (aiError()) {
            <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm">
              {{ aiError() }}
            </div>
          }

          @if (aiResult(); as rec) {
            <div class="p-5 sm:p-6 rounded-2xl bg-white border border-stone-200/80 space-y-5 animate-panel-in">
              <div>
                <h3 class="font-display text-xl font-semibold text-stone-900">{{ rec.headline }}</h3>
                <p class="mt-1 text-sm text-stone-700 leading-relaxed">{{ rec.summary }}</p>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                @for (pick of rec.picks; track pick.restaurantId + pick.dishName) {
                  <div class="p-4 rounded-xl bg-[#FAF9F6] border border-stone-200/80 border-t-2 border-t-[#C83228] flex flex-col justify-between gap-3">
                    <div>
                      <div class="flex items-center justify-between gap-2 text-xs">
                        <span class="font-semibold text-[#C83228] truncate">{{ pick.restaurantName }}</span>
                        <span class="font-mono font-semibold text-stone-900 tabular-nums">{{ store.currency().currencySymbol }}{{ pick.price }}</span>
                      </div>
                      <p class="mt-1 text-sm font-semibold text-stone-900">{{ pick.dishName }}</p>
                      <p class="mt-1 text-xs text-stone-500">{{ pick.dietaryFit }}</p>
                      <p class="mt-2 text-xs text-stone-600 leading-relaxed">{{ pick.reason }}</p>
                    </div>
                    <button
                      type="button"
                      (click)="openById(pick.restaurantId)"
                      class="text-left text-xs font-semibold text-stone-900 hover:text-[#C83228] transition-colors"
                    >
                      Inspect Restaurant &amp; Menu →
                    </button>
                  </div>
                }
              </div>

              <p class="text-xs text-stone-600 border-t border-stone-200/80 pt-3">
                <span class="font-semibold text-stone-900">Chef tip:</span> {{ rec.diningTip }}
              </p>
            </div>
          }
        </section>

        <!-- Cloud Analytics & 10,000+ Review Corpus -->
        <section id="analytics-section" class="space-y-6">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-xs font-medium text-stone-500 mb-1">Google Cloud Firestore &amp; Model Telemetry</p>
              <h2 class="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
                Restaurant Analytics &amp; Training Corpus
              </h2>
            </div>
            <button
              type="button"
              (click)="handleResyncDatabase()"
              [disabled]="resyncBusy()"
              class="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 transition-colors disabled:opacity-50"
            >
              {{ resyncBusy() ? 'Syncing Cloud...' : 'Sync Cloud Data' }}
            </button>
          </div>

          <!-- KPI Summary Strip -->
          <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="p-5 rounded-2xl bg-white border border-stone-200/80 border-t-2 border-t-stone-900 shadow-xs">
              <p class="text-xs text-stone-500">Migrated Restaurants</p>
              <p class="mt-1 font-display text-3xl font-semibold text-stone-900 tabular-nums">
                {{ store.restaurants().length }}
              </p>
              <p class="mt-1 text-xs text-stone-600">Across 4 culinary hubs</p>
            </div>
            <div class="p-5 rounded-2xl bg-white border border-stone-200/80 border-t-2 border-t-[#C83228] shadow-xs">
              <p class="text-xs text-stone-500">Training &amp; Live Reviews</p>
              <p class="mt-1 font-display text-3xl font-semibold text-[#C83228] tabular-nums">
                {{ store.totalMigratedReviews().toLocaleString() }}
              </p>
              <p class="mt-1 text-xs text-stone-600">10 archived SQL batches + live</p>
            </div>
            <div class="p-5 rounded-2xl bg-white border border-stone-200/80 border-t-2 border-t-emerald-700 shadow-xs">
              <p class="text-xs text-stone-500">Your Feedback Retrains</p>
              <p class="mt-1 font-display text-3xl font-semibold text-stone-900 tabular-nums">
                {{ store.userProfile()?.feedbackCount ?? 0 }}
              </p>
              <p class="mt-1 text-xs text-stone-600">Real-time weight updates</p>
            </div>
            <div class="p-5 rounded-2xl bg-white border border-stone-200/80 border-t-2 border-t-amber-600 shadow-xs">
              <p class="text-xs text-stone-500">Active Discovery Anchor</p>
              <p class="mt-1 font-display text-xl font-semibold text-stone-900 truncate">
                {{ store.locationLabel() }}
              </p>
              <p class="mt-1 text-xs text-stone-600 font-mono tabular-nums">
                {{ store.userLat().toFixed(3) }}, {{ store.userLng().toFixed(3) }}
              </p>
            </div>
          </div>

          <app-cuisine-analytics-chart
            [restaurants]="store.restaurants()"
            [weights]="store.userProfile()?.modelWeights ?? defaultWeights"
            [feedbackCount]="store.userProfile()?.feedbackCount ?? 0"
          />

          <!-- Recent Live Feedback & Migrated SQL Batches -->
          <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div class="p-6 rounded-2xl bg-white border border-stone-200/80 space-y-4">
              <div class="flex items-center justify-between">
                <h3 class="font-display text-lg font-semibold text-stone-900">
                  Migrated SQL Review Batches
                </h3>
                <span class="font-mono text-xs text-stone-500 tabular-nums">
                  {{ store.reviewBatches().length }} batches
                </span>
              </div>
              <div class="divide-y divide-stone-200/70 max-h-72 overflow-y-auto pr-1">
                @for (batch of store.reviewBatches(); track batch.id) {
                  <div class="py-3 flex items-center justify-between gap-4 text-xs">
                    <div>
                      <p class="font-semibold text-stone-900">
                        Batch #{{ batch.batchIndex }} · {{ batch.reviewCount.toLocaleString() }} reviews
                      </p>
                      <p class="text-stone-500 mt-0.5 line-clamp-1">
                        {{ batch.sampleReviews[0]?.restaurantName }} — "{{ batch.sampleReviews[0]?.comment }}"
                      </p>
                    </div>
                    <span class="font-mono font-semibold text-stone-900 shrink-0 tabular-nums">
                      {{ batch.avgRating.toFixed(2) }}★
                    </span>
                  </div>
                }
              </div>
            </div>

            <div class="p-6 rounded-2xl bg-white border border-stone-200/80 space-y-4">
              <div class="flex items-center justify-between">
                <h3 class="font-display text-lg font-semibold text-stone-900">
                  Live Community Feedback Stream
                </h3>
                <span class="font-mono text-xs text-stone-500 tabular-nums">
                  {{ store.liveReviews().length }} recent
                </span>
              </div>
              @if (store.liveReviews().length === 0) {
                <p class="text-sm text-stone-600 py-4">
                  Open any Restaurant and submit a dish rating to add live training feedback and see your recommendation weights adapt immediately.
                </p>
              } @else {
                <div class="divide-y divide-stone-200/70 max-h-72 overflow-y-auto pr-1">
                  @for (rev of store.liveReviews(); track rev.id) {
                    <div class="py-3 space-y-1 text-xs">
                      <div class="flex items-center justify-between gap-2">
                        <span class="font-semibold text-stone-900">{{ rev.restaurantName }}</span>
                        <span class="font-mono font-semibold text-[#C83228] tabular-nums">
                          {{ rev.rating }}★ · {{ rev.helpfulVote === 'up' ? 'Helpful' : 'Needs tweak' }}
                        </span>
                      </div>
                      <p class="text-stone-700 font-medium">{{ rev.dishName }}</p>
                      <p class="text-stone-600">{{ rev.comment }}</p>
                      <p class="text-stone-400">by {{ rev.authorName }} · {{ rev.dietaryMatch }}</p>
                    </div>
                  }
                </div>
              }
            </div>
          </div>
        </section>

        <!-- Personal Taste & Model Training Preferences -->
        <section id="preferences-section" class="p-6 sm:p-8 rounded-2xl bg-white border border-stone-200/80 space-y-6">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p class="text-xs font-medium text-stone-500 mb-1">Personalization Profile</p>
              <h2 class="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
                Train Your Dining Preferences
              </h2>
            </div>
            @if (prefsSavedMessage()) {
              <span class="text-xs font-semibold text-emerald-700">{{ prefsSavedMessage() }}</span>
            }
          </div>

          <div class="grid grid-cols-1 lg:grid-cols-2 gap-6">
            <div class="space-y-2.5">
              <p class="text-xs font-semibold text-stone-700">Preferred Cuisines</p>
              <div class="flex flex-wrap gap-2">
                @for (cuisine of cuisines; track cuisine) {
                  <button
                    type="button"
                    (click)="togglePrefCuisine(cuisine)"
                    class="px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors"
                    [class]="prefCuisines().includes(cuisine)
                      ? 'border-[#C83228] bg-[#C83228] text-white'
                      : 'border-stone-200 bg-[#FAF9F6] text-stone-700 hover:border-stone-300'"
                  >
                    {{ cuisine }}
                  </button>
                }
              </div>
            </div>

            <div class="space-y-2.5">
              <p class="text-xs font-semibold text-stone-700">Dietary Requirements</p>
              <div class="flex flex-wrap gap-2">
                @for (tag of dietaryTags; track tag) {
                  <button
                    type="button"
                    (click)="togglePrefDietary(tag)"
                    class="px-3 py-1.5 rounded-xl border text-xs font-medium transition-colors"
                    [class]="prefDietary().includes(tag)
                      ? 'border-stone-900 bg-stone-900 text-white'
                      : 'border-stone-200 bg-[#FAF9F6] text-stone-700 hover:border-stone-300'"
                  >
                    {{ tag }}
                  </button>
                }
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label for="budgetTierSelect" class="block text-xs font-semibold text-stone-700 mb-2">Target Meal Budget</label>
              <select
                id="budgetTierSelect"
                [ngModel]="prefBudget()"
                (ngModelChange)="prefBudget.set($event)"
                class="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-[#FAF9F6] text-sm text-stone-900"
              >
                <option value="$">$ — Everyday Value (under $14)</option>
                <option value="$$">$$ — Casual Dining ($14–$19)</option>
                <option value="$$$">$$$ — Elevated Bistro ($20–$26)</option>
                <option value="$$$$">$$$$ — Chef Tasting ($27+)</option>
              </select>
            </div>
            <div>
              <label for="spiceToleranceSelect" class="block text-xs font-semibold text-stone-700 mb-2">Spice Tolerance</label>
              <select
                id="spiceToleranceSelect"
                [ngModel]="prefSpice()"
                (ngModelChange)="prefSpice.set($event)"
                class="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-[#FAF9F6] text-sm text-stone-900"
              >
                <option value="mild">Mild &amp; Aromatic</option>
                <option value="medium">Balanced Medium Heat</option>
                <option value="bold">Bold &amp; Fiery</option>
              </select>
            </div>
          </div>

          <div class="flex justify-end">
            <button
              type="button"
              (click)="savePreferences()"
              [disabled]="prefsBusy()"
              class="px-6 py-2.5 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-sm font-semibold transition-colors disabled:opacity-50"
            >
              {{ prefsBusy() ? 'Saving to Cloud...' : 'Save Preferences & Update Rankings' }}
            </button>
          </div>
        </section>
      </main>

      <!-- Restaurant Detail, Analytics, Live Daily Menu Sync & Feedback Modal -->
      @if (selectedRestaurant(); as detail) {
        <div
          class="fixed inset-0 z-50 bg-stone-950/50 backdrop-blur-sm flex items-start justify-center p-4 sm:p-6 overflow-y-auto"
          (click)="closeDetail()"
        >
          <div
            class="max-w-4xl w-full my-auto rounded-2xl bg-white border border-stone-200 shadow-xl overflow-hidden animate-panel-in"
            (click)="$event.stopPropagation()"
          >
            <!-- Modal Header -->
            <div class="p-6 border-b border-stone-200/80 flex flex-wrap items-start justify-between gap-4 bg-[#FAF9F6]">
              <div>
                <p class="text-xs font-medium text-[#C83228]">
                  #{{ detail.rank }} Nearby Match · {{ detail.restaurant.cuisine }} · {{ detail.distanceKm.toFixed(1) }} km ({{ detail.etaMinutes }} min)
                </p>
                <h2 class="font-display text-2xl sm:text-3xl font-semibold text-stone-900 mt-0.5">
                  {{ detail.restaurant.name }}
                </h2>
                <p class="text-xs sm:text-sm text-stone-600 mt-1">
                  {{ detail.restaurant.address }} · {{ detail.restaurant.rating.toFixed(2) }}★ ({{ detail.restaurant.reviewCount }} reviews)
                </p>
              </div>
              <div class="flex items-center gap-2">
                <a
                  [href]="directionsUrl(detail)"
                  target="_blank"
                  rel="noopener noreferrer"
                  class="px-4 py-2 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-xs font-semibold no-underline transition-colors"
                >
                  Navigate via Google Maps
                </a>
                <button
                  type="button"
                  (click)="closeDetail()"
                  class="px-3 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold"
                >
                  Close
                </button>
              </div>
            </div>

            <div class="p-6 space-y-8 max-h-[78vh] overflow-y-auto">
              <!-- Per-Restaurant Data Visualization -->
              <app-restaurant-radar-chart
                [scores]="detail.restaurant.dimensionScores"
                [weeklyTrend]="detail.restaurant.weeklyTrend"
              />

              <!-- Per-Restaurant Gemini LLM Analysis -->
              <div class="p-5 rounded-2xl bg-[#FAF9F6] border border-stone-200/80 space-y-3">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <p class="text-xs font-medium text-[#C83228]">LLM Intelligence</p>
                    <h3 class="font-display text-lg font-semibold text-stone-900">
                      AI Restaurant &amp; Menu Analysis
                    </h3>
                  </div>
                  <button
                    type="button"
                    (click)="runRestaurantAnalysis(detail)"
                    [disabled]="analysisBusy()"
                    class="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {{ analysisBusy() ? 'Analyzing...' : 'Generate AI Analysis' }}
                  </button>
                </div>

                @if (analysisError()) {
                  <p class="text-xs text-amber-800 bg-amber-50 border border-amber-200 rounded-lg p-3">
                    {{ analysisError() }}
                  </p>
                }

                @if (restaurantAnalysis(); as aiInfo) {
                  <div class="space-y-2.5 text-xs sm:text-sm text-stone-700 pt-2">
                    <p>{{ aiInfo.executiveSummary }}</p>
                    <p><span class="font-semibold text-stone-900">Standout dish:</span> {{ aiInfo.standoutDish }}</p>
                    <p><span class="font-semibold text-stone-900">Dietary check:</span> {{ aiInfo.dietaryAssessment }}</p>
                    <p><span class="font-semibold text-stone-900">Value verdict:</span> {{ aiInfo.valueVerdict }}</p>
                    <p class="text-xs text-stone-500">
                      Key sentiment drivers: {{ aiInfo.sentimentDrivers.join(' · ') }}
                    </p>
                  </div>
                }
              </div>

              <!-- Current Daily Menu & Live Real-Time Sync Editor -->
              <div class="space-y-4">
                <div class="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 class="font-display text-xl font-semibold text-stone-900">
                      Today's Live Daily Menu
                    </h3>
                    <p class="text-xs text-stone-500">
                      Real-time prices, nutrition, and dietary metadata synced with Cloud Firestore
                    </p>
                  </div>
                  <button
                    type="button"
                    (click)="toggleMenuEditor(detail)"
                    class="px-3.5 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800"
                  >
                    {{ menuEditorOpen() ? 'Cancel Menu Edit' : 'Update Daily Menu (Live Sync)' }}
                  </button>
                </div>

                @if (menuSyncStatus()) {
                  <p class="text-xs font-semibold text-emerald-700">{{ menuSyncStatus() }}</p>
                }

                @if (menuEditorOpen()) {
                  <div class="p-4 rounded-2xl bg-[#FAF9F6] border border-stone-200 space-y-4">
                    <div class="space-y-2.5">
                      @for (dish of editableMenu(); track dish.id; let idx = $index) {
                        <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-3 rounded-xl border border-stone-200/80">
                          <span class="sm:col-span-6 text-xs font-semibold text-stone-900">{{ dish.name }}</span>
                          <div class="sm:col-span-3 flex items-center gap-1.5">
                            <span class="text-xs text-stone-500">$</span>
                            <input
                              type="number"
                              min="1"
                              max="250"
                              [ngModel]="dish.price"
                              (ngModelChange)="updateEditableDishPrice(idx, $event)"
                              class="w-20 px-2 py-1 rounded-lg border border-stone-300 text-xs font-mono"
                            />
                          </div>
                          <label class="sm:col-span-3 flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                            <input
                              type="checkbox"
                              [ngModel]="dish.availableToday"
                              (ngModelChange)="updateEditableDishAvail(idx, $event)"
                            />
                            <span>Available today</span>
                          </label>
                        </div>
                      }
                    </div>

                    <!-- Quick Add Chef Daily Special -->
                    <div class="pt-3 border-t border-stone-200/80 grid grid-cols-1 sm:grid-cols-12 gap-2">
                      <input
                        type="text"
                        [(ngModel)]="newDishName"
                        placeholder="New daily special dish name..."
                        class="sm:col-span-6 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs"
                      />
                      <input
                        type="number"
                        min="1"
                        max="250"
                        [(ngModel)]="newDishPrice"
                        placeholder="Price ($)"
                        class="sm:col-span-3 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-mono"
                      />
                      <button
                        type="button"
                        (click)="addNewSpecialDish()"
                        class="sm:col-span-3 py-2 px-3 rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-900 text-xs font-semibold"
                      >
                        + Add Special
                      </button>
                    </div>

                    <div class="flex justify-end">
                      <button
                        type="button"
                        (click)="saveMenuSync(detail)"
                        [disabled]="menuSyncBusy()"
                        class="px-5 py-2 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-xs font-semibold disabled:opacity-50"
                      >
                        {{ menuSyncBusy() ? 'Syncing to Cloud...' : 'Publish Daily Menu to Cloud Firestore' }}
                      </button>
                    </div>
                  </div>
                } @else {
                  <div class="divide-y divide-stone-200/80 border border-stone-200/80 rounded-2xl overflow-hidden">
                    @for (sd of detail.rankedDishes; track sd.dish.id) {
                      <div class="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                        <div class="space-y-1">
                          <div class="flex items-center gap-2">
                            <span class="text-sm font-semibold text-stone-900" [class.line-through]="!sd.dish.availableToday">
                              {{ sd.dish.name }}
                            </span>
                            <span class="font-mono text-xs text-[#C83228] tabular-nums">
                              {{ sd.score }}% fit
                            </span>
                            @if (!sd.dish.availableToday) {
                              <span class="text-xs text-stone-400">(Sold out today)</span>
                            }
                          </div>
                          <p class="text-xs text-stone-600">{{ sd.dish.description }}</p>
                          <p class="text-xs text-stone-500 font-mono tabular-nums">
                            {{ sd.dish.calories }} kcal · {{ sd.dish.proteinGrams }}g protein · {{ sd.dish.spice }} spice · {{ sd.dish.dietaryTags.join(', ') }}
                          </p>
                        </div>
                        <div class="text-right shrink-0">
                          <span class="font-mono text-base font-semibold text-stone-900 tabular-nums">
                            {{ store.currency().currencySymbol }}{{ sd.dish.price }}
                          </span>
                        </div>
                      </div>
                    }
                  </div>
                }
              </div>

              <!-- Submit Dish Feedback & Retrain Model -->
              <form (ngSubmit)="submitRestaurantFeedback(detail)" class="p-5 rounded-2xl bg-[#FAF9F6] border border-stone-200/80 space-y-4">
                <div>
                  <h3 class="font-display text-lg font-semibold text-stone-900">
                    Rate a Dish &amp; Train Recommendations
                  </h3>
                  <p class="text-xs text-stone-600">
                    Your feedback is saved to Cloud Firestore and immediately retrains your personal ML recommendation weights.
                  </p>
                </div>

                @if (feedbackStatus()) {
                  <p class="text-xs font-semibold text-emerald-700">{{ feedbackStatus() }}</p>
                }
                @if (feedbackError()) {
                  <p class="text-xs font-semibold text-red-700">{{ feedbackError() }}</p>
                }

                <div class="grid grid-cols-1 sm:grid-cols-3 gap-3">
                  <div>
                    <label class="block text-xs font-semibold text-stone-700 mb-1">Dish</label>
                    <select
                      name="fbDishName"
                      [(ngModel)]="fbDishName"
                      class="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs text-stone-900"
                    >
                      @for (sd of detail.rankedDishes; track sd.dish.id) {
                        <option [value]="sd.dish.name">{{ sd.dish.name }}</option>
                      }
                    </select>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-stone-700 mb-1">Rating</label>
                    <select
                      name="fbRating"
                      [(ngModel)]="fbRating"
                      class="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs text-stone-900"
                    >
                      <option [ngValue]="5">5★ — Exceptional</option>
                      <option [ngValue]="4">4★ — Very Good</option>
                      <option [ngValue]="3">3★ — Solid</option>
                      <option [ngValue]="2">2★ — Underwhelming</option>
                      <option [ngValue]="1">1★ — Poor Match</option>
                    </select>
                  </div>
                  <div>
                    <label class="block text-xs font-semibold text-stone-700 mb-1">Recommendation Match</label>
                    <select
                      name="fbHelpful"
                      [(ngModel)]="fbHelpful"
                      class="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs text-stone-900"
                    >
                      <option value="up">Accurate Match (Boost Weight)</option>
                      <option value="down">Not My Taste (Adjust Weight)</option>
                    </select>
                  </div>
                </div>

                <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
                  <input
                    type="text"
                    name="fbDietaryMatch"
                    [(ngModel)]="fbDietaryMatch"
                    placeholder="Dietary accuracy (e.g. Gluten-Free Verified)"
                    class="sm:col-span-4 px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs"
                  />
                  <input
                    type="text"
                    name="fbComment"
                    [(ngModel)]="fbComment"
                    placeholder="Share a note on flavor, portion, or freshness..."
                    class="sm:col-span-8 px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs"
                  />
                </div>

                <div class="flex justify-end">
                  <button
                    type="submit"
                    [disabled]="feedbackBusy()"
                    class="px-5 py-2.5 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                  >
                    {{ feedbackBusy() ? 'Submitting & Retraining...' : 'Submit Feedback & Retrain Model' }}
                  </button>
                </div>
              </form>
            </div>
          </div>
        </div>
      }
    </div>
  `,
})
export class DashboardComponent {
  readonly store = inject(FoodieStoreService);
  private readonly platformId = inject(PLATFORM_ID);
  private readonly destroyRef = inject(DestroyRef);

  readonly cityHubs = CITY_HUBS;
  readonly cuisines = ALL_CUISINES;
  readonly dietaryTags = ALL_DIETARY_TAGS;
  readonly defaultWeights = {
    cuisineWeight: 0.28,
    dietaryWeight: 0.26,
    distanceWeight: 0.22,
    ratingWeight: 0.15,
    valueWeight: 0.09,
  };

  readonly visibleCount = signal(12);
  readonly gpsBusy = signal(false);
  readonly gpsMessage = signal<string | null>(null);
  readonly resyncBusy = signal(false);

  // Ranked restaurant derived signals
  readonly rankedList = computed(() => this.store.rankedRestaurants());
  readonly topMatch = computed(() => this.rankedList()[0] ?? null);
  readonly visibleRestaurants = computed(() =>
    this.rankedList().slice(0, this.visibleCount())
  );

  // Selected Restaurant detail modal state (reactively reflects live Firestore updates!)
  private readonly selectedRestaurantId = signal<string | null>(null);
  readonly selectedRestaurant = computed<ScoredRestaurant | null>(() => {
    const id = this.selectedRestaurantId();
    if (!id) return null;
    return this.rankedList().find((r) => r.restaurant.id === id) ?? null;
  });

  // Concierge state
  cravingQuery = '';
  readonly conciergePresets = [
    'High-protein gluten-free lunch closest to me',
    'Quick vegetarian dinner under $16',
    'Top-rated spicy bowl nearby',
  ];
  readonly aiBusy = signal(false);
  readonly aiError = signal<string | null>(null);
  readonly aiResult = signal<AiRecommendationResponse | null>(null);

  // Per-restaurant AI analysis state
  readonly analysisBusy = signal(false);
  readonly analysisError = signal<string | null>(null);
  readonly restaurantAnalysis = signal<AiRestaurantAnalysis | null>(null);

  // Menu sync editor state
  readonly menuEditorOpen = signal(false);
  readonly editableMenu = signal<DailyDish[]>([]);
  readonly menuSyncBusy = signal(false);
  readonly menuSyncStatus = signal<string | null>(null);
  newDishName = '';
  newDishPrice = 16;

  // Feedback form state
  fbDishName = '';
  fbRating = 5;
  fbHelpful: 'up' | 'down' = 'up';
  fbDietaryMatch = 'Dietary Match Verified';
  fbComment = '';
  readonly feedbackBusy = signal(false);
  readonly feedbackStatus = signal<string | null>(null);
  readonly feedbackError = signal<string | null>(null);

  // Preferences form signals
  readonly prefCuisines = signal<string[]>(['North Indian', 'Mediterranean', 'Japanese']);
  readonly prefDietary = signal<string[]>(['Vegetarian', 'High-Protein']);
  readonly prefBudget = signal<PriceTier>('$$');
  readonly prefSpice = signal<SpiceLevel>('medium');
  readonly prefsBusy = signal(false);
  readonly prefsSavedMessage = signal<string | null>(null);
  private prefsSyncedFromProfile = false;

  constructor() {
    if (isPlatformBrowser(this.platformId)) {
      const syncInterval = setInterval(() => {
        const p = this.store.userProfile();
        if (p && !this.prefsSyncedFromProfile) {
          this.prefCuisines.set([...p.preferredCuisines]);
          this.prefDietary.set([...p.dietaryTags]);
          this.prefBudget.set(p.budgetTier);
          this.prefSpice.set(p.spiceTolerance);
          this.prefsSyncedFromProfile = true;
          clearInterval(syncInterval);
        }
      }, 250);
      this.destroyRef.onDestroy(() => clearInterval(syncInterval));
    }
  }

  imageFor(key: string): string {
    return IMAGE_ASSET_MAP[key] ?? IMAGE_ASSET_MAP['hero_table'];
  }

  async handleResyncDatabase(): Promise<void> {
    this.resyncBusy.set(true);
    try {
      await this.store.resyncCloudDatabase();
    } finally {
      this.resyncBusy.set(false);
    }
  }

  directionsUrl(item: ScoredRestaurant): string {
    return `https://www.google.com/maps/dir/?api=1&origin=${this.store.userLat()},${this.store.userLng()}&destination=${item.restaurant.lat},${item.restaurant.lng}&travelmode=driving`;
  }

  scrollToSection(sectionId: string, event: Event): void {
    event.preventDefault();
    if (!isPlatformBrowser(this.platformId)) return;
    document.getElementById(sectionId)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  loadMore(): void {
    this.visibleCount.update((c) => c + 12);
  }

  resetFilters(): void {
    this.store.searchQuery.set('');
    this.store.selectedCuisine.set('All');
    this.store.selectedDietary.set('All');
    this.visibleCount.set(12);
  }

  async handleDetectGps(): Promise<void> {
    this.gpsBusy.set(true);
    this.gpsMessage.set(null);
    try {
      const label = await this.store.detectLiveLocation();
      this.gpsMessage.set(`Updated anchor to ${label}. Rankings recalculated by distance.`);
      this.visibleCount.set(12);
    } catch (error) {
      this.gpsMessage.set(
        error instanceof Error
          ? `${error.message} Using selected city hub instead.`
          : 'Could not detect GPS location.'
      );
    } finally {
      this.gpsBusy.set(false);
    }
  }

  openRestaurantDetail(item: ScoredRestaurant): void {
    this.selectedRestaurantId.set(item.restaurant.id);
    this.restaurantAnalysis.set(null);
    this.analysisError.set(null);
    this.menuEditorOpen.set(false);
    this.menuSyncStatus.set(null);
    this.feedbackStatus.set(null);
    this.feedbackError.set(null);
    this.fbDishName = item.topDish.dish.name;
    this.fbComment = '';
    this.fbRating = 5;
    this.fbHelpful = 'up';
  }

  openById(restaurantId: string): void {
    const found = this.rankedList().find((r) => r.restaurant.id === restaurantId);
    if (found) {
      this.openRestaurantDetail(found);
    }
  }

  closeDetail(): void {
    this.selectedRestaurantId.set(null);
  }

  async askAiConcierge(): Promise<void> {
    this.aiBusy.set(true);
    this.aiError.set(null);
    try {
      const res = await this.store.getAiRecommendations(this.cravingQuery);
      this.aiResult.set(res);
    } catch (error) {
      this.aiError.set(error instanceof Error ? error.message : 'Unable to fetch AI recommendations.');
    } finally {
      this.aiBusy.set(false);
    }
  }

  async runRestaurantAnalysis(detail: ScoredRestaurant): Promise<void> {
    this.analysisBusy.set(true);
    this.analysisError.set(null);
    try {
      const result = await this.store.analyzeRestaurant(detail.restaurant);
      this.restaurantAnalysis.set(result);
    } catch (error) {
      this.analysisError.set(
        error instanceof Error ? error.message : 'Unable to generate restaurant analysis.'
      );
    } finally {
      this.analysisBusy.set(false);
    }
  }

  toggleMenuEditor(detail: ScoredRestaurant): void {
    if (this.menuEditorOpen()) {
      this.menuEditorOpen.set(false);
      return;
    }
    this.editableMenu.set(detail.restaurant.dailyMenu.map((d) => ({ ...d, dietaryTags: [...d.dietaryTags] })));
    this.menuSyncStatus.set(null);
    this.menuEditorOpen.set(true);
  }

  updateEditableDishPrice(index: number, price: number): void {
    const clean = Math.max(1, Math.min(250, Number(price) || 1));
    this.editableMenu.update((list) =>
      list.map((d, idx) => (idx === index ? { ...d, price: clean } : d))
    );
  }

  updateEditableDishAvail(index: number, availableToday: boolean): void {
    this.editableMenu.update((list) =>
      list.map((d, idx) => (idx === index ? { ...d, availableToday } : d))
    );
  }

  addNewSpecialDish(): void {
    const name = this.newDishName.trim();
    if (!name) return;
    const price = Math.max(1, Math.min(250, Number(this.newDishPrice) || 16));
    const current = this.editableMenu();
    if (current.length >= 12) return;

    this.editableMenu.set([
      ...current,
      {
        id: `special-${Date.now()}`,
        name: name.slice(0, 80),
        category: 'Chef Special',
        price,
        calories: 520,
        proteinGrams: 26,
        spice: 'medium',
        dietaryTags: ['Chef Special', 'Gluten-Free'],
        availableToday: true,
        description: "Today's freshly added kitchen special synced live to Cloud Firestore.",
      },
    ]);
    this.newDishName = '';
  }

  async saveMenuSync(detail: ScoredRestaurant): Promise<void> {
    this.menuSyncBusy.set(true);
    this.menuSyncStatus.set(null);
    try {
      await this.store.syncDailyMenuUpdate(detail.restaurant, this.editableMenu());
      this.menuEditorOpen.set(false);
      this.menuSyncStatus.set('Daily menu synced live to Cloud Firestore.');
    } catch (error) {
      this.menuSyncStatus.set(error instanceof Error ? error.message : 'Menu sync failed.');
    } finally {
      this.menuSyncBusy.set(false);
    }
  }

  async submitRestaurantFeedback(detail: ScoredRestaurant): Promise<void> {
    this.feedbackBusy.set(true);
    this.feedbackStatus.set(null);
    this.feedbackError.set(null);
    try {
      await this.store.submitFeedback({
        restaurant: detail.restaurant,
        dishName: this.fbDishName || detail.topDish.dish.name,
        rating: Number(this.fbRating),
        helpfulVote: this.fbHelpful,
        comment: this.fbComment,
        dietaryMatch: this.fbDietaryMatch,
      });
      this.feedbackStatus.set(
        'Review saved to Cloud Firestore and personal ML weights retrained!'
      );
      this.fbComment = '';
    } catch (error) {
      this.feedbackError.set(
        error instanceof Error ? error.message : 'Could not save feedback.'
      );
    } finally {
      this.feedbackBusy.set(false);
    }
  }

  togglePrefCuisine(cuisine: string): void {
    this.prefCuisines.update((list) =>
      list.includes(cuisine) ? list.filter((c) => c !== cuisine) : [...list, cuisine].slice(0, 8)
    );
  }

  togglePrefDietary(tag: string): void {
    this.prefDietary.update((list) =>
      list.includes(tag) ? list.filter((t) => t !== tag) : [...list, tag].slice(0, 8)
    );
  }

  async savePreferences(): Promise<void> {
    this.prefsBusy.set(true);
    this.prefsSavedMessage.set(null);
    try {
      await this.store.saveUserPreferences({
        preferredCuisines: this.prefCuisines(),
        dietaryTags: this.prefDietary(),
        budgetTier: this.prefBudget(),
        spiceTolerance: this.prefSpice(),
      });
      this.prefsSavedMessage.set('Preferences saved & nearby Restaurant rankings updated.');
    } finally {
      this.prefsBusy.set(false);
    }
  }
}
