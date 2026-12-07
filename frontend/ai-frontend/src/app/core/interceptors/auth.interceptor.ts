import { HttpInterceptorFn, HttpErrorResponse } from '@angular/common/http';
import { inject } from '@angular/core';
import { Router } from '@angular/router';
import { catchError, throwError } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
export const authInterceptor: HttpInterceptorFn = (req, next) => {
  const auth = inject(AuthService),
    router = inject(Router);
  const isApi = req.url.startsWith('/api/');
  const token = auth.getToken();
  const request =
    token && isApi
      ? req.clone({ setHeaders: { Authorization: `Bearer ${token}` } })
      : req;
  return next(request).pipe(
    catchError((error: HttpErrorResponse) => {
      if (isApi && error.status === 401 && !req.url.startsWith('/api/auth/')) {
        auth.logout();
        if (/^\/(dashboard|workspace)(\/|$)/.test(router.url))
          void router.navigate(['/auth/login'], {
            queryParams: { returnUrl: router.url },
          });
      }
      return throwError(() => error);
    }),
  );
};
