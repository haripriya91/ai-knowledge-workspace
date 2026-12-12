import { homeGuard } from './core/guards/home.guard';
import { publicWorkspaceGuard } from './core/guards/public-workspace.guard';
import { Routes } from '@angular/router';
import { PublicLayoutComponent } from './layouts/public-layout/public-layout.component';
import { AppLayoutComponent } from './layouts/app-layout/app-layout.component';
import { AuthLayoutComponent } from './layouts/auth-layout/auth-layout.component';

import { LoginComponent } from './pages/login/login.component';
import { SignupComponent } from './pages/signup/signup.component';
import { NotFoundComponent } from './pages/not-found/not-found.component';

import { authGuard } from './core/guards/auth.guard';
import { guestGuard } from './core/guards/guest.guard';

export const routes: Routes = [
  /* ---------- PUBLIC ---------- */
  {
    path: '',
    component: PublicLayoutComponent,
    title: 'AI Knowledge Workspace',
    children: [
      {
        path: 'public-workspaces/:slug',
        title: 'Public workspace | AI Knowledge Workspace',
        loadComponent: () => import('./pages/public-workspace/public-workspace.component').then(m=>m.PublicWorkspaceComponent),
      },
      {
        path: 'privacy',
        title: 'Privacy | AI Knowledge Workspace',
        loadComponent: () =>
          import('./pages/privacy/privacy.component').then(
            (m) => m.PrivacyComponent,
          ),
      },
      {
        path: 'credits',
        title: 'Sources & image credits | AI Knowledge Workspace',
        loadComponent: () =>
          import('./pages/credits/credits.component').then(
            (m) => m.CreditsComponent,
          ),
      },
      {
        path: '',
        loadComponent: () =>
          import('./pages/home/home.component').then(
            (module) => module.HomeComponent,
          ),
        canActivate: [homeGuard],
      },
    ],
  },

  /* ---------- AUTH ---------- */
  {
    path: 'auth',
    component: AuthLayoutComponent,
    title: 'AI Knowledge Workspace',
    children: [
      { path: 'login', component: LoginComponent, canActivate: [guestGuard] },
      { path: 'signup', component: SignupComponent, canActivate: [guestGuard] },
    ],
  },

  /* ---------- PRIVATE ---------- */
  {
    path: '',
    component: AppLayoutComponent,
    title: 'AI Knowledge Workspace',
    children: [
      {
        path: 'dashboard',
        loadComponent: () =>
          import('./pages/dashboard/dashboard.component').then(
            (m) => m.DashboardComponent,
          ),
        canActivate: [authGuard],
      },
      {
        path: 'workspace/:id',
        loadComponent: () =>
          import('./pages/workspace-details/workspace-details.component').then(
            (m) => m.WorkspaceDetailsComponent,
          ),
        canActivate: [publicWorkspaceGuard],
      },
    ],
  },

  /* ---------- 404 ---------- */
  { path: '**', component: NotFoundComponent },
];
