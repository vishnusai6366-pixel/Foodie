import { Component, inject } from '@angular/core';
import { DashboardComponent } from './components/dashboard.component';
import { LoginGateComponent } from './components/login-gate.component';
import { FoodieStoreService } from './services/foodie-store.service';

@Component({
  selector: 'app-root',
  standalone: true,
  imports: [LoginGateComponent, DashboardComponent],
  styleUrl: './app.css',
  templateUrl: './app.html',
})
export class App {
  readonly store = inject(FoodieStoreService);
}
