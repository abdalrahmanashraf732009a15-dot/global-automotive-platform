import { SetMetadata } from '@nestjs/common';

export const ROLES_KEY = 'required_roles';

/** Any of these roles passes. Use with RolesGuard (after JwtAuthGuard). */
export const Roles = (...roles: string[]) => SetMetadata(ROLES_KEY, roles);
