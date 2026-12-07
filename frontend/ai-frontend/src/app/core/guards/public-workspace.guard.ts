import { CanActivateFn, Router } from '@angular/router';
import { inject } from '@angular/core';
import { of, switchMap, map, catchError } from 'rxjs';
import { AuthService } from '../../features/auth/auth.service';
import { WorkspaceService } from '../../features/workspace/workspace.service';
export const publicWorkspaceGuard: CanActivateFn = (route, state) => {
  const auth = inject(AuthService),
    router = inject(Router),
    api = inject(WorkspaceService);
  return auth.restore().pipe(
    switchMap((status) =>
      status === 'authenticated'
        ? of(true)
        : api.getWorkspaceDetails(route.paramMap.get('id')!).pipe(
            map((workspace) =>
              workspace.isPublic
                ? true
                : router.createUrlTree(['/auth/login'], {
                    queryParams: { returnUrl: state.url },
                  }),
            ),
            catchError(() =>
              of(
                router.createUrlTree(['/auth/login'], {
                  queryParams: { returnUrl: state.url },
                }),
              ),
            ),
          ),
    ),
  );
};
