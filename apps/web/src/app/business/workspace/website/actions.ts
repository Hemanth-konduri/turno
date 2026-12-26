'use server';

import { session, upstream } from '@/lib/portal-server';
import { revalidatePath } from 'next/cache';
import type { WebsiteTheme } from '@/components/business/TenantWebsite';

export async function saveWebsite(input: WebsiteTheme) {
  const user = await session('business');
  if (!user?.businessId) return 'Sign in to the business workspace first.';
  if (!input || typeof input.headline !== 'string' || input.headline.length > 100 ||
      typeof input.intro !== 'string' || input.intro.length > 450 ||
      typeof input.accent !== 'string' || (input.accent && !/^#[0-9a-f]{6}$/i.test(input.accent)) ||
      typeof input.showPeople !== 'boolean' || typeof input.image !== 'string' || input.image.length > 1500) {
    return 'Check the website fields and try again.';
  }
  if (input.image) {
    try {
      const url = new URL(input.image);
      if (url.protocol !== 'https:' || url.username || url.password) return 'Enter a public HTTPS image URL.';
    } catch {
      return 'Enter a public HTTPS image URL.';
    }
  }
  return change('/profile', 'PATCH', { brand: { website: {
    headline: input.headline.trim(),
    intro: input.intro.trim(),
    accent: input.accent,
    image: input.image.trim(),
    showPeople: input.showPeople,
  } } });
}

export async function setWebsitePublished(published: boolean) {
  return change('/publication', 'PATCH', { published });
}

export async function editDomain(action: 'add' | 'verify' | 'primary', value: string) {
  if (typeof value !== 'string') return 'Enter a domain.';
  if (action === 'add') return change('/domains', 'POST', { host: value, kind: 'custom' });
  if (!['verify', 'primary'].includes(action) || !/^[a-f0-9-]{36}$/i.test(value)) return 'Choose a valid domain.';
  return change('/domains/' + value + '/' + action, 'POST', {});
}

async function change(path: string, method: string, body: unknown) {
  const user = await session('business');
  if (!user?.businessId) return 'Sign in to the business workspace first.';
  try {
    const response = await upstream('/businesses/' + user.businessId + path, 'business', method, JSON.stringify(body));
    if (!response.ok) {
      const result = await response.json().catch(() => null);
      return response.status < 500 && typeof result?.message === 'string' ? result.message : 'Turno could not save the change.';
    }
    revalidatePath('/business/workspace/website');
    return '';
  } catch {
    return 'Turno could not reach the server. Try again.';
  }
}
