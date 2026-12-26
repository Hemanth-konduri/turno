import {
  BadRequestException,
  Body,
  Controller,
  Get,
  Headers,
  Patch,
  Post,
  UnauthorizedException,
  UseGuards,
} from '@nestjs/common';
import { DatabaseService } from '../database/database.service';
import { AuthService } from './auth.service';
import { JwtAuthGuard } from './auth.guard';
import { PortalSessions, trustedPortal } from './portal-session';
import { hashPassword, sha256Buffer } from './crypto.util';
import { CurrentUser, AuthenticatedPrincipal } from './auth.types';

@Controller('auth')
export class AuthController {
  constructor(
    private auth: AuthService,
    private db: DatabaseService,
    private sessions: PortalSessions,
  ) {}

  private async attempts(
    headers: Record<string, string>,
    identifier: string,
    action: string,
  ) {
    const origin = trustedPortal(headers);
    if (origin === process.env.ADMIN_ORIGIN) throw new UnauthorizedException();
    if (
      typeof identifier !== 'string' ||
      !identifier ||
      identifier.length > 254
    )
      throw new BadRequestException('Enter a valid email or phone number.');
    await this.sessions.limit(
      action + ':source:' + (headers['x-turno-client-ip'] || 'direct'),
      120,
      15,
    );
    await this.sessions.limit(
      action + ':' + identifier.trim().toLowerCase(),
      action === 'send' ? 5 : 12,
      15,
    );
    return origin;
  }

  @Post('otp/send')
  async send(
    @Headers() h: Record<string, string>,
    @Body() body: { email?: string; phone?: string; createUser?: boolean },
  ) {
    await this.attempts(h, body.email || body.phone || '', 'send');
    if (!!body.email === !!body.phone)
      throw new BadRequestException('Provide one contact.');
    return this.auth.sendOtp(body);
  }

  @Post('otp/verify')
  async verify(
    @Headers() h: Record<string, string>,
    @Body()
    body: {
      email?: string;
      phone?: string;
      code: string;
      fullName?: string;
      password?: string;
    },
  ) {
    const origin = await this.attempts(
      h,
      body.email || body.phone || '',
      'verify',
    );
    if (
      body.fullName !== undefined &&
      (typeof body.fullName !== 'string' || body.fullName.length > 120)
    )
      throw new BadRequestException('Invalid name.');
    if (!!body.email === !!body.phone || !/^\d{6,10}$/.test(body.code))
      throw new BadRequestException('Enter your verification code.');
    if (
      body.password !== undefined &&
      (typeof body.password !== 'string' ||
        body.password.length < 12 ||
        body.password.length > 128)
    )
      throw new BadRequestException(
        'Use a password between 12 and 128 characters.',
      );
    const { user } = await this.auth.verifyOtpAndLogin(body);
    return this.db.withServiceTransaction(async (c) => {
      if (body.password) {
        await c.query(
          'INSERT INTO user_credentials(user_id,password_hash) VALUES($1,$2) ON CONFLICT(user_id) DO UPDATE SET password_hash=excluded.password_hash,updated_at=now()',
          [user.id, hashPassword(body.password)],
        );
        await c.query(
          "DELETE FROM portal_sessions WHERE user_id=$1 AND scope='customer'",
          [user.id],
        );
      }
      return {
        token: await this.sessions.issue(
          c,
          user.id,
          'customer',
          origin,
          null,
          !!body.email,
        ),
        user: { fullName: user.fullName, email: user.email },
      };
    });
  }

  @Post('login')
  async login(
    @Headers() h: Record<string, string>,
    @Body() body: { identifier: string; password: string },
  ) {
    const origin = await this.attempts(h, body.identifier || '', 'password');
    if (typeof body.password !== 'string' || body.password.length > 128)
      throw new UnauthorizedException();
    const { user } = await this.auth.login(body);
    return this.db.withServiceTransaction(async (c) => ({
      token: await this.sessions.issue(c, user.id, 'customer', origin),
      user: { fullName: user.fullName, email: user.email },
    }));
  }

  @Get('me')
  async me(@Headers() h: Record<string, string>) {
    const origin = trustedPortal(h);
    const s = await this.sessions.resolve(
      (h.authorization || '').slice(7),
      origin,
    );
    return {
      fullName: s.full_name,
      email: s.email,
      verified: !!s.email_verified_at,
      scope: s.scope,
      businessId: s.business_id,
    };
  }
  @Post('logout')
  async logout(@Headers() h: Record<string, string>) {
    const origin = trustedPortal(h);
    await this.db.query(
      'DELETE FROM portal_sessions WHERE digest=$1 AND origin=$2',
      [sha256Buffer((h.authorization || '').slice(7)), origin],
    );
    return { loggedOut: true };
  }
  @UseGuards(JwtAuthGuard)
  @Patch('me')
  profile(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() body: { fullName?: string; preferredLanguage?: string },
  ) {
    return this.auth.updateProfile(user.userId, body);
  }

  @UseGuards(JwtAuthGuard)
  @Post('invitations/accept')
  accept(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() body: { token: string },
  ) {
    return this.auth.acceptInvitation(user.userId, body.token);
  }
}
