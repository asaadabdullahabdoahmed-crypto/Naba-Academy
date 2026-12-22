import { SetMetadata } from '@nestjs/common';

export const GLOBAL_ADMIN_KEY = 'requiresGlobalAdmin';

export const RequireGlobalAdmin = () =>
  SetMetadata(GLOBAL_ADMIN_KEY, true);
