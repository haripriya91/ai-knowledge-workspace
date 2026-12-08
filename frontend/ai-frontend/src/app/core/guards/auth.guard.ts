import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { map } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
export const authGuard: CanActivateFn = (_route, state) => {
  const auth = inject(AuthService),
    router = inject(Router);
  return auth
    .restore()
    .pipe(
      map((status) =>
        status === 'authenticated'
          ? true
          : router.createUrlTree(['/auth/login'], {
              queryParams: { returnUrl: state.url },
            }),
      ),
    );
};
