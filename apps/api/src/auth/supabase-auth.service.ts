import {
  BadGatewayException,
  BadRequestException,
  Injectable,
  UnauthorizedException,
} from '@nestjs/common';
import { loadConfig } from '../config/env';

export interface SupabaseUserRecord {
  id: string;
  email?: string | null;
  phone?: string | null;
  email_confirmed_at?: string | null;
  phone_confirmed_at?: string | null;
  user_metadata?: Record<string, unknown>;
}

export interface SupabaseSessionResult {
  accessToken: string;
  refreshToken: string;
  expiresIn: number;
  user: SupabaseUserRecord;
}

@Injectable()
export class SupabaseAuthService {
  isConfigured(): boolean {
    const cfg = loadConfig();
    return Boolean(
      cfg.supabaseUrl &&
        cfg.supabaseAnonKey &&
        !cfg.supabaseUrl.includes('<PROJECT_REF>') &&
        !cfg.supabaseAnonKey.includes('<YOUR_'),
    );
  }

  /**
   * Sends a 6-digit OTP via Supabase Auth (email or SMS) without confirmation links.
   * Note: Configure your Supabase Email template ("Magic Link") to render {{ .Token }}.
   */
  async sendOtp(input: {
    email?: string;
    phone?: string;
    fullName?: string;
    createUser?: boolean;
  }): Promise<{
    sent: true;
    channel: 'email' | 'sms';
    provider: 'supabase';
  }> {
    const cfg = loadConfig();
    if (!this.isConfigured()) {
      throw new BadRequestException('Supabase Auth is not configured.');
    }

    const email = input.email?.trim().toLowerCase();
    const phone = input.phone?.trim();
    if (!email && !phone) {
      throw new BadRequestException('Either email or phone is required.');
    }

    const payload: Record<string, unknown> = {
      create_user: input.createUser ?? true,
    };
    if (email) {
      payload.email = email;
    } else if (phone) {
      payload.phone = phone;
      payload.channel = 'sms';
    }
    if (input.fullName?.trim()) {
      payload.data = { full_name: input.fullName.trim() };
    }

    const resp = await fetch(`${this.baseUrl(cfg.supabaseUrl)}/auth/v1/otp`, {
      method: 'POST',
      headers: this.anonHeaders(cfg.supabaseAnonKey),
      body: JSON.stringify(payload),
    });

    if (!resp.ok) {
      const msg = await this.readSupabaseError(resp);
      throw new BadRequestException(msg);
    }

    return {
      sent: true,
      channel: email ? 'email' : 'sms',
      provider: 'supabase',
    };
  }

  /**
   * Verifies a 6-digit email or SMS OTP with Supabase Auth and returns the session.
   */
  async verifyOtp(input: {
    email?: string;
    phone?: string;
    code: string;
  }): Promise<SupabaseSessionResult> {
    const cfg = loadConfig();
    if (!this.isConfigured()) {
      throw new BadRequestException('Supabase Auth is not configured.');
    }

    const email = input.email?.trim().toLowerCase();
    const phone = input.phone?.trim();
    const token = input.code.trim();
    if ((!email && !phone) || !token) {
      throw new BadRequestException('Email or phone and OTP code are required.');
    }

    const body: Record<string, unknown> = email
      ? { email, token, type: 'email' }
      : { phone, token, type: 'sms' };

    const resp = await fetch(
      `${this.baseUrl(cfg.supabaseUrl)}/auth/v1/verify`,
      {
        method: 'POST',
        headers: this.anonHeaders(cfg.supabaseAnonKey),
        body: JSON.stringify(body),
      },
    );

    if (!resp.ok) {
      const msg = await this.readSupabaseError(resp);
      throw new UnauthorizedException(msg);
    }

    const data = (await resp.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      user?: SupabaseUserRecord;
    };

    if (!data.access_token || !data.refresh_token || !data.user?.id) {
      throw new UnauthorizedException('Invalid Supabase OTP response.');
    }

    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in ?? 3600,
      user: data.user,
    };
  }

  async refreshSession(refreshToken: string): Promise<SupabaseSessionResult> {
    const cfg = loadConfig();
    if (!this.isConfigured()) {
      throw new BadRequestException('Supabase Auth is not configured.');
    }
    const resp = await fetch(
      `${this.baseUrl(cfg.supabaseUrl)}/auth/v1/token?grant_type=refresh_token`,
      {
        method: 'POST',
        headers: this.anonHeaders(cfg.supabaseAnonKey),
        body: JSON.stringify({ refresh_token: refreshToken }),
      },
    );

    if (!resp.ok) {
      const msg = await this.readSupabaseError(resp);
      throw new UnauthorizedException(msg);
    }

    const data = (await resp.json()) as {
      access_token?: string;
      refresh_token?: string;
      expires_in?: number;
      user?: SupabaseUserRecord;
    };
    if (!data.access_token || !data.refresh_token || !data.user?.id) {
      throw new UnauthorizedException('Unable to refresh Supabase session.');
    }
    return {
      accessToken: data.access_token,
      refreshToken: data.refresh_token,
      expiresIn: data.expires_in ?? 3600,
      user: data.user,
    };
  }

  async logout(accessToken: string): Promise<{ loggedOut: boolean }> {
    const cfg = loadConfig();
    if (!this.isConfigured()) {
      return { loggedOut: true };
    }
    await fetch(`${this.baseUrl(cfg.supabaseUrl)}/auth/v1/logout`, {
      method: 'POST',
      headers: {
        ...this.anonHeaders(cfg.supabaseAnonKey),
        Authorization: `Bearer ${accessToken}`,
      },
    }).catch(() => undefined);
    return { loggedOut: true };
  }

  private baseUrl(url: string): string {
    return url.replace(/\/$/, '');
  }

  private anonHeaders(anonKey: string): Record<string, string> {
    return {
      apikey: anonKey,
      Authorization: `Bearer ${anonKey}`,
      'Content-Type': 'application/json',
    };
  }

  private async readSupabaseError(resp: Response): Promise<string> {
    try {
      const data = (await resp.json()) as {
        msg?: string;
        message?: string;
        error_description?: string;
        error?: string;
      };
      return (
        data.msg ||
        data.message ||
        data.error_description ||
        data.error ||
        `Supabase Auth error (${resp.status})`
      );
    } catch {
      if (resp.status >= 500) {
        throw new BadGatewayException('Supabase Auth upstream error.');
      }
      return `Supabase Auth error (${resp.status})`;
    }
  }
}
