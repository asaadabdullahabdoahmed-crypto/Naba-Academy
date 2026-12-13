import { SetMetadata } from '@nestjs/common';

export const GLOBAL_ROLE_ASSIGNMENT_KEY = 'identity:global-role-assignment';

export const RequireGlobalRoleAssignment = () =>
  SetMetadata(GLOBAL_ROLE_ASSIGNMENT_KEY, true);
