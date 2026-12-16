import { Component, inject, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { IMAGE_ASSET_MAP } from '../data/migrated-catalog';
import { FoodieStoreService } from '../services/foodie-store.service';

@Component({
  selector: 'app-login-gate',
  standalone: true,
  imports: [FormsModule],
  template: `
    <div class="min-h-screen bg-[#FAF9F6] text-stone-900 flex flex-col justify-between px-4 py-8 sm:px-6 lg:px-8">
      <header class="max-w-6xl w-full mx-auto flex items-center justify-between py-2">
        <span class="font-display text-2xl font-semibold tracking-tight text-stone-900 whitespace-nowrap">
          foodie
        </span>
        <span class="text-xs font-medium text-stone-500 whitespace-nowrap">
          Cloud Restaurant Discovery &amp; Daily Menus
        </span>
      </header>

      <main class="max-w-6xl w-full mx-auto my-auto py-8">
        <div class="grid lg:grid-cols-12 gap-8 items-stretch bg-white border border-stone-200/80 rounded-2xl overflow-hidden shadow-sm animate-fade-up">
          <!-- Left Editorial Preview -->
          <div class="lg:col-span-6 relative min-h-[260px] lg:min-h-[580px] bg-stone-100 overflow-hidden">
            <img
              [src]="heroImage"
              alt="Sunlit dining table with wood-fired flatbread, fresh herb salad, and handmade pasta"
              referrerpolicy="no-referrer"
              class="w-full h-full object-cover"
            />
            <div class="absolute inset-0 bg-gradient-to-t from-stone-950/80 via-stone-950/30 to-transparent flex flex-col justify-end p-6 sm:p-10 text-white">
              <p class="text-xs font-medium tracking-wide text-stone-200 mb-2">
                112+ Restaurants · 10,450+ Training Reviews · Live Daily Menus
              </p>
              <h1 class="font-display text-3xl sm:text-4xl font-semibold leading-tight max-w-md mb-3">
                Fresh daily menus near you, ranked to your taste.
              </h1>
              <p class="text-sm text-stone-200 max-w-md leading-relaxed">
                Sign in to unlock nearby restaurant discovery, dietary-aware AI dish recommendations, per-restaurant analytics, and direct Google Maps navigation.
              </p>
            </div>
          </div>

          <!-- Right Auth Panel -->
          <div class="lg:col-span-6 p-6 sm:p-10 lg:p-12 flex flex-col justify-center">
            @if (store.isSignedIn() && !store.isEmailVerified()) {
              <!-- Verification Gate for Email/Password signups -->
              <div class="space-y-5 animate-panel-in">
                <div>
                  <p class="text-xs font-medium text-[#C83228] mb-1">Verification required</p>
                  <h2 class="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
                    Verify your Gmail address
                  </h2>
                  <p class="mt-2 text-sm text-stone-600 leading-relaxed">
                    We sent a verification link to <span class="font-medium text-stone-900">{{ store.currentUser()?.email }}</span>. Open your inbox, click the link, then continue below.
                  </p>
                </div>

                @if (statusMessage()) {
                  <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-sm">
                    {{ statusMessage() }}
                  </div>
                }
                @if (errorMessage()) {
                  <div class="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-sm">
                    {{ errorMessage() }}
                  </div>
                }

                <div class="flex flex-col gap-3">
                  <button
                    type="button"
                    (click)="checkVerification()"
                    [disabled]="busy()"
                    class="w-full py-3 px-5 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-sm font-semibold transition-colors disabled:opacity-50"
                  >
                    {{ busy() ? 'Checking...' : "I've verified my email — Continue" }}
                  </button>
                  <button
                    type="button"
                    (click)="resendVerification()"
                    [disabled]="busy()"
                    class="w-full py-2.5 px-5 rounded-xl border border-stone-300 hover:bg-stone-50 text-stone-800 text-sm font-medium transition-colors"
                  >
                    Resend verification email
                  </button>
                  <button
                    type="button"
                    (click)="store.logout()"
                    class="w-full py-2 px-4 text-xs font-medium text-stone-500 hover:text-stone-900 transition-colors"
                  >
                    Sign out and use Google Sign-In instead
                  </button>
                </div>
              </div>
            } @else {
              <div class="max-w-md w-full mx-auto space-y-6">
                <div>
                  <h2 class="font-display text-2xl sm:text-3xl font-semibold text-stone-900">
                    @if (mode() === 'login') {
                      Welcome back
                    } @else if (mode() === 'register') {
                      Create your foodie account
                    } @else {
                      Reset your password
                    }
                  </h2>
                  <p class="mt-1.5 text-sm text-stone-600">
                    @if (mode() === 'login') {
                      Sign in to access your personalized restaurant dashboard.
                    } @else if (mode() === 'register') {
                      Join to save dietary preferences, rate dishes, and train recommendations.
                    } @else {
                      Enter your Gmail address and we will send a password reset link directly to your inbox.
                    }
                  </p>
                </div>

                <!-- Instant Google Sign-In (Pre-configured) -->
                @if (mode() !== 'reset') {
                  <div class="space-y-2">
                    <button
                      type="button"
                      (click)="handleGoogleLogin()"
                      [disabled]="busy()"
                      class="w-full py-3.5 px-4 rounded-xl bg-stone-900 hover:bg-stone-800 text-white text-sm font-semibold flex items-center justify-center gap-3 shadow-sm transition-all active:scale-[0.99] disabled:opacity-50"
                    >
                      <svg class="w-5 h-5 shrink-0 bg-white rounded-full p-0.5" viewBox="0 0 24 24" aria-hidden="true">
                        <path fill="#4285F4" d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17Z" />
                        <path fill="#34A853" d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24Z" />
                        <path fill="#FBBC05" d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14Z" />
                        <path fill="#EA4335" d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96Z" />
                      </svg>
                      <span>Continue with Google (Instant Access)</span>
                    </button>
                    <p class="text-[11px] text-center text-stone-500">
                      Recommended: instant access using your Google / Gmail account
                    </p>
                  </div>

                  <div class="relative flex items-center py-1">
                    <div class="flex-grow border-t border-stone-200"></div>
                    <span class="shrink mx-3 text-xs text-stone-400">or use Email &amp; Password</span>
                    <div class="flex-grow border-t border-stone-200"></div>
                  </div>
                }

                <!-- Segmented Mode Switcher -->
                <div class="grid grid-cols-3 gap-1 p-1 bg-stone-100 rounded-xl" role="tablist" aria-label="Authentication mode">
                  <button
                    type="button"
                    (click)="switchMode('login')"
                    class="py-2 px-3 text-xs font-semibold rounded-lg transition-all whitespace-nowrap"
                    [class]="mode() === 'login' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'"
                  >
                    Sign In
                  </button>
                  <button
                    type="button"
                    (click)="switchMode('register')"
                    class="py-2 px-3 text-xs font-semibold rounded-lg transition-all whitespace-nowrap"
                    [class]="mode() === 'register' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'"
                  >
                    Register
                  </button>
                  <button
                    type="button"
                    (click)="switchMode('reset')"
                    class="py-2 px-3 text-xs font-semibold rounded-lg transition-all whitespace-nowrap"
                    [class]="mode() === 'reset' ? 'bg-white text-stone-900 shadow-sm' : 'text-stone-600 hover:text-stone-900'"
                  >
                    Reset Link
                  </button>
                </div>

                @if (errorMessage()) {
                  <div class="p-3.5 rounded-xl bg-red-50 border border-red-200 text-red-900 text-xs sm:text-sm leading-relaxed space-y-2.5" role="alert">
                    <p>{{ errorMessage() }}</p>
                    @if (needsEmailProviderSetup()) {
                      <div class="flex flex-wrap items-center gap-2 pt-1">
                        <button
                          type="button"
                          (click)="handleGoogleLogin()"
                          class="px-3 py-1.5 rounded-lg bg-stone-900 text-white text-xs font-semibold hover:bg-stone-800"
                        >
                          Use Google Sign-In Now
                        </button>
                        <a
                          [href]="firebaseProvidersUrl"
                          target="_blank"
                          rel="noopener noreferrer"
                          class="px-3 py-1.5 rounded-lg border border-red-300 bg-white text-red-900 text-xs font-semibold no-underline hover:bg-red-100/60"
                        >
                          Enable in Firebase Console →
                        </a>
                      </div>
                    }
                  </div>
                }
                @if (statusMessage()) {
                  <div class="p-3.5 rounded-xl bg-emerald-50 border border-emerald-200 text-emerald-900 text-xs sm:text-sm leading-relaxed" role="status">
                    {{ statusMessage() }}
                  </div>
                }

                <!-- Email / Password / Reset Form -->
                <form (ngSubmit)="submitEmailForm()" class="space-y-4">
                  @if (mode() === 'register') {
                    <div>
                      <label for="displayName" class="block text-xs font-semibold text-stone-700 mb-1.5">
                        Full Name
                      </label>
                      <input
                        id="displayName"
                        name="displayName"
                        type="text"
                        required
                        [(ngModel)]="displayName"
                        placeholder="e.g. Vishnu Sai"
                        class="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-[#FAF9F6] text-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#C83228]/20 focus:border-[#C83228]"
                      />
                    </div>
                  }

                  <div>
                    <label for="email" class="block text-xs font-semibold text-stone-700 mb-1.5">
                      Gmail / Email Address
                    </label>
                    <input
                      id="email"
                      name="email"
                      type="email"
                      required
                      autocomplete="email"
                      [(ngModel)]="email"
                      placeholder="you@gmail.com"
                      class="w-full px-3.5 py-2.5 rounded-xl border border-stone-300 bg-[#FAF9F6] text-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#C83228]/20 focus:border-[#C83228]"
                    />
                  </div>

                  @if (mode() !== 'reset') {
                    <div>
                      <div class="flex items-center justify-between mb-1.5">
                        <label for="password" class="block text-xs font-semibold text-stone-700">
                          Password
                        </label>
                        @if (mode() === 'login') {
                          <button
                            type="button"
                            (click)="switchMode('reset')"
                            class="text-xs font-medium text-[#C83228] hover:underline"
                          >
                            Forgot password?
                          </button>
                        }
                      </div>
                      <div class="relative">
                        <input
                          id="password"
                          name="password"
                          [type]="showPassword() ? 'text' : 'password'"
                          required
                          minlength="6"
                          autocomplete="current-password"
                          [(ngModel)]="password"
                          placeholder="Enter password (min 6 characters)"
                          class="w-full px-3.5 py-2.5 pr-16 rounded-xl border border-stone-300 bg-[#FAF9F6] text-stone-900 text-sm focus:outline-none focus:ring-2 focus:ring-[#C83228]/20 focus:border-[#C83228]"
                        />
                        <button
                          type="button"
                          (click)="showPassword.set(!showPassword())"
                          class="absolute right-3 top-1/2 -translate-y-1/2 text-xs font-medium text-stone-500 hover:text-stone-900"
                        >
                          {{ showPassword() ? 'Hide' : 'Show' }}
                        </button>
                      </div>
                    </div>
                  }

                  <button
                    type="submit"
                    [disabled]="busy()"
                    class="w-full py-3 px-5 rounded-xl bg-[#C83228] hover:bg-[#AE271E] text-white text-sm font-semibold transition-all active:scale-[0.99] disabled:opacity-50"
                  >
                    @if (busy()) {
                      Please wait...
                    } @else if (mode() === 'login') {
                      Sign In to Dashboard
                    } @else if (mode() === 'register') {
                      Create Account &amp; Verify Gmail
                    } @else {
                      Send Password Reset Link to Gmail
                    }
                  </button>
                </form>
              </div>
            }
          </div>
        </div>
      </main>

      <footer class="max-w-6xl w-full mx-auto flex flex-wrap items-center justify-between gap-4 text-xs text-stone-500 py-2">
        <span>foodie · Google Cloud Firestore &amp; Gemini Intelligence</span>
        <span>Login required for personalized recommendations</span>
      </footer>
    </div>
  `,
})
export class LoginGateComponent {
  readonly store = inject(FoodieStoreService);
  readonly heroImage = IMAGE_ASSET_MAP['hero_table'];

  readonly mode = signal<'login' | 'register' | 'reset'>('login');
  readonly showPassword = signal(false);
  readonly busy = signal(false);
  readonly errorMessage = signal<string | null>(null);
  readonly statusMessage = signal<string | null>(null);
  readonly needsEmailProviderSetup = signal(false);
  readonly firebaseProvidersUrl =
    'https://console.firebase.google.com/project/resounding-return-v8spf/authentication/providers';

  displayName = '';
  email = '';
  password = '';

  switchMode(next: 'login' | 'register' | 'reset'): void {
    this.mode.set(next);
    this.errorMessage.set(null);
    this.statusMessage.set(null);
    this.needsEmailProviderSetup.set(false);
  }

  async handleGoogleLogin(): Promise<void> {
    this.busy.set(true);
    this.errorMessage.set(null);
    this.statusMessage.set(null);
    try {
      await this.store.loginWithGoogle();
    } catch (error) {
      this.errorMessage.set(this.formatAuthError(error));
    } finally {
      this.busy.set(false);
    }
  }

  async submitEmailForm(): Promise<void> {
    this.errorMessage.set(null);
    this.statusMessage.set(null);
    const trimmedEmail = this.email.trim();
    if (!trimmedEmail) {
      this.errorMessage.set('Please enter your Gmail or email address.');
      return;
    }

    this.busy.set(true);
    try {
      if (this.mode() === 'reset') {
        await this.store.sendPasswordReset(trimmedEmail);
        this.statusMessage.set(
          `Password reset link sent to ${trimmedEmail}. Please check your Gmail inbox (and spam folder) to set a new password.`
        );
      } else if (this.mode() === 'register') {
        if (this.password.length < 6) {
          this.errorMessage.set('Password must be at least 6 characters.');
          return;
        }
        await this.store.registerWithEmail(this.displayName, trimmedEmail, this.password);
        this.statusMessage.set(
          `Account created. A verification link has been sent to ${trimmedEmail}.`
        );
      } else {
        await this.store.loginWithEmail(trimmedEmail, this.password);
      }
    } catch (error) {
      this.errorMessage.set(this.formatAuthError(error));
    } finally {
      this.busy.set(false);
    }
  }

  async checkVerification(): Promise<void> {
    this.busy.set(true);
    this.errorMessage.set(null);
    try {
      const verified = await this.store.refreshAuthUser();
      if (!verified) {
        this.errorMessage.set('Email is not marked verified yet. Click the link in your Gmail inbox first, or use Continue with Google.');
      }
    } catch (error) {
      this.errorMessage.set(this.formatAuthError(error));
    } finally {
      this.busy.set(false);
    }
  }

  async resendVerification(): Promise<void> {
    this.busy.set(true);
    this.errorMessage.set(null);
    try {
      await this.store.resendVerificationEmail();
      this.statusMessage.set('Verification email resent. Please check your Gmail inbox.');
    } catch (error) {
      this.errorMessage.set(this.formatAuthError(error));
    } finally {
      this.busy.set(false);
    }
  }

  private formatAuthError(error: unknown): string {
    const raw = error instanceof Error ? error.message : String(error);
    this.needsEmailProviderSetup.set(false);
    if (raw.includes('auth/operation-not-allowed')) {
      this.needsEmailProviderSetup.set(true);
      return 'Email/Password sign-in is currently disabled in Firebase Console. Click "Use Google Sign-In Now" for instant access, or enable the Email/Password provider in Firebase Console.';
    }
    if (raw.includes('auth/invalid-credential') || raw.includes('auth/wrong-password')) {
      return 'Incorrect email or password. Try again or use "Reset Link" to send a password reset email to your Gmail.';
    }
    if (raw.includes('auth/user-not-found')) {
      return 'No account found with that email address. Switch to Register or Continue with Google.';
    }
    if (raw.includes('auth/email-already-in-use')) {
      return 'An account with this email already exists. Switch to Sign In or use Reset Link.';
    }
    if (raw.includes('auth/popup-closed-by-user')) {
      return 'Sign-in popup was closed before finishing. Please try again.';
    }
    return raw;
  }
}
