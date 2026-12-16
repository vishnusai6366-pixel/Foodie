import {
  Component,
  DestroyRef,
  HostListener,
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
} from '../data/migrated-catalog';
import type {
  AiRecommendationResponse,
  AiRestaurantAnalysis,
  DailyDish,
  MatchFeedbackChoice,
  PriceTier,
  RatingSnapshot,
  Restaurant,
  ScoredRestaurant,
  SpiceLevel,
} from '../models/restaurant.models';
import { FoodieStoreService } from '../services/foodie-store.service';
import {
  SUPPORTED_DISPLAY_CURRENCIES,
  formatDistanceLabel,
  formatIsoPrice,
} from '../utils/currency.util';
import {
  CuisineAnalyticsChartComponent,
  RestaurantAnalyticsPanelComponent,
} from './data-charts.component';
import { RestaurantMapComponent } from './restaurant-map.component';

type DetailTab = 'overview' | 'menu' | 'reviews' | 'insights' | 'ai';

@Component({
  selector: 'app-dashboard',
  standalone: true,
  imports: [
    FormsModule,
    CuisineAnalyticsChartComponent,
    RestaurantAnalyticsPanelComponent,
    RestaurantMapComponent,
  ],
  template: `
    <div class="min-h-screen bg-[#FAF8F5] text-stone-900">
      <!-- Sticky Navigation Bar -->
      <header class="sticky top-0 z-40 bg-[#FAF8F5]/95 backdrop-blur border-b border-stone-200/80">
        <div class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div class="flex items-center gap-3 min-w-0">
            <a
              href="#discover-section"
              (click)="scrollToSection('discover-section', $event)"
              class="font-display text-2xl font-bold tracking-tight text-stone-900 no-underline whitespace-nowrap"
            >
              foodie
            </a>
            <span class="hidden sm:inline text-stone-300" aria-hidden="true">|</span>
            <span class="hidden sm:inline text-xs text-stone-600 truncate">
              {{ store.locationLabel() }} ({{ store.currency().currencyCode }})
            </span>
          </div>

          <nav class="hidden md:flex items-center gap-6" aria-label="Primary sections">
            <a href="#discover-section" (click)="scrollToSection('discover-section', $event)" class="text-sm font-medium text-stone-700 hover:text-[#C83228] transition-colors whitespace-nowrap">Discover</a>
            <a href="#map-section" (click)="scrollToSection('map-section', $event)" class="text-sm font-medium text-stone-700 hover:text-[#C83228] transition-colors whitespace-nowrap">Map</a>
            <a href="#concierge-section" (click)="scrollToSection('concierge-section', $event)" class="text-sm font-medium text-stone-700 hover:text-[#C83228] transition-colors whitespace-nowrap">AI Concierge</a>
            <a href="#analytics-section" (click)="scrollToSection('analytics-section', $event)" class="text-sm font-medium text-stone-700 hover:text-[#C83228] transition-colors whitespace-nowrap">Analytics</a>
            <a href="#preferences-section" (click)="scrollToSection('preferences-section', $event)" class="text-sm font-medium text-stone-700 hover:text-[#C83228] transition-colors whitespace-nowrap">Preferences</a>
          </nav>

          <div class="flex items-center gap-2.5 shrink-0">
            <!-- Display Currency Selector -->
            <label for="displayCurrencySelect" class="sr-only">Display currency</label>
            <select
              id="displayCurrencySelect"
              [ngModel]="store.displayCurrencyCode()"
              (ngModelChange)="store.setDisplayCurrency($event)"
              class="px-2.5 py-1.5 rounded-lg border border-stone-300 bg-white text-xs font-medium text-stone-800 focus:outline-none focus:ring-2 focus:ring-[#C83228]/20"
            >
              @for (cur of supportedCurrencies; track cur.code) {
                <option [value]="cur.code">{{ cur.label }}</option>
              }
            </select>

            <span class="hidden lg:inline text-xs font-medium text-stone-600 max-w-[140px] truncate">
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

        <!-- Mobile Nav -->
        <div class="md:hidden border-t border-stone-200/70 px-4 py-2 flex items-center justify-between gap-3 overflow-x-auto">
          <a href="#discover-section" (click)="scrollToSection('discover-section', $event)" class="text-xs font-medium text-stone-700 whitespace-nowrap">Discover</a>
          <a href="#map-section" (click)="scrollToSection('map-section', $event)" class="text-xs font-medium text-stone-700 whitespace-nowrap">Map</a>
          <a href="#concierge-section" (click)="scrollToSection('concierge-section', $event)" class="text-xs font-medium text-stone-700 whitespace-nowrap">AI Concierge</a>
          <a href="#analytics-section" (click)="scrollToSection('analytics-section', $event)" class="text-xs font-medium text-stone-700 whitespace-nowrap">Analytics</a>
          <a href="#preferences-section" (click)="scrollToSection('preferences-section', $event)" class="text-xs font-medium text-stone-700 whitespace-nowrap">Preferences</a>
        </div>
      </header>

      <main class="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 space-y-10">
        @if (store.syncError()) {
          <div class="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm flex flex-wrap items-center justify-between gap-4" role="alert">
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

        @if (store.fxError() && store.displayCurrencyCode() !== 'LOCAL') {
          <div class="p-3 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs">
            Currency conversion notice: {{ store.fxError() }} Showing original local prices.
          </div>
        }

        <!-- Hero Discovery & Location Controls -->
        <section id="discover-section" class="space-y-6 animate-fade-up">
          <div class="rounded-2xl bg-gradient-to-br from-white via-[#FAF8F5] to-[#F4ECE3] border border-stone-200/90 p-6 sm:p-8 shadow-sm space-y-5">
            <div class="flex flex-wrap items-center justify-between gap-3">
              <div class="flex flex-wrap items-center gap-2.5 text-xs font-medium text-[#C83228]">
                <span>Nearby Restaurant Discovery</span>
                <span class="text-stone-300" aria-hidden="true">·</span>
                <span class="text-stone-700 font-stats tabular-nums">{{ store.restaurants().length }} venues found</span>
                <span class="text-stone-300" aria-hidden="true">·</span>
                <span class="text-stone-600">Source: {{ providerDisplayName() }}</span>
              </div>
              <div class="flex items-center gap-2 text-xs text-stone-500">
                @if (store.lastPlacesUpdatedAt(); as updated) {
                  <span>Refreshed {{ formatTimeShort(updated) }}</span>
                }
                <button
                  type="button"
                  (click)="refreshPlaces()"
                  [disabled]="store.loadingPlaces()"
                  class="px-3 py-1 rounded-lg border border-stone-300 bg-white hover:bg-stone-50 text-stone-800 font-semibold transition-colors disabled:opacity-50"
                >
                  {{ store.loadingPlaces() ? 'Refreshing...' : 'Refresh' }}
                </button>
              </div>
            </div>

            <div class="space-y-2 max-w-3xl">
              <h1 class="font-display text-3xl sm:text-4xl font-bold tracking-tight text-stone-900 leading-[1.15]">
                Authentic restaurants near {{ store.locationLabel() }}
              </h1>
              <p class="text-sm sm:text-base text-stone-600 leading-relaxed">
                Ranked using your cuisine, dietary, and budget preferences, straight-line and route distance, verified customer ratings, and past feedback.
              </p>
            </div>

            <!-- Location Permission, Manual Search, Hubs & Radius -->
            <div class="grid grid-cols-1 lg:grid-cols-12 gap-3 pt-1">
              <form (ngSubmit)="handleLocationSearch()" class="lg:col-span-7 flex flex-col sm:flex-row gap-2">
                <label for="manualLocationInput" class="sr-only">Enter a city, neighborhood, or street address</label>
                <input
                  id="manualLocationInput"
                  name="manualLocationInput"
                  type="text"
                  [(ngModel)]="manualLocationQuery"
                  placeholder="Search any city or neighborhood worldwide (e.g. Tokyo, Soho London, Indiranagar)..."
                  class="flex-1 px-4 py-2.5 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C83228]/20 focus:border-[#C83228]"
                />
                <button
                  type="submit"
                  [disabled]="locationSearchBusy()"
                  class="px-4 py-2.5 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold whitespace-nowrap disabled:opacity-50"
                >
                  {{ locationSearchBusy() ? 'Locating...' : 'Set Location' }}
                </button>
              </form>

              <div class="lg:col-span-5 flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  (click)="handleDetectGps()"
                  [disabled]="gpsBusy()"
                  class="px-4 py-2.5 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-xs font-semibold inline-flex items-center gap-1.5 transition-all whitespace-nowrap disabled:opacity-50"
                >
                  <svg class="w-3.5 h-3.5" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">
                    <path d="M12 21s-6-5.33-6-10a6 6 0 1 1 12 0c0 4.67-6 10-6 10z"/>
                    <circle cx="12" cy="11" r="2.2"/>
                  </svg>
                  <span>{{ gpsBusy() ? 'Locating...' : 'Use Live GPS' }}</span>
                </button>

                <label for="radiusSelect" class="sr-only">Search radius</label>
                <select
                  id="radiusSelect"
                  [ngModel]="store.maxDistanceMeters()"
                  (ngModelChange)="store.setRadiusRange($event); visibleCount.set(12)"
                  class="px-3 py-2.5 rounded-xl border border-stone-300 bg-white text-xs font-semibold text-stone-800"
                >
                  <option [ngValue]="1000">Within 1 km</option>
                  <option [ngValue]="3000">Within 3 km</option>
                  <option [ngValue]="5000">Within 5 km</option>
                  <option [ngValue]="10000">Within 10 km</option>
                </select>
              </div>
            </div>

            <!-- International City Quick Hubs -->
            <div class="flex flex-wrap items-center gap-2">
              <span class="text-xs text-stone-500">Quick hubs:</span>
              @for (hub of cityHubs; track hub.id) {
                <button
                  type="button"
                  (click)="store.selectCityHub(hub.id); visibleCount.set(12)"
                  class="px-3 py-1.5 rounded-xl border text-xs font-medium transition-all whitespace-nowrap"
                  [class]="!store.usingLiveGps() && store.activeHubId() === hub.id
                    ? 'border-[#C83228] bg-[#C83228] text-white font-semibold shadow-xs'
                    : 'border-stone-200 bg-white text-stone-700 hover:border-stone-300 hover:bg-stone-50'"
                >
                  {{ hub.name }}
                </button>
              }
            </div>

            @if (gpsMessage()) {
              <p class="text-xs text-stone-700 bg-white/80 border border-stone-200 rounded-lg px-3 py-2">{{ gpsMessage() }}</p>
            }
            @if (locationSearchError()) {
              <p class="text-xs text-red-800 bg-red-50 border border-red-200 rounded-lg px-3 py-2">{{ locationSearchError() }}</p>
            }
            @if (store.placesProviderStatus() && store.placesSource() !== 'google_places') {
              <p class="text-xs text-amber-900 bg-amber-50 border border-amber-200 rounded-lg px-3 py-2">
                Data source notice: {{ store.placesProviderStatus() }} Falling back to OpenStreetMap venues (ratings and photos are unavailable unless provided by Google Places or community reviews).
              </p>
            }
          </div>

          <!-- Search, Sort, Cuisine & Dietary Filters -->
          <div class="p-4 sm:p-5 rounded-2xl bg-white border border-stone-200/80 space-y-4 shadow-xs">
            <div class="grid grid-cols-1 md:grid-cols-12 gap-3">
              <div class="md:col-span-7">
                <label for="restaurantSearch" class="sr-only">Search restaurants, cuisines, or neighborhoods</label>
                <input
                  id="restaurantSearch"
                  type="search"
                  [ngModel]="store.searchQuery()"
                  (ngModelChange)="store.searchQuery.set($event); visibleCount.set(12)"
                  placeholder="Filter loaded restaurants by name, cuisine, dish, or street..."
                  class="w-full px-4 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C83228]/20 focus:border-[#C83228]"
                />
              </div>
              <div class="md:col-span-5 flex items-center gap-2">
                <label for="sortModeSelect" class="text-xs font-medium text-stone-500 whitespace-nowrap">Rank by</label>
                <select
                  id="sortModeSelect"
                  [ngModel]="store.sortMode()"
                  (ngModelChange)="store.sortMode.set($event)"
                  class="w-full px-3.5 py-2.5 rounded-xl border border-stone-200 bg-[#FAF8F5] text-sm font-medium text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C83228]/20 focus:border-[#C83228]"
                >
                  <option value="recommended_nearby">Best Recommended Nearby</option>
                  <option value="nearest_only">Closest Distance First</option>
                  <option value="top_rated">Highest Rated</option>
                </select>
              </div>
            </div>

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

          @if (store.placesError()) {
            <div class="p-4 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm flex items-center justify-between gap-4">
              <span>{{ store.placesError() }}</span>
              <button type="button" (click)="refreshPlaces()" class="px-3.5 py-1.5 rounded-lg bg-red-900 text-white text-xs font-semibold">Retry</button>
            </div>
          }

          <!-- Loading Skeleton or #1 Spotlight -->
          @if (store.loadingPlaces() && store.restaurants().length === 0) {
            <div class="p-8 rounded-2xl bg-white border border-stone-200/80 text-center space-y-3 animate-pulse">
              <div class="w-8 h-8 rounded-full border-2 border-[#C83228] border-t-transparent animate-spin mx-auto"></div>
              <p class="font-display text-xl font-semibold text-stone-900">Discovering real nearby restaurants...</p>
              <p class="text-sm text-stone-600">Checking local coordinates and verified place records.</p>
            </div>
          } @else if (topMatch(); as best) {
            <article class="group rounded-2xl bg-white border border-stone-200/90 overflow-hidden shadow-sm hover:shadow-md transition-shadow animate-panel-in">
              <div class="grid grid-cols-1 lg:grid-cols-12">
                <!-- Authentic Restaurant Photo or Clean Placeholder -->
                <div class="lg:col-span-5 relative min-h-[260px] bg-stone-100 overflow-hidden flex items-center justify-center">
                  @if (primaryPhoto(best.restaurant); as photo) {
                    <img
                      [src]="photo.url"
                      [alt]="best.restaurant.name"
                      loading="eager"
                      (error)="markPhotoBroken(photo.url)"
                      class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.03]"
                    />
                    <div class="absolute inset-0 bg-gradient-to-t from-stone-950/65 via-transparent to-transparent"></div>
                    @if (photo.attributions.length > 0) {
                      <span class="absolute bottom-2 right-3 text-[10px] text-white/80">
                        Photo: {{ photo.attributions[0].displayName }}
                      </span>
                    }
                  } @else {
                    <div class="p-6 text-center space-y-2 text-stone-500">
                      <svg class="w-10 h-10 mx-auto text-stone-300" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                        <rect x="3" y="5" width="18" height="14" rx="2"/>
                        <circle cx="8.5" cy="10.5" r="1.5"/>
                        <path d="m21 15-5-5L5 19"/>
                      </svg>
                      <p class="text-xs font-medium text-stone-600">Restaurant photo unavailable</p>
                    </div>
                  }

                  <div class="absolute top-4 left-4 px-3 py-1.5 rounded-lg bg-white/95 text-stone-900 text-xs font-semibold shadow-xs">
                    #1 Top Recommendation
                  </div>
                  @if (best.restaurant.openNow !== null && best.restaurant.openNow !== undefined) {
                    <div
                      class="absolute top-4 right-4 px-2.5 py-1 rounded-lg text-xs font-semibold shadow-xs"
                      [class]="best.restaurant.openNow ? 'bg-emerald-700 text-white' : 'bg-stone-800 text-white'"
                    >
                      {{ best.restaurant.openNow ? 'Open Now' : 'Closed' }}
                    </div>
                  }
                </div>

                <div class="lg:col-span-7 p-6 sm:p-8 flex flex-col justify-between gap-5">
                  <div class="space-y-3">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <p class="text-xs font-semibold text-[#C83228]">
                        {{ best.restaurant.cuisine }} · {{ best.restaurant.neighborhood }}
                      </p>
                      @if (best.restaurant.rating != null) {
                        <span class="font-stats text-xs font-semibold text-stone-900 tabular-nums">
                          {{ best.restaurant.rating.toFixed(2) }}★ · {{ best.restaurant.reviewCount.toLocaleString() }} reviews
                        </span>
                      } @else {
                        <span class="text-xs text-stone-500">No verified rating yet</span>
                      }
                    </div>

                    <h2 class="font-display text-2xl sm:text-3xl font-bold text-stone-900">
                      {{ best.restaurant.name }}
                    </h2>

                    <p class="text-sm text-stone-600">{{ best.restaurant.address }}</p>

                    <div class="flex flex-wrap items-center gap-3 text-xs text-stone-700 font-stats tabular-nums">
                      <span>Straight-line: {{ formatDist(best.distanceKm) }}</span>
                      @if (best.routeDistanceKm != null) {
                        <span>· Route: {{ best.routeDistanceKm }} km (~{{ best.etaMinutes }} min drive)</span>
                      } @else if (best.etaMinutes != null) {
                        <span>· Est. travel: ~{{ best.etaMinutes }} min</span>
                      }
                      @if (priceSummary(best.restaurant); as priceInfo) {
                        <span>· {{ priceInfo }}</span>
                      }
                    </div>

                    <p class="text-xs sm:text-sm text-stone-800 bg-[#FAF8F5] border border-stone-200/80 rounded-xl p-3">
                      {{ best.recommendationSummary }}
                    </p>

                    @if (best.topDish; as top) {
                      <div class="p-4 rounded-xl bg-[#FAF8F5] border border-stone-200/80 space-y-1">
                        <div class="flex items-center justify-between gap-3">
                          <span class="text-xs font-medium text-stone-500">
                            {{ best.restaurant.menuType === 'daily' ? "Today's Top Menu Option" : 'Verified Menu Highlight' }}
                          </span>
                          <span class="font-stats text-sm font-semibold text-stone-900 tabular-nums">
                            {{ formatMoney(top.dish.price, top.dish.currencyCode || best.restaurant.currencyCode).text }}
                          </span>
                        </div>
                        <p class="text-sm font-semibold text-stone-900">{{ top.dish.name }}</p>
                        @if (top.dish.description) {
                          <p class="text-xs text-stone-600 leading-relaxed">{{ top.dish.description }}</p>
                        }
                      </div>
                    }
                  </div>

                  <div class="flex flex-wrap items-center gap-3">
                    <button
                      type="button"
                      (click)="openRestaurantDetail(best)"
                      class="px-5 py-2.5 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-sm font-semibold shadow-xs transition-all active:scale-[0.98]"
                    >
                      View Details, Insights &amp; AI Analysis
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
          } @else {
            <div class="p-8 rounded-2xl bg-white border border-stone-200/80 text-center space-y-3">
              <p class="font-display text-xl font-semibold text-stone-900">No matching restaurants found</p>
              <p class="text-sm text-stone-600">Try clearing filters, expanding your search radius, or choosing a different location.</p>
              <button
                type="button"
                (click)="resetFilters()"
                class="px-4 py-2 rounded-xl bg-stone-900 text-white text-xs font-semibold"
              >
                Reset Filters
              </button>
            </div>
          }

          <!-- Ranked Restaurants Grid -->
          @if (rankedList().length > 0) {
            <div class="space-y-4">
              <div class="flex flex-wrap items-center justify-between gap-2">
                <h2 class="font-display text-xl sm:text-2xl font-bold text-stone-900">
                  Nearby Restaurants
                </h2>
                <span class="font-stats text-xs text-stone-500 tabular-nums">
                  Showing {{ visibleRestaurants().length }} of {{ rankedList().length }} matched venues
                </span>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-5">
                @for (item of visibleRestaurants(); track item.restaurant.id) {
                  <article class="group rounded-2xl bg-white border border-stone-200/80 overflow-hidden flex flex-col justify-between hover:border-stone-300 hover:shadow-md transition-all">
                    <div>
                      <div class="relative h-44 bg-stone-100 overflow-hidden flex items-center justify-center">
                        @if (primaryPhoto(item.restaurant); as photo) {
                          <img
                            [src]="photo.url"
                            [alt]="item.restaurant.name"
                            loading="lazy"
                            (error)="markPhotoBroken(photo.url)"
                            class="w-full h-full object-cover transition-transform duration-500 group-hover:scale-[1.04]"
                          />
                        } @else {
                          <div class="text-center px-4 text-stone-500">
                            <svg class="w-8 h-8 mx-auto text-stone-300 mb-1" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.5" aria-hidden="true">
                              <rect x="3" y="5" width="18" height="14" rx="2"/>
                              <circle cx="8.5" cy="10.5" r="1.5"/>
                              <path d="m21 15-5-5L5 19"/>
                            </svg>
                            <p class="text-[11px] font-medium">Restaurant photo unavailable</p>
                          </div>
                        }
                        <div class="absolute top-3 left-3 px-2.5 py-1 rounded-md bg-white/95 text-stone-900 text-xs font-stats font-semibold shadow-xs tabular-nums">
                          #{{ item.rank }} · {{ formatDist(item.distanceKm) }}
                        </div>
                        @if (item.restaurant.openNow !== null && item.restaurant.openNow !== undefined) {
                          <div
                            class="absolute top-3 right-3 px-2 py-1 rounded-md text-[11px] font-semibold"
                            [class]="item.restaurant.openNow ? 'bg-emerald-700/90 text-white' : 'bg-stone-900/80 text-white'"
                          >
                            {{ item.restaurant.openNow ? 'Open' : 'Closed' }}
                          </div>
                        }
                      </div>

                      <div class="p-5 space-y-2.5">
                        <div class="flex items-start justify-between gap-2">
                          <div class="min-w-0">
                            <p class="text-xs font-semibold text-[#C83228]">
                              {{ item.restaurant.cuisine }} · {{ item.restaurant.neighborhood }}
                            </p>
                            <h3 class="font-display text-lg font-bold text-stone-900 leading-snug truncate">
                              {{ item.restaurant.name }}
                            </h3>
                          </div>
                          @if (item.restaurant.rating != null) {
                            <span class="font-stats text-xs font-semibold text-stone-900 shrink-0 tabular-nums">
                              {{ item.restaurant.rating.toFixed(1) }}★ ({{ item.restaurant.reviewCount }})
                            </span>
                          }
                        </div>

                        <p class="text-xs text-stone-500 truncate">{{ item.restaurant.address }}</p>

                        <div class="flex flex-wrap items-center gap-2 text-xs text-stone-600 font-stats tabular-nums">
                          <span>
                            @if (item.routeDistanceKm != null) {
                              {{ item.routeDistanceKm }} km route (~{{ item.etaMinutes }} min)
                            } @else if (item.etaMinutes != null) {
                              ~{{ item.etaMinutes }} min est.
                            }
                          </span>
                          @if (priceSummary(item.restaurant); as pLabel) {
                            <span>· {{ pLabel }}</span>
                          }
                        </div>

                        <p class="text-xs text-stone-700 leading-relaxed line-clamp-2">
                          {{ item.recommendationSummary }}
                        </p>

                        @if (item.restaurant.dietaryOptions.length > 0) {
                          <div class="flex flex-wrap gap-1 pt-0.5">
                            @for (opt of item.restaurant.dietaryOptions.slice(0, 3); track opt) {
                              <span class="px-2 py-0.5 rounded-md bg-emerald-50 text-emerald-800 border border-emerald-200/70 text-[11px] font-medium">
                                {{ opt }}
                              </span>
                            }
                          </div>
                        }

                        <!-- Verified Menu Snapshot (strictly hidden if no verified menu exists) -->
                        @if (item.rankedDishes.length > 0) {
                          <div class="p-3 rounded-xl bg-[#FAF8F5] border border-stone-200/70 space-y-1.5">
                            <p class="text-[11px] font-semibold text-stone-500 uppercase tracking-wider">
                              {{ item.restaurant.menuType === 'daily' ? "Today's Top Menu Options" : 'Popular Menu Items' }}
                            </p>
                            @for (sd of item.rankedDishes.slice(0, 2); track sd.dish.id) {
                              <div class="flex items-center justify-between gap-2 text-xs">
                                <span class="text-stone-800 truncate" [class.line-through]="!sd.dish.availableToday">
                                  {{ sd.dish.name }}
                                </span>
                                <span class="font-stats font-semibold text-stone-900 shrink-0 tabular-nums">
                                  {{ formatMoney(sd.dish.price, sd.dish.currencyCode || item.restaurant.currencyCode).text }}
                                </span>
                              </div>
                            }
                          </div>
                        }
                      </div>
                    </div>

                    <div class="px-5 pb-5 pt-1 flex items-center gap-2.5">
                      <button
                        type="button"
                        (click)="openRestaurantDetail(item)"
                        class="flex-1 py-2.5 px-3 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition-colors"
                      >
                        Details &amp; Reviews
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

        <!-- Proximity Map Section -->
        <section id="map-section" class="space-y-4">
          <app-restaurant-map
            [restaurants]="rankedList()"
            [userLat]="store.userLat()"
            [userLng]="store.userLng()"
            [locationLabel]="store.locationLabel()"
            [mapsApiKey]="store.mapsApiKey()"
            [mapsConfigured]="store.mapsConfigured()"
            [defaultCurrencyCode]="store.currency().currencyCode"
            (selectRestaurant)="openRestaurantDetail($event)"
          />
        </section>

        <!-- Gemini AI Culinary Concierge -->
        <section id="concierge-section" class="p-6 sm:p-8 rounded-2xl bg-gradient-to-br from-white via-[#FAF8F5] to-[#F6EEE6] border border-stone-200/90 shadow-sm space-y-5">
          <div class="flex flex-col md:flex-row md:items-end justify-between gap-4">
            <div>
              <p class="text-xs font-semibold text-[#C83228] mb-1">
                Gemini LLM ({{ store.geminiModel() }}) · Grounded in Live Nearby Venues
              </p>
              <h2 class="font-display text-2xl sm:text-3xl font-bold text-stone-900">
                Ask the AI Concierge
              </h2>
              <p class="mt-1 text-sm text-stone-600 max-w-2xl">
                Ask natural-language questions about nearby restaurants in {{ store.locationLabel() }} — vegetarian options, budget fits, family dining, comparisons, or matches from your past ratings.
              </p>
            </div>
            <button
              type="button"
              (click)="runGeminiTest()"
              [disabled]="geminiTestBusy()"
              class="px-3.5 py-2 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800 whitespace-nowrap disabled:opacity-50"
            >
              {{ geminiTestBusy() ? 'Testing Gemini...' : 'Test Gemini Connection' }}
            </button>
          </div>

          @if (geminiTestStatus(); as testMsg) {
            <div
              class="p-3 rounded-xl border text-xs"
              [class]="testMsg.ok ? 'bg-emerald-50 border-emerald-200 text-emerald-900' : 'bg-amber-50 border-amber-200 text-amber-900'"
            >
              {{ testMsg.message }}
            </div>
          }

          <form (ngSubmit)="askAiConcierge()" class="flex flex-col sm:flex-row gap-3">
            <label for="conciergeInput" class="sr-only">Ask the AI Concierge</label>
            <input
              id="conciergeInput"
              type="text"
              name="cravingQuery"
              [(ngModel)]="cravingQuery"
              [placeholder]="conciergePlaceholder()"
              class="flex-1 px-4 py-3 rounded-xl border border-stone-300 bg-white text-sm text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C83228]/20 focus:border-[#C83228]"
            />
            <button
              type="submit"
              [disabled]="aiBusy()"
              class="px-6 py-3 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-sm font-semibold shadow-xs transition-all whitespace-nowrap disabled:opacity-50"
            >
              {{ aiBusy() ? 'Consulting Gemini...' : 'Ask Concierge' }}
            </button>
          </form>

          <div class="flex flex-wrap items-center gap-2 text-xs">
            <span class="text-stone-500">Try asking:</span>
            @for (preset of conciergePresets(); track preset) {
              <button
                type="button"
                (click)="cravingQuery = preset; askAiConcierge()"
                class="px-3 py-1.5 rounded-lg bg-white border border-stone-200 hover:border-stone-300 text-stone-700 font-medium transition-colors text-left"
              >
                {{ preset }}
              </button>
            }
          </div>

          @if (aiError()) {
            <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-sm flex flex-wrap items-center justify-between gap-3">
              <span>{{ aiError() }}</span>
              <button type="button" (click)="askAiConcierge()" class="px-3.5 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-semibold">Retry</button>
            </div>
          }

          @if (aiResult(); as rec) {
            <div class="p-5 sm:p-6 rounded-2xl bg-white border border-stone-200/80 space-y-5 animate-panel-in">
              <div class="flex flex-wrap items-start justify-between gap-2">
                <div>
                  <h3 class="font-display text-xl font-bold text-stone-900">{{ rec.headline }}</h3>
                  <p class="mt-1 text-sm text-stone-700 leading-relaxed">{{ rec.summary }}</p>
                </div>
                <span class="text-[11px] text-stone-400 font-stats">
                  {{ rec.modelUsed }} · {{ formatTimeShort(rec.generatedAt) }}
                </span>
              </div>

              <div class="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                @for (pick of rec.picks; track pick.restaurantId + (pick.dishName || '')) {
                  <div class="p-4 rounded-xl bg-[#FAF8F5] border border-stone-200/80 border-t-2 border-t-[#C83228] flex flex-col justify-between gap-3">
                    <div>
                      <div class="flex items-center justify-between gap-2 text-xs">
                        <span class="font-semibold text-[#C83228] truncate">{{ pick.restaurantName }}</span>
                        @if (pick.priceLabel) {
                          <span class="font-stats font-semibold text-stone-900 tabular-nums">{{ pick.priceLabel }}</span>
                        }
                      </div>
                      @if (pick.dishName) {
                        <p class="mt-1 text-sm font-semibold text-stone-900">{{ pick.dishName }}</p>
                      }
                      <p class="mt-1 text-xs text-stone-500">{{ pick.dietaryFit }}</p>
                      <p class="mt-2 text-xs text-stone-700 leading-relaxed">{{ pick.reason }}</p>
                      @if (!pick.verifiedMenuBacked) {
                        <p class="mt-2 text-[11px] text-stone-400">Matched from venue profile &amp; reviews (no verified menu on file).</p>
                      }
                    </div>
                    <button
                      type="button"
                      (click)="openById(pick.restaurantId)"
                      class="text-left text-xs font-semibold text-stone-900 hover:text-[#C83228] transition-colors"
                    >
                      Open Restaurant Details →
                    </button>
                  </div>
                }
              </div>

              @if (rec.comparisons && rec.comparisons.length > 0) {
                <div class="p-4 rounded-xl bg-stone-50 border border-stone-200/80 space-y-1.5">
                  <p class="text-xs font-semibold text-stone-900">Comparison Notes</p>
                  <ul class="list-disc pl-4 space-y-1 text-xs text-stone-700">
                    @for (cmp of rec.comparisons; track cmp) {
                      <li>{{ cmp }}</li>
                    }
                  </ul>
                </div>
              }

              @if (rec.limitations) {
                <p class="text-xs text-amber-900 bg-amber-50 border border-amber-200/80 rounded-lg p-3">
                  <span class="font-semibold">Data limitations:</span> {{ rec.limitations }}
                </p>
              }

              <p class="text-xs text-stone-600 border-t border-stone-200/80 pt-3">
                <span class="font-semibold text-stone-900">Dining tip:</span> {{ rec.diningTip }}
              </p>
            </div>
          }
        </section>

        <!-- Area Analytics & Community Reviews -->
        <section id="analytics-section" class="space-y-6">
          <div class="flex flex-wrap items-end justify-between gap-4">
            <div>
              <p class="text-xs font-medium text-stone-500 mb-1">Area Data &amp; Cloud Firestore</p>
              <h2 class="font-display text-2xl sm:text-3xl font-bold text-stone-900">
                Discovery Summary &amp; Community Feedback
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

          <div class="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div class="p-5 rounded-2xl bg-white border border-stone-200/80 border-t-2 border-t-stone-900 shadow-xs">
              <p class="text-xs text-stone-500">Discovered Restaurants</p>
              <p class="mt-1 font-stats text-3xl font-bold text-stone-900 tabular-nums">
                {{ store.restaurants().length }}
              </p>
              <p class="mt-1 text-xs text-stone-600">Source: {{ providerDisplayName() }}</p>
            </div>
            <div class="p-5 rounded-2xl bg-white border border-stone-200/80 border-t-2 border-t-[#C83228] shadow-xs">
              <p class="text-xs text-stone-500">Community Reviews</p>
              <p class="mt-1 font-stats text-3xl font-bold text-[#C83228] tabular-nums">
                {{ store.totalCommunityReviews() }}
              </p>
              <p class="mt-1 text-xs text-stone-600">Saved in Cloud Firestore</p>
            </div>
            <div class="p-5 rounded-2xl bg-white border border-stone-200/80 border-t-2 border-t-emerald-700 shadow-xs">
              <p class="text-xs text-stone-500">Your Feedback Updates</p>
              <p class="mt-1 font-stats text-3xl font-bold text-stone-900 tabular-nums">
                {{ store.userProfile()?.feedbackCount ?? 0 }}
              </p>
              <p class="mt-1 text-xs text-stone-600">Preference weight updates</p>
            </div>
            <div class="p-5 rounded-2xl bg-white border border-stone-200/80 border-t-2 border-t-amber-600 shadow-xs">
              <p class="text-xs text-stone-500">Active Currency</p>
              <p class="mt-1 font-stats text-2xl font-bold text-stone-900">
                {{ store.currency().currencyCode }} ({{ store.currency().currencySymbol.trim() }})
              </p>
              <p class="mt-1 text-xs text-stone-600 truncate">{{ store.currency().countryName }}</p>
            </div>
          </div>

          <app-cuisine-analytics-chart
            [restaurants]="store.restaurants()"
            [weights]="store.userProfile()?.modelWeights ?? defaultWeights"
            [feedbackCount]="store.userProfile()?.feedbackCount ?? 0"
          />

          <div class="p-6 rounded-2xl bg-white border border-stone-200/80 space-y-4">
            <div class="flex items-center justify-between">
              <h3 class="font-display text-lg font-bold text-stone-900">
                Recent Community Reviews (Cloud Firestore)
              </h3>
              <span class="font-stats text-xs text-stone-500 tabular-nums">
                {{ store.liveReviews().length }} published
              </span>
            </div>
            @if (store.liveReviews().length === 0) {
              <p class="text-sm text-stone-600 py-3">
                No Foodie community reviews yet. Open any restaurant and submit a review in Customer Reviews to share your experience.
              </p>
            } @else {
              <div class="divide-y divide-stone-200/70 max-h-72 overflow-y-auto pr-1">
                @for (rev of store.liveReviews(); track rev.id) {
                  <div class="py-3 space-y-1 text-xs">
                    <div class="flex flex-wrap items-center justify-between gap-2">
                      <span class="font-semibold text-stone-900">{{ rev.restaurantName }}</span>
                      <span class="font-stats font-semibold text-[#C83228] tabular-nums">
                        {{ rev.rating }}★ · {{ matchChoiceLabel(rev.matchSentiment) }}
                      </span>
                    </div>
                    <p class="text-stone-800 font-medium">
                      {{ rev.dishName }}
                      @if (rev.isUserSubmittedDish) {
                        <span class="ml-1.5 px-1.5 py-0.5 rounded bg-stone-100 text-stone-600 text-[10px] font-normal">User-submitted dish</span>
                      }
                    </p>
                    @if (rev.comment) {
                      <p class="text-stone-600">{{ rev.comment }}</p>
                    }
                    <p class="text-stone-400">by {{ rev.authorName }} · {{ rev.dietaryMatch }}</p>
                  </div>
                }
              </div>
            }
          </div>
        </section>

        <!-- Personal Taste Preferences -->
        <section id="preferences-section" class="p-6 sm:p-8 rounded-2xl bg-white border border-stone-200/80 space-y-6">
          <div class="flex flex-wrap items-center justify-between gap-4">
            <div>
              <p class="text-xs font-medium text-stone-500 mb-1">Personalization Profile</p>
              <h2 class="font-display text-2xl sm:text-3xl font-bold text-stone-900">
                Your Dining Preferences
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
                      : 'border-stone-200 bg-[#FAF8F5] text-stone-700 hover:border-stone-300'"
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
                      : 'border-stone-200 bg-[#FAF8F5] text-stone-700 hover:border-stone-300'"
                  >
                    {{ tag }}
                  </button>
                }
              </div>
            </div>
          </div>

          <div class="grid grid-cols-1 sm:grid-cols-2 gap-6">
            <div>
              <label for="budgetTierSelect" class="block text-xs font-semibold text-stone-700 mb-2">
                Target Meal Budget ({{ store.currency().currencyCode }})
              </label>
              <select
                id="budgetTierSelect"
                [ngModel]="prefBudget()"
                (ngModelChange)="prefBudget.set($event)"
                class="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-[#FAF8F5] text-sm text-stone-900"
              >
                <option value="$">{{ store.currency().budgetLabels['$'] }}</option>
                <option value="$$">{{ store.currency().budgetLabels['$$'] }}</option>
                <option value="$$$">{{ store.currency().budgetLabels['$$$'] }}</option>
                <option value="$$$$">{{ store.currency().budgetLabels['$$$$'] }}</option>
              </select>
            </div>
            <div>
              <label for="spiceToleranceSelect" class="block text-xs font-semibold text-stone-700 mb-2">Spice Tolerance</label>
              <select
                id="spiceToleranceSelect"
                [ngModel]="prefSpice()"
                (ngModelChange)="prefSpice.set($event)"
                class="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-[#FAF8F5] text-sm text-stone-900"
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

      <!-- Organized Tabbed Restaurant Details Panel -->
      @if (selectedRestaurant(); as detail) {
        <div
          class="fixed inset-0 z-50 bg-stone-950/55 backdrop-blur-sm flex items-start justify-center p-3 sm:p-6 overflow-y-auto"
          role="dialog"
          aria-modal="true"
          [attr.aria-label]="detail.restaurant.name"
          (click)="closeDetail()"
        >
          <div
            class="max-w-5xl w-full my-auto rounded-2xl bg-white border border-stone-200 shadow-2xl overflow-hidden animate-panel-in"
            (click)="$event.stopPropagation()"
          >
            <!-- Top Summary Header with Authentic Photo -->
            <div class="grid grid-cols-1 md:grid-cols-12 border-b border-stone-200 bg-[#FAF8F5]">
              <div class="md:col-span-4 relative min-h-[180px] bg-stone-100 flex items-center justify-center overflow-hidden">
                @if (primaryPhoto(detail.restaurant); as photo) {
                  <img
                    [src]="photo.url"
                    [alt]="detail.restaurant.name"
                    (error)="markPhotoBroken(photo.url)"
                    class="w-full h-full object-cover"
                  />
                  @if (photo.attributions.length > 0) {
                    <span class="absolute bottom-2 left-2 px-2 py-0.5 rounded bg-stone-950/70 text-[10px] text-white">
                      Photo: {{ photo.attributions[0].displayName }}
                    </span>
                  }
                } @else {
                  <div class="p-4 text-center text-stone-500">
                    <p class="text-xs font-medium">Restaurant photo unavailable</p>
                  </div>
                }
              </div>

              <div class="md:col-span-8 p-5 sm:p-6 flex flex-col justify-between gap-4">
                <div class="flex flex-wrap items-start justify-between gap-3">
                  <div class="space-y-1">
                    <div class="flex flex-wrap items-center gap-2 text-xs font-semibold text-[#C83228]">
                      <span>#{{ detail.rank }} · {{ detail.restaurant.cuisine }}</span>
                      @if (detail.restaurant.openNow !== null && detail.restaurant.openNow !== undefined) {
                        <span
                          class="px-2 py-0.5 rounded-md text-[11px]"
                          [class]="detail.restaurant.openNow ? 'bg-emerald-100 text-emerald-800' : 'bg-stone-200 text-stone-700'"
                        >
                          {{ detail.restaurant.openNow ? 'Open Now' : 'Closed' }}
                        </span>
                      }
                    </div>
                    <h2 class="font-display text-2xl sm:text-3xl font-bold text-stone-900">
                      {{ detail.restaurant.name }}
                    </h2>
                    <p class="text-xs sm:text-sm text-stone-600">{{ detail.restaurant.address }}</p>
                  </div>

                  <button
                    type="button"
                    (click)="closeDetail()"
                    aria-label="Close restaurant details"
                    class="px-3 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-stone-700 text-xs font-semibold"
                  >
                    Close
                  </button>
                </div>

                <div class="flex flex-wrap items-center justify-between gap-3 pt-1">
                  <div class="flex flex-wrap items-center gap-3 text-xs text-stone-700 font-stats tabular-nums">
                    @if (detail.restaurant.rating != null) {
                      <span class="font-semibold text-stone-900">
                        {{ detail.restaurant.rating.toFixed(2) }}★ ({{ detail.restaurant.reviewCount.toLocaleString() }} reviews)
                      </span>
                    } @else {
                      <span class="text-stone-500">No verified rating yet</span>
                    }
                    <span>· {{ formatDist(detail.distanceKm) }} straight-line</span>
                    @if (detail.routeDistanceKm != null) {
                      <span>· {{ detail.routeDistanceKm }} km route (~{{ detail.etaMinutes }} min)</span>
                    }
                    @if (priceSummary(detail.restaurant); as pInfo) {
                      <span>· {{ pInfo }}</span>
                    }
                  </div>

                  <a
                    [href]="directionsUrl(detail)"
                    target="_blank"
                    rel="noopener noreferrer"
                    class="px-4 py-2 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-xs font-semibold no-underline transition-colors"
                  >
                    Navigate in Google Maps
                  </a>
                </div>
              </div>
            </div>

            <!-- Organized Tab Navigation -->
            <div class="border-b border-stone-200 bg-white px-4 sm:px-6 flex items-center gap-1 overflow-x-auto" role="tablist">
              @for (tab of visibleTabs(detail); track tab.id) {
                <button
                  type="button"
                  role="tab"
                  [attr.aria-selected]="activeTab() === tab.id"
                  (click)="selectDetailTab(tab.id, detail)"
                  class="px-4 py-3 text-xs sm:text-sm font-semibold border-b-2 transition-colors whitespace-nowrap"
                  [class]="activeTab() === tab.id
                    ? 'border-[#C83228] text-[#C83228]'
                    : 'border-transparent text-stone-600 hover:text-stone-900'"
                >
                  {{ tab.label }}
                </button>
              }
            </div>

            <!-- Tab Content Body -->
            <div class="p-5 sm:p-6 max-h-[65vh] overflow-y-auto space-y-6">
              <!-- TAB 1: OVERVIEW -->
              @if (activeTab() === 'overview') {
                <div class="space-y-5">
                  <div class="p-4 rounded-xl bg-[#FAF8F5] border border-stone-200/80 space-y-1.5">
                    <p class="text-xs font-semibold text-stone-500">Why Recommended</p>
                    <p class="text-sm font-medium text-stone-900">{{ detail.recommendationSummary }}</p>
                  </div>

                  @if (detail.restaurant.editorialSummary) {
                    <p class="text-sm text-stone-700 leading-relaxed">{{ detail.restaurant.editorialSummary }}</p>
                  }

                  <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                    <div class="p-4 rounded-xl border border-stone-200/80 space-y-2 text-xs">
                      <h3 class="font-display text-sm font-bold text-stone-900">Venue Details</h3>
                      <p><span class="text-stone-500">Address:</span> {{ detail.restaurant.address }}</p>
                      <p>
                        <span class="text-stone-500">Distance:</span>
                        {{ formatDist(detail.distanceKm) }} straight-line
                        @if (detail.routeDistanceKm != null) {
                          <span> ({{ detail.routeDistanceKm }} km / ~{{ detail.etaMinutes }} min route)</span>
                        }
                      </p>
                      @if (detail.restaurant.phoneNumber) {
                        <p><span class="text-stone-500">Phone:</span> {{ detail.restaurant.phoneNumber }}</p>
                      }
                      @if (detail.restaurant.websiteUri) {
                        <p>
                          <span class="text-stone-500">Website:</span>
                          <a [href]="detail.restaurant.websiteUri" target="_blank" rel="noopener noreferrer" class="text-[#C83228] underline ml-1">Visit official website</a>
                        </p>
                      }
                      @if (detail.restaurant.dietaryOptions.length > 0) {
                        <p><span class="text-stone-500">Dietary options:</span> {{ detail.restaurant.dietaryOptions.join(', ') }}</p>
                      }
                      @if (venueFeatures(detail.restaurant).length > 0) {
                        <div class="flex flex-wrap gap-1.5 pt-1">
                          @for (feat of venueFeatures(detail.restaurant); track feat) {
                            <span class="px-2 py-0.5 rounded bg-stone-100 text-stone-700">{{ feat }}</span>
                          }
                        </div>
                      }
                    </div>

                    <div class="p-4 rounded-xl border border-stone-200/80 space-y-2 text-xs">
                      <h3 class="font-display text-sm font-bold text-stone-900">Opening &amp; Closing Hours</h3>
                      @if (detail.restaurant.openingHours && detail.restaurant.openingHours.length > 0) {
                        <ul class="space-y-1 text-stone-700">
                          @for (hr of detail.restaurant.openingHours; track hr) {
                            <li>{{ hr }}</li>
                          }
                        </ul>
                      } @else {
                        <p class="text-stone-500">Opening hours not provided by the data source.</p>
                      }
                    </div>
                  </div>

                  @if (validPhotos(detail.restaurant).length > 1) {
                    <div class="space-y-2">
                      <h3 class="font-display text-sm font-bold text-stone-900">Authentic Restaurant Photos</h3>
                      <div class="grid grid-cols-2 sm:grid-cols-3 gap-3">
                        @for (ph of validPhotos(detail.restaurant); track ph.url) {
                          <div class="relative h-28 rounded-xl overflow-hidden bg-stone-100 border border-stone-200/80">
                            <img [src]="ph.url" [alt]="detail.restaurant.name" loading="lazy" (error)="markPhotoBroken(ph.url)" class="w-full h-full object-cover" />
                          </div>
                        }
                      </div>
                    </div>
                  }
                </div>
              }

              <!-- TAB 2: MENU (Only when verified menu exists or user is owner/admin) -->
              @if (activeTab() === 'menu') {
                <div class="space-y-4">
                  <div class="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <h3 class="font-display text-xl font-bold text-stone-900">
                        {{ detail.restaurant.menuType === 'daily' ? "Today's Live Daily Menu" : 'Restaurant Menu' }}
                      </h3>
                      <p class="text-xs text-stone-500">
                        @if (detail.restaurant.dailyMenu.length > 0) {
                          Verified menu stored in Cloud Firestore ({{ detail.restaurant.menuSource || 'owner' }})
                        } @else {
                          Verified menu data is not yet available from an authorized owner or provider.
                        }
                      </p>
                    </div>

                    @if (store.canEditRestaurantMenu(detail.restaurant)) {
                      <button
                        type="button"
                        (click)="toggleMenuEditor(detail)"
                        class="px-3.5 py-1.5 rounded-xl border border-stone-300 bg-white hover:bg-stone-50 text-xs font-semibold text-stone-800"
                      >
                        {{ menuEditorOpen() ? 'Cancel Edit' : 'Update Official Menu' }}
                      </button>
                    } @else {
                      <span class="text-[11px] text-stone-500">Official menu editing restricted to verified owners &amp; admins.</span>
                    }
                  </div>

                  @if (menuSyncStatus()) {
                    <p class="text-xs font-semibold text-emerald-700">{{ menuSyncStatus() }}</p>
                  }

                  @if (menuEditorOpen() && store.canEditRestaurantMenu(detail.restaurant)) {
                    <div class="p-4 rounded-2xl bg-[#FAF8F5] border border-stone-200 space-y-4">
                      <div class="flex items-center gap-3">
                        <label for="menuTypeSelect" class="text-xs font-semibold text-stone-700">Menu Type</label>
                        <select id="menuTypeSelect" [(ngModel)]="editableMenuType" class="px-3 py-1.5 rounded-lg border border-stone-300 bg-white text-xs">
                          <option value="regular">Regular Restaurant Menu</option>
                          <option value="daily">Today's Live Daily Menu</option>
                        </select>
                      </div>

                      <div class="space-y-2.5">
                        @for (dish of editableMenu(); track dish.id; let idx = $index) {
                          <div class="grid grid-cols-1 sm:grid-cols-12 gap-2 items-center bg-white p-3 rounded-xl border border-stone-200/80">
                            <span class="sm:col-span-6 text-xs font-semibold text-stone-900">{{ dish.name }}</span>
                            <div class="sm:col-span-3 flex items-center gap-1.5">
                              <span class="text-xs text-stone-500">{{ store.currency().currencySymbol }}</span>
                              <input
                                type="number"
                                min="1"
                                max="100000"
                                [ngModel]="dish.price"
                                (ngModelChange)="updateEditableDishPrice(idx, $event)"
                                class="w-24 px-2 py-1 rounded-lg border border-stone-300 text-xs font-stats"
                              />
                            </div>
                            <label class="sm:col-span-3 flex items-center gap-2 text-xs text-stone-700 cursor-pointer">
                              <input type="checkbox" [ngModel]="dish.availableToday" (ngModelChange)="updateEditableDishAvail(idx, $event)" />
                              <span>Available</span>
                            </label>
                          </div>
                        }
                      </div>

                      <div class="pt-3 border-t border-stone-200/80 grid grid-cols-1 sm:grid-cols-12 gap-2">
                        <input
                          type="text"
                          [(ngModel)]="newDishName"
                          placeholder="Dish name..."
                          class="sm:col-span-5 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs"
                        />
                        <input
                          type="number"
                          min="1"
                          max="100000"
                          [(ngModel)]="newDishPrice"
                          [placeholder]="'Price (' + store.currency().currencyCode + ')'"
                          class="sm:col-span-3 px-3 py-2 rounded-lg border border-stone-300 bg-white text-xs font-stats"
                        />
                        <select [(ngModel)]="newDishClass" class="sm:col-span-2 px-2 py-2 rounded-lg border border-stone-300 bg-white text-xs">
                          <option value="vegetarian">Veg</option>
                          <option value="vegan">Vegan</option>
                          <option value="non-vegetarian">Non-Veg</option>
                        </select>
                        <button
                          type="button"
                          (click)="addNewSpecialDish(detail)"
                          class="sm:col-span-2 py-2 px-3 rounded-lg bg-stone-200 hover:bg-stone-300 text-stone-900 text-xs font-semibold"
                        >
                          + Add
                        </button>
                      </div>

                      <div class="flex justify-end">
                        <button
                          type="button"
                          (click)="saveMenuSync(detail)"
                          [disabled]="menuSyncBusy()"
                          class="px-5 py-2 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-xs font-semibold disabled:opacity-50"
                        >
                          {{ menuSyncBusy() ? 'Saving...' : 'Publish Official Menu' }}
                        </button>
                      </div>
                    </div>
                  } @else if (detail.rankedDishes.length > 0) {
                    <div class="divide-y divide-stone-200/80 border border-stone-200/80 rounded-2xl overflow-hidden">
                      @for (sd of detail.rankedDishes; track sd.dish.id) {
                        <div class="p-4 bg-white flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                          <div class="space-y-1">
                            <div class="flex flex-wrap items-center gap-2">
                              <span class="text-sm font-semibold text-stone-900" [class.line-through]="!sd.dish.availableToday">
                                {{ sd.dish.name }}
                              </span>
                              @if (sd.dish.dietaryClassification && sd.dish.dietaryClassification !== 'unknown') {
                                <span class="px-1.5 py-0.5 rounded bg-stone-100 text-stone-700 text-[10px] font-medium uppercase">
                                  {{ sd.dish.dietaryClassification }}
                                </span>
                              }
                              @if (!sd.dish.availableToday) {
                                <span class="text-xs text-stone-400">(Currently unavailable)</span>
                              }
                            </div>
                            @if (sd.dish.description) {
                              <p class="text-xs text-stone-600">{{ sd.dish.description }}</p>
                            }
                            @if (sd.dish.dietaryTags.length > 0 || sd.dish.calories != null) {
                              <p class="text-xs text-stone-500 font-stats tabular-nums">
                                @if (sd.dish.calories != null) {
                                  <span>{{ sd.dish.calories }} kcal · </span>
                                }
                                @if (sd.dish.proteinGrams != null) {
                                  <span>{{ sd.dish.proteinGrams }}g protein · </span>
                                }
                                {{ sd.dish.dietaryTags.join(', ') }}
                              </p>
                            }
                          </div>
                          <div class="text-right shrink-0">
                            <span class="font-stats text-base font-semibold text-stone-900 tabular-nums">
                              {{ formatMoney(sd.dish.price, sd.dish.currencyCode || detail.restaurant.currencyCode).text }}
                            </span>
                            @if (formatMoney(sd.dish.price, sd.dish.currencyCode || detail.restaurant.currencyCode).convertedNote; as cNote) {
                              <p class="text-[10px] text-stone-400">{{ cNote }}</p>
                            }
                          </div>
                        </div>
                      }
                    </div>
                  } @else {
                    <div class="p-6 rounded-2xl bg-[#FAF8F5] border border-dashed border-stone-300 text-center text-sm text-stone-600">
                      Official menu unavailable for this restaurant. Customers can still rate specific dishes they tried in the Customer Reviews tab.
                    </div>
                  }
                </div>
              }

              <!-- TAB 3: CUSTOMER REVIEWS & RATE YOUR FOOD EXPERIENCE -->
              @if (activeTab() === 'reviews') {
                <div class="space-y-6">
                  <!-- Rate Your Food Experience -->
                  <form (ngSubmit)="submitRestaurantFeedback(detail)" class="p-5 rounded-2xl bg-[#FAF8F5] border border-stone-200/80 space-y-4">
                    <div>
                      <h3 class="font-display text-lg font-bold text-stone-900">
                        Rate Your Food Experience
                      </h3>
                      <p class="text-xs text-stone-600">
                        Your review is stored in Cloud Firestore and updates your personal ranking preferences.
                        @if (detail.restaurant.dailyMenu.length === 0) {
                          <span> Dishes entered here are marked as customer-submitted and do not become official restaurant menu items.</span>
                        }
                      </p>
                    </div>

                    @if (feedbackStatus()) {
                      <div class="p-3 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs font-semibold">{{ feedbackStatus() }}</div>
                    }
                    @if (feedbackError()) {
                      <div class="p-3 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs font-semibold">{{ feedbackError() }}</div>
                    }

                    <div class="grid grid-cols-1 sm:grid-cols-2 gap-3">
                      <div>
                        <label for="fbDishSelect" class="block text-xs font-semibold text-stone-700 mb-1">Dish</label>
                        <select
                          id="fbDishSelect"
                          name="fbDishSelection"
                          [(ngModel)]="fbDishSelection"
                          class="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs text-stone-900"
                        >
                          @for (sd of detail.rankedDishes; track sd.dish.id) {
                            <option [value]="sd.dish.name">{{ sd.dish.name }}</option>
                          }
                          <option value="__OTHER__">Other – Enter dish name</option>
                        </select>
                      </div>

                      <div>
                        <label for="fbMatchSelect" class="block text-xs font-semibold text-stone-700 mb-1">Recommendation Match</label>
                        <select
                          id="fbMatchSelect"
                          name="fbMatchChoice"
                          [(ngModel)]="fbMatchChoice"
                          class="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs text-stone-900"
                        >
                          <option value="exact_match">Exactly what I wanted</option>
                          <option value="liked">I liked it</option>
                          <option value="okay">It was okay</option>
                          <option value="not_my_taste">Not my taste</option>
                          <option value="avoid_similar">Do not recommend similar dishes</option>
                        </select>
                      </div>
                    </div>

                    @if (fbDishSelection === '__OTHER__') {
                      <div>
                        <label for="fbCustomDishInput" class="block text-xs font-semibold text-stone-700 mb-1">
                          Which dish did you try? <span class="text-[#C83228]">*</span>
                        </label>
                        <input
                          id="fbCustomDishInput"
                          name="fbCustomDishName"
                          type="text"
                          required
                          [(ngModel)]="fbCustomDishName"
                          placeholder="Enter the name of the dish"
                          class="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-white text-xs text-stone-900 focus:outline-none focus:ring-2 focus:ring-[#C83228]/20 focus:border-[#C83228]"
                        />
                      </div>
                    }

                    <div class="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      <div>
                        <label for="fbRatingSelect" class="block text-xs font-semibold text-stone-700 mb-1">Overall (1–5★)</label>
                        <select id="fbRatingSelect" name="fbRating" [(ngModel)]="fbRating" class="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs">
                          <option [ngValue]="5">5 ★</option>
                          <option [ngValue]="4">4 ★</option>
                          <option [ngValue]="3">3 ★</option>
                          <option [ngValue]="2">2 ★</option>
                          <option [ngValue]="1">1 ★</option>
                        </select>
                      </div>
                      <div>
                        <label for="fbTasteSelect" class="block text-xs font-semibold text-stone-700 mb-1">Taste</label>
                        <select id="fbTasteSelect" name="fbTaste" [(ngModel)]="fbTaste" class="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs">
                          <option [ngValue]="5">5 / 5</option>
                          <option [ngValue]="4">4 / 5</option>
                          <option [ngValue]="3">3 / 5</option>
                          <option [ngValue]="2">2 / 5</option>
                          <option [ngValue]="1">1 / 5</option>
                        </select>
                      </div>
                      <div>
                        <label for="fbPortionSelect" class="block text-xs font-semibold text-stone-700 mb-1">Portion Size</label>
                        <select id="fbPortionSelect" name="fbPortion" [(ngModel)]="fbPortion" class="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs">
                          <option [ngValue]="5">5 / 5</option>
                          <option [ngValue]="4">4 / 5</option>
                          <option [ngValue]="3">3 / 5</option>
                          <option [ngValue]="2">2 / 5</option>
                          <option [ngValue]="1">1 / 5</option>
                        </select>
                      </div>
                      <div>
                        <label for="fbValueSelect" class="block text-xs font-semibold text-stone-700 mb-1">Value for Money</label>
                        <select id="fbValueSelect" name="fbValue" [(ngModel)]="fbValue" class="w-full px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs">
                          <option [ngValue]="5">5 / 5</option>
                          <option [ngValue]="4">4 / 5</option>
                          <option [ngValue]="3">3 / 5</option>
                          <option [ngValue]="2">2 / 5</option>
                          <option [ngValue]="1">1 / 5</option>
                        </select>
                      </div>
                    </div>

                    <div class="grid grid-cols-1 sm:grid-cols-12 gap-3">
                      <input
                        type="text"
                        name="fbDietaryMatch"
                        [(ngModel)]="fbDietaryMatch"
                        placeholder="Dietary note (optional, e.g. Vegetarian option)"
                        class="sm:col-span-4 px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs"
                      />
                      <input
                        type="text"
                        name="fbComment"
                        [(ngModel)]="fbComment"
                        placeholder="Optional written feedback on taste, waiting time, or ambience..."
                        class="sm:col-span-8 px-3 py-2 rounded-xl border border-stone-300 bg-white text-xs"
                      />
                    </div>

                    <div class="flex justify-end">
                      <button
                        type="submit"
                        [disabled]="feedbackBusy()"
                        class="px-5 py-2.5 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-xs font-semibold transition-colors disabled:opacity-50"
                      >
                        {{ feedbackBusy() ? 'Submitting...' : 'Submit Review' }}
                      </button>
                    </div>
                  </form>

                  <!-- Existing Reviews List -->
                  <div class="space-y-3">
                    <h4 class="font-display text-base font-bold text-stone-900">Customer Reviews</h4>
                    @if ((detail.restaurant.googleReviews?.length || 0) === 0 && reviewsForSelected(detail.restaurant.id).length === 0) {
                      <p class="text-sm text-stone-500">No individual customer reviews accessible for this venue yet.</p>
                    } @else {
                      <div class="space-y-3">
                        @for (rev of reviewsForSelected(detail.restaurant.id); track rev.id) {
                          <div class="p-4 rounded-xl bg-white border border-stone-200/80 space-y-1 text-xs">
                            <div class="flex items-center justify-between gap-2">
                              <span class="font-semibold text-stone-900">{{ rev.authorName }} · {{ rev.dishName }}</span>
                              <span class="font-stats font-semibold text-[#C83228]">{{ rev.rating }}★ · {{ matchChoiceLabel(rev.matchSentiment) }}</span>
                            </div>
                            @if (rev.comment) {
                              <p class="text-stone-700">{{ rev.comment }}</p>
                            }
                            <p class="text-stone-400">
                              Foodie Review
                              @if (rev.isUserSubmittedDish) {
                                <span> · User-submitted dish</span>
                              }
                            </p>
                          </div>
                        }

                        @for (gr of detail.restaurant.googleReviews || []; track gr.author + gr.text) {
                          <div class="p-4 rounded-xl bg-white border border-stone-200/80 space-y-1 text-xs">
                            <div class="flex items-center justify-between gap-2">
                              <span class="font-semibold text-stone-900">{{ gr.author }}</span>
                              <span class="font-stats font-semibold text-amber-700">{{ gr.rating }}★ {{ gr.relativeTime ? '· ' + gr.relativeTime : '' }}</span>
                            </div>
                            <p class="text-stone-700 leading-relaxed">{{ gr.text }}</p>
                            <p class="text-[11px] text-stone-400">Source: Google Places review snippet</p>
                          </div>
                        }
                      </div>
                    }
                  </div>
                </div>
              }

              <!-- TAB 4: INSIGHTS (What Diners Say + Real Analytics) -->
              @if (activeTab() === 'insights') {
                <app-restaurant-analytics-panel
                  [restaurant]="detail.restaurant"
                  [communityReviews]="reviewsForSelected(detail.restaurant.id)"
                  [ratingSnapshots]="selectedSnapshots()"
                />
              }

              <!-- TAB 5: AI RECOMMENDATION (Gemini Analysis) -->
              @if (activeTab() === 'ai') {
                <div class="space-y-4">
                  <div class="p-5 rounded-2xl bg-[#FAF8F5] border border-stone-200/80 flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p class="text-xs font-medium text-[#C83228]">Gemini LLM ({{ store.geminiModel() }})</p>
                      <h3 class="font-display text-lg font-bold text-stone-900">
                        Personalized AI Restaurant Analysis
                      </h3>
                      @if (currentAnalysis(detail.restaurant.id); as cachedAi) {
                        <p class="text-[11px] text-stone-500 mt-0.5">
                          Last generated: {{ formatTimeShort(cachedAi.generatedAt) }}
                        </p>
                      }
                    </div>
                    <button
                      type="button"
                      (click)="runRestaurantAnalysis(detail)"
                      [disabled]="analysisBusy()"
                      class="px-4 py-2 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-xs font-semibold transition-colors disabled:opacity-50"
                    >
                      @if (analysisBusy()) {
                        Generating Analysis...
                      } @else if (currentAnalysis(detail.restaurant.id)) {
                        Regenerate Analysis
                      } @else {
                        Generate AI Analysis
                      }
                    </button>
                  </div>

                  @if (analysisBusy()) {
                    <div class="p-8 rounded-2xl border border-stone-200 text-center space-y-2 animate-pulse">
                      <div class="w-7 h-7 rounded-full border-2 border-[#C83228] border-t-transparent animate-spin mx-auto"></div>
                      <p class="text-sm font-medium text-stone-800">Analyzing verified details, customer reviews, and your preferences...</p>
                    </div>
                  }

                  @if (analysisError()) {
                    <div class="p-4 rounded-xl bg-amber-50 border border-amber-200 text-amber-900 text-xs sm:text-sm flex flex-wrap items-center justify-between gap-3">
                      <span>{{ analysisError() }}</span>
                      <button
                        type="button"
                        (click)="runRestaurantAnalysis(detail)"
                        class="px-3.5 py-1.5 rounded-lg bg-amber-900 text-white text-xs font-semibold"
                      >
                        Retry
                      </button>
                    </div>
                  }

                  @if (currentAnalysis(detail.restaurant.id); as aiInfo) {
                    <div class="space-y-4 text-xs sm:text-sm text-stone-700 animate-panel-in">
                      <div class="p-4 rounded-xl bg-white border border-stone-200/80 space-y-1">
                        <p class="text-xs font-semibold text-stone-500">Restaurant Overview</p>
                        <p class="text-stone-900 leading-relaxed">{{ aiInfo.overview }}</p>
                      </div>

                      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div class="p-4 rounded-xl bg-white border border-stone-200/80 space-y-2">
                          <p class="text-xs font-semibold text-emerald-800">What Customers Appreciate</p>
                          <ul class="list-disc pl-4 space-y-1 text-xs">
                            @for (item of aiInfo.whatCustomersAppreciate; track item) {
                              <li>{{ item }}</li>
                            }
                          </ul>
                        </div>
                        <div class="p-4 rounded-xl bg-white border border-stone-200/80 space-y-2">
                          <p class="text-xs font-semibold text-rose-800">Common Complaints</p>
                          <ul class="list-disc pl-4 space-y-1 text-xs">
                            @for (item of aiInfo.commonComplaints; track item) {
                              <li>{{ item }}</li>
                            }
                          </ul>
                        </div>
                      </div>

                      @if (aiInfo.recommendedDishes.length > 0) {
                        <div class="p-4 rounded-xl bg-white border border-stone-200/80 space-y-2">
                          <p class="text-xs font-semibold text-stone-900">Recommended Dishes (Verified / Mentioned)</p>
                          <div class="space-y-1.5">
                            @for (d of aiInfo.recommendedDishes; track d.dishName) {
                              <p class="text-xs">
                                <span class="font-semibold text-stone-900">{{ d.dishName }}</span>
                                @if (d.priceLabel) {
                                  <span class="font-stats text-[#C83228] ml-1">({{ d.priceLabel }})</span>
                                }
                                — {{ d.reason }}
                              </p>
                            }
                          </div>
                        </div>
                      }

                      <div class="grid grid-cols-1 md:grid-cols-2 gap-4">
                        <div class="p-4 rounded-xl bg-white border border-stone-200/80 space-y-1">
                          <p class="text-xs font-semibold text-stone-500">Budget Suitability</p>
                          <p class="text-xs text-stone-800">{{ aiInfo.budgetSuitability }}</p>
                        </div>
                        <div class="p-4 rounded-xl bg-white border border-stone-200/80 space-y-1">
                          <p class="text-xs font-semibold text-stone-500">Dietary Considerations</p>
                          <p class="text-xs text-stone-800">{{ aiInfo.dietaryConsiderations }}</p>
                        </div>
                        <div class="p-4 rounded-xl bg-white border border-stone-200/80 space-y-1">
                          <p class="text-xs font-semibold text-stone-500">Service &amp; Waiting Time</p>
                          <p class="text-xs text-stone-800">{{ aiInfo.serviceAndWaitTime }}</p>
                        </div>
                        <div class="p-4 rounded-xl bg-white border border-stone-200/80 space-y-1">
                          <p class="text-xs font-semibold text-stone-500">Suitability for Your Preferences</p>
                          <p class="text-xs text-stone-800">{{ aiInfo.suitabilityForUser }}</p>
                        </div>
                      </div>

                      @if (aiInfo.thingsToKnowBeforeVisiting.length > 0) {
                        <div class="p-4 rounded-xl bg-white border border-stone-200/80 space-y-1.5">
                          <p class="text-xs font-semibold text-stone-900">Things to Know Before Visiting</p>
                          <ul class="list-disc pl-4 space-y-1 text-xs">
                            @for (tip of aiInfo.thingsToKnowBeforeVisiting; track tip) {
                              <li>{{ tip }}</li>
                            }
                          </ul>
                        </div>
                      }

                      <div class="p-4 rounded-xl bg-[#FAF8F5] border border-stone-200/80 space-y-1">
                        <p class="text-xs font-semibold text-[#C83228]">Overall Recommendation</p>
                        <p class="text-sm font-medium text-stone-900">{{ aiInfo.overallRecommendation }}</p>
                      </div>

                      <p class="text-[11px] text-stone-500">
                        <span class="font-semibold">Sources &amp; limitations:</span> {{ aiInfo.informationSourcesAndLimitations }}
                      </p>
                    </div>
                  }
                </div>
              }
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
  readonly supportedCurrencies = SUPPORTED_DISPLAY_CURRENCIES;
  readonly defaultWeights = {
    cuisineWeight: 0.28,
    dietaryWeight: 0.24,
    distanceWeight: 0.25,
    ratingWeight: 0.14,
    valueWeight: 0.09,
  };

  readonly visibleCount = signal(12);
  readonly gpsBusy = signal(false);
  readonly gpsMessage = signal<string | null>(null);
  readonly resyncBusy = signal(false);

  manualLocationQuery = '';
  readonly locationSearchBusy = signal(false);
  readonly locationSearchError = signal<string | null>(null);

  readonly brokenPhotoUrls = signal<Set<string>>(new Set());

  readonly rankedList = computed(() => this.store.rankedRestaurants());
  readonly topMatch = computed(() => this.rankedList()[0] ?? null);
  readonly visibleRestaurants = computed(() => this.rankedList().slice(0, this.visibleCount()));

  private readonly selectedRestaurantId = signal<string | null>(null);
  readonly selectedRestaurant = computed<ScoredRestaurant | null>(() => {
    const id = this.selectedRestaurantId();
    if (!id) return null;
    return this.rankedList().find((r) => r.restaurant.id === id) ?? null;
  });
  readonly activeTab = signal<DetailTab>('overview');
  readonly selectedSnapshots = signal<RatingSnapshot[]>([]);

  // Concierge state
  cravingQuery = '';
  readonly aiBusy = signal(false);
  readonly aiError = signal<string | null>(null);
  readonly aiResult = signal<AiRecommendationResponse | null>(null);
  readonly geminiTestBusy = signal(false);
  readonly geminiTestStatus = signal<{ ok: boolean; message: string } | null>(null);

  readonly conciergePlaceholder = computed(() => {
    const budgetExample = formatIsoPrice(
      this.store.currency().budgetCeilings['$$'],
      this.store.currency().currencyCode,
      this.store.currency().locale
    );
    return `e.g. Find vegetarian restaurants near me under ${budgetExample}`;
  });

  readonly conciergePresets = computed(() => {
    const budgetExample = formatIsoPrice(
      this.store.currency().budgetCeilings['$$'],
      this.store.currency().currencyCode,
      this.store.currency().locale
    );
    return [
      'Find vegetarian restaurants near me',
      `Suggest a restaurant within my ${budgetExample} budget`,
      'Find restaurants suitable for a family dinner',
      'Compare the closest top-rated restaurants',
      'Suggest a restaurant based on my previous ratings',
    ];
  });

  // Independent per-restaurant AI analysis cache
  readonly analysisBusy = signal(false);
  readonly analysisError = signal<string | null>(null);
  readonly analysisByRestaurant = signal<Map<string, AiRestaurantAnalysis>>(new Map());

  // Menu sync editor state (owner/admin only)
  readonly menuEditorOpen = signal(false);
  readonly editableMenu = signal<DailyDish[]>([]);
  editableMenuType: 'daily' | 'regular' = 'regular';
  readonly menuSyncBusy = signal(false);
  readonly menuSyncStatus = signal<string | null>(null);
  newDishName = '';
  newDishPrice = 0;
  newDishClass: 'vegetarian' | 'vegan' | 'non-vegetarian' = 'vegetarian';

  // Rate Your Food Experience form state
  fbDishSelection = '__OTHER__';
  fbCustomDishName = '';
  fbRating = 5;
  fbTaste = 5;
  fbPortion = 5;
  fbValue = 5;
  fbMatchChoice: MatchFeedbackChoice = 'exact_match';
  fbDietaryMatch = '';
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

  @HostListener('document:keydown.escape')
  onEscapeKey(): void {
    if (this.selectedRestaurantId()) {
      this.closeDetail();
    }
  }

  providerDisplayName(): string {
    switch (this.store.placesSource()) {
      case 'google_places':
        return 'Google Places API (New)';
      case 'google_maps_and_osm':
        return 'Google Maps & OpenStreetMap';
      case 'openstreetmap':
        return 'OpenStreetMap Nominatim';
      default:
        return 'Live Discovery';
    }
  }

  formatDist(km: number): string {
    return formatDistanceLabel(km);
  }

  formatMoney(amount: number, sourceCurrencyCode?: string) {
    return this.store.formatDisplayPrice(amount, sourceCurrencyCode);
  }

  formatTimeShort(iso: string): string {
    try {
      return new Date(iso).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    } catch {
      return iso;
    }
  }

  priceSummary(r: Restaurant): string | null {
    if (r.avgPrice != null) {
      const formatted = this.store.formatDisplayPrice(r.avgPrice, r.currencyCode);
      return `Avg ${formatted.text}${r.priceTier ? ` (${r.priceTier})` : ''}`;
    }
    if (r.priceRangeLabel) return r.priceRangeLabel;
    if (r.priceTier) return `Tier ${r.priceTier}`;
    return null;
  }

  validPhotos(r: Restaurant) {
    const broken = this.brokenPhotoUrls();
    return (r.photos ?? []).filter((p) => p.url && !broken.has(p.url));
  }

  primaryPhoto(r: Restaurant) {
    return this.validPhotos(r)[0] ?? null;
  }

  markPhotoBroken(url: string): void {
    this.brokenPhotoUrls.update((prev) => {
      const next = new Set(prev);
      next.add(url);
      return next;
    });
  }

  venueFeatures(r: Restaurant): string[] {
    const out: string[] = [];
    if (r.dineIn) out.push('Dine-in');
    if (r.takeout) out.push('Takeout');
    if (r.delivery) out.push('Delivery');
    if (r.goodForGroups) out.push('Good for groups');
    if (r.goodForChildren) out.push('Family-friendly');
    return out;
  }

  visibleTabs(detail: ScoredRestaurant): Array<{ id: DetailTab; label: string }> {
    const tabs: Array<{ id: DetailTab; label: string }> = [
      { id: 'overview', label: 'Overview' },
    ];
    if (detail.restaurant.dailyMenu.length > 0 || this.store.canEditRestaurantMenu(detail.restaurant)) {
      tabs.push({ id: 'menu', label: 'Menu' });
    }
    tabs.push(
      { id: 'reviews', label: 'Customer Reviews' },
      { id: 'insights', label: 'Insights' },
      { id: 'ai', label: 'AI Recommendation' }
    );
    return tabs;
  }

  selectDetailTab(tab: DetailTab, detail: ScoredRestaurant): void {
    this.activeTab.set(tab);
    if (tab === 'insights') {
      void this.store.loadRatingHistory(detail.restaurant).then((snaps) => {
        this.selectedSnapshots.set(snaps);
      });
    }
  }

  reviewsForSelected(restaurantId: string) {
    return this.store.liveReviews().filter((r) => r.restaurantId === restaurantId);
  }

  currentAnalysis(restaurantId: string): AiRestaurantAnalysis | null {
    return this.analysisByRestaurant().get(restaurantId) ?? null;
  }

  matchChoiceLabel(choice?: MatchFeedbackChoice): string {
    switch (choice) {
      case 'exact_match':
        return 'Exactly what I wanted';
      case 'liked':
        return 'I liked it';
      case 'okay':
        return 'It was okay';
      case 'not_my_taste':
        return 'Not my taste';
      case 'avoid_similar':
        return 'Avoid similar';
      default:
        return 'Reviewed';
    }
  }

  async refreshPlaces(): Promise<void> {
    await this.store.loadNearbyPlaces(this.store.userLat(), this.store.userLng(), true);
  }

  async handleLocationSearch(): Promise<void> {
    const q = this.manualLocationQuery.trim();
    if (!q) return;
    this.locationSearchBusy.set(true);
    this.locationSearchError.set(null);
    this.gpsMessage.set(null);
    try {
      await this.store.searchLocation(q);
      this.visibleCount.set(12);
    } catch (error) {
      this.locationSearchError.set(
        error instanceof Error ? error.message : 'Unable to locate that address.'
      );
    } finally {
      this.locationSearchBusy.set(false);
    }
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
    this.locationSearchError.set(null);
    try {
      const label = await this.store.detectLiveLocation();
      this.gpsMessage.set(`Updated location to ${label}. Currency set to ${this.store.currency().currencyCode}.`);
      this.visibleCount.set(12);
    } catch (error) {
      this.gpsMessage.set(
        error instanceof Error
          ? `${error.message} Using selected location instead.`
          : 'Could not detect GPS location.'
      );
    } finally {
      this.gpsBusy.set(false);
    }
  }

  openRestaurantDetail(item: ScoredRestaurant): void {
    this.selectedRestaurantId.set(item.restaurant.id);
    this.activeTab.set('overview');
    this.analysisError.set(null);
    this.menuEditorOpen.set(false);
    this.menuSyncStatus.set(null);
    this.feedbackStatus.set(null);
    this.feedbackError.set(null);
    this.selectedSnapshots.set([]);

    this.fbDishSelection = item.topDish ? item.topDish.dish.name : '__OTHER__';
    this.fbCustomDishName = '';
    this.fbComment = '';
    this.fbDietaryMatch = '';
    this.fbRating = 5;
    this.fbTaste = 5;
    this.fbPortion = 5;
    this.fbValue = 5;
    this.fbMatchChoice = 'exact_match';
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

  async runGeminiTest(): Promise<void> {
    this.geminiTestBusy.set(true);
    this.geminiTestStatus.set(null);
    try {
      const res = await this.store.testGeminiConnectivity();
      this.geminiTestStatus.set({ ok: res.ok, message: res.message });
    } catch (error) {
      this.geminiTestStatus.set({
        ok: false,
        message: error instanceof Error ? error.message : 'Unable to reach Gemini API.',
      });
    } finally {
      this.geminiTestBusy.set(false);
    }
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
      this.analysisByRestaurant.update((prev) => {
        const next = new Map(prev);
        next.set(detail.restaurant.id, result);
        return next;
      });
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
    this.editableMenuType = detail.restaurant.menuType === 'daily' ? 'daily' : 'regular';
    this.newDishPrice = this.store.currency().budgetCeilings['$'];
    this.menuSyncStatus.set(null);
    this.menuEditorOpen.set(true);
  }

  updateEditableDishPrice(index: number, price: number): void {
    const clean = Math.max(1, Math.min(100000, Number(price) || 1));
    this.editableMenu.update((list) =>
      list.map((d, idx) => (idx === index ? { ...d, price: clean, originalPrice: clean } : d))
    );
  }

  updateEditableDishAvail(index: number, availableToday: boolean): void {
    this.editableMenu.update((list) =>
      list.map((d, idx) => (idx === index ? { ...d, availableToday } : d))
    );
  }

  addNewSpecialDish(detail: ScoredRestaurant): void {
    const name = this.newDishName.trim();
    if (!name) return;
    const price = Math.max(1, Math.min(100000, Number(this.newDishPrice) || 1));
    const current = this.editableMenu();
    if (current.length >= 12) return;

    const tags =
      this.newDishClass === 'vegan'
        ? ['Vegan', 'Vegetarian']
        : this.newDishClass === 'vegetarian'
          ? ['Vegetarian']
          : [];

    this.editableMenu.set([
      ...current,
      {
        id: `dish-${Date.now()}`,
        name: name.slice(0, 80),
        category: this.editableMenuType === 'daily' ? 'Chef Special' : 'Main',
        price,
        originalPrice: price,
        currencyCode: detail.restaurant.currencyCode || this.store.currency().currencyCode,
        spice: 'medium',
        dietaryTags: tags,
        dietaryClassification: this.newDishClass,
        availableToday: true,
        description: 'Official menu item published by restaurant owner/administrator.',
        source: this.store.isAdminUser() ? 'admin' : 'owner',
      },
    ]);
    this.newDishName = '';
  }

  async saveMenuSync(detail: ScoredRestaurant): Promise<void> {
    this.menuSyncBusy.set(true);
    this.menuSyncStatus.set(null);
    try {
      await this.store.syncOfficialMenuUpdate(
        detail.restaurant,
        this.editableMenu(),
        this.editableMenuType
      );
      this.menuEditorOpen.set(false);
      this.menuSyncStatus.set('Official menu saved to Cloud Firestore.');
    } catch (error) {
      this.menuSyncStatus.set(error instanceof Error ? error.message : 'Menu update failed.');
    } finally {
      this.menuSyncBusy.set(false);
    }
  }

  async submitRestaurantFeedback(detail: ScoredRestaurant): Promise<void> {
    if (this.feedbackBusy()) return;

    const isOther = this.fbDishSelection === '__OTHER__';
    const dishName = isOther ? this.fbCustomDishName.trim() : this.fbDishSelection.trim();
    if (!dishName) {
      this.feedbackError.set('Please enter the name of the dish you tried.');
      return;
    }

    this.feedbackBusy.set(true);
    this.feedbackStatus.set(null);
    this.feedbackError.set(null);
    try {
      await this.store.submitFeedback({
        restaurant: detail.restaurant,
        dishName,
        isUserSubmittedDish: isOther,
        rating: Number(this.fbRating),
        tasteRating: Number(this.fbTaste),
        portionRating: Number(this.fbPortion),
        valueRating: Number(this.fbValue),
        matchSentiment: this.fbMatchChoice,
        comment: this.fbComment,
        dietaryMatch: this.fbDietaryMatch || 'Not specified',
      });
      this.feedbackStatus.set('Review submitted to Cloud Firestore and preferences updated.');
      this.fbComment = '';
      if (isOther) {
        this.fbCustomDishName = '';
      }
    } catch (error) {
      this.feedbackError.set(
        error instanceof Error ? error.message : 'Could not save review.'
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
      this.prefsSavedMessage.set('Preferences saved & rankings updated.');
    } finally {
      this.prefsBusy.set(false);
    }
  }
}
