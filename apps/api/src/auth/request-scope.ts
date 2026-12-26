import { AsyncLocalStorage } from 'node:async_hooks';
export type PortalScope = 'customer' | 'business' | 'admin';
export const requestScope = new AsyncLocalStorage<{
  scope?: PortalScope;
  businessId?: string;
}>();
