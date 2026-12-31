import { inject } from '@angular/core';
import { CanActivateFn, Router } from '@angular/router';
import { AuthService } from '../services/auth.service';

export const authGuard: CanActivateFn = () => {
  const authService = inject(AuthService);
  const router = inject(Router);

  if (authService.isAuthenticated()) {
    return true;
  }
  // The bare address gets the landing page; a deep link was someone who already has an account.
  // state.url can't tell them apart: by now '/' has already been redirected to '/dashboard'.
  const requested = router.currentNavigation()?.initialUrl.toString();
  return router.createUrlTree([requested === '/' ? '/welcome' : '/login']);
};
