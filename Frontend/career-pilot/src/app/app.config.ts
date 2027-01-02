import { ApplicationConfig, provideZoneChangeDetection } from '@angular/core';
import { ActivatedRouteSnapshot, provideRouter, withViewTransitions } from '@angular/router';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';

import { routes } from './app.routes';
import { authInterceptor } from './core/interceptors/auth.interceptor';
import { errorInterceptor } from './core/interceptors/error.interceptor';

const AUTH_PAGES = ['login', 'register', 'forgot-password', 'reset-password'];
const isAuthPage = (route: ActivatedRouteSnapshot): boolean =>
  route.firstChild ? isAuthPage(route.firstChild) : AUTH_PAGES.includes(route.routeConfig?.path ?? '');

export const appConfig: ApplicationConfig = {
  providers: [
    provideZoneChangeDetection({ eventCoalescing: true }),
    provideRouter(
      routes,
      // Turns the sign-in card over (styles.scss). Every other page change stays instant.
      withViewTransitions({
        skipInitialTransition: true,
        onViewTransitionCreated: ({ transition, from, to }) => {
          if (!isAuthPage(from) || !isAuthPage(to) || matchMedia('(prefers-reduced-motion: reduce)').matches) {
            transition.skipTransition();
          }
        }
      })
    ),
    provideHttpClient(withXhr(), withInterceptors([authInterceptor, errorInterceptor]))
  ]
};
