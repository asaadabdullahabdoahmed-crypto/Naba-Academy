import { SetMetadata } from '@nestjs/common';

export const PERMISSIONS_KEY = 'identity:required-permissions';

export const Permissions = (...permissionCodes: string[]) =>
  SetMetadata(PERMISSIONS_KEY, permissionCodes);
