import { createParamDecorator, ExecutionContext } from '@nestjs/common';

export interface AuthenticatedPrincipal {
  userId: string;
  email: string | null;
  platformRole: 'super_admin' | 'support' | 'finance' | null;
}

export const CurrentUser = createParamDecorator(
  (_data: unknown, ctx: ExecutionContext): AuthenticatedPrincipal | null => {
    const req = ctx.switchToHttp().getRequest<{ authUser?: AuthenticatedPrincipal }>();
    return req.authUser ?? null;
  },
);
