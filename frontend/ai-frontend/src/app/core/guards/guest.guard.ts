import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { map } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
export const guestGuard: CanActivateFn = () => {
  const auth = inject(AuthService),
    router = inject(Router);
  return auth
    .restore()
    .pipe(
      map((status) =>
        status === 'authenticated'
          ? router.createUrlTree(['/dashboard'])
          : true,
      ),
    );
};
