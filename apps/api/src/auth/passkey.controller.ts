import {
  BadRequestException,
  Body,
  Controller,
  Headers,
  Post,
  UnauthorizedException,
} from '@nestjs/common';
import {
  generateRegistrationOptions,
  generateAuthenticationOptions,
  verifyRegistrationResponse,
  verifyAuthenticationResponse,
  type RegistrationResponseJSON,
  type AuthenticationResponseJSON,
} from '@simplewebauthn/server';
import { DatabaseService } from '../database/database.service';
import { PortalSessions, secretMatches, trustedPortal } from './portal-session';
import { sha256Buffer } from './crypto.util';

@Controller('passkeys')
export class PasskeyController {
  constructor(
    private db: DatabaseService,
    private sessions: PortalSessions,
  ) {}

  @Post('begin')
  async begin(
    @Headers() h: Record<string, string>,
    @Body()
    body: {
      email: string;
      slug?: string;
      enroll?: boolean;
      activation?: string;
      bootstrap?: string;
    },
  ) {
    const origin = trustedPortal(h),
      admin = origin === process.env.ADMIN_ORIGIN;
    const email = (body.email || '').trim().toLowerCase();
    if (!email || email.length > 254)
      throw new BadRequestException('Enter an email address.');
    await this.sessions.limit('passkey:' + origin + ':' + email, 20, 10);
    const rpID = new URL(origin).hostname;
    return this.db.withServiceTransaction(async (c) => {
      const result = await c.query(
        admin
          ? "SELECT u.id,u.email,NULL::uuid business_id FROM users u JOIN platform_admins a ON a.user_id=u.id WHERE u.email=$1 AND u.status='active' AND a.role='super_admin'"
          : `SELECT u.id,u.email,b.id business_id,m.status FROM users u JOIN business_members m ON m.user_id=u.id JOIN businesses b ON b.id=m.business_id
         WHERE u.email=$1 AND u.status='active' AND (u.id=b.owner_user_id OR EXISTS(SELECT 1 FROM business_members owner WHERE owner.business_id=b.id AND owner.user_id=b.owner_user_id AND owner.status='active')) AND b.slug=$2 AND b.status='approved' AND b.deleted_at IS NULL AND m.status IN ('active','invited')`,
        admin ? [email] : [email, body.slug || ''],
      );
      const u = result.rows[0];
      if (!u)
        throw new UnauthorizedException(
          'Sign-in unavailable for these details.',
        );
      const keys = (
        await c.query(
          'SELECT id FROM portal_passkeys WHERE user_id=$1 AND origin=$2',
          [u.id, origin],
        )
      ).rows.map((k) => ({ id: k.id as string }));
      const inviteHash = body.activation ? sha256Buffer(body.activation) : null;
      let purpose = 'authenticate';
      let authorizingSession: Buffer | null = null;
      if (body.enroll) {
        purpose = 'register';
        if (admin) {
          if (keys.length === 0) {
            if (
              email !== process.env.ADMIN_BOOTSTRAP_EMAIL?.toLowerCase() ||
              !secretMatches(
                typeof body.bootstrap === 'string'
                  ? body.bootstrap.trim()
                  : undefined,
                process.env.ADMIN_BOOTSTRAP_SECRET,
              )
            )
              throw new UnauthorizedException(
                'Invalid first-time setup secret. Paste ADMIN_BOOTSTRAP_SECRET from your server .env file.',
              );
            purpose = 'bootstrap';
          } else {
            const token = (h.authorization || '').slice(7);
            const session = await this.sessions.resolve(token, origin);
            authorizingSession = sha256Buffer(token);
            if (
              session.scope !== 'admin' ||
              session.user_id !== u.id ||
              Date.now() - new Date(session.created_at).getTime() > 300000
            )
              throw new UnauthorizedException('Sign in again to add a key.');
          }
        } else {
          const token = (h.authorization || '').slice(7);
          const session = await this.sessions.resolve(token, origin);
          authorizingSession = sha256Buffer(token);
          if (
            session.user_id !== u.id ||
            !session.email_verified_at ||
            (session.scope === 'customer' &&
              (!session.verified_contact ||
                Date.now() - new Date(session.created_at).getTime() > 600000))
          )
            throw new UnauthorizedException('Verify the owner email first.');
          if (u.status === 'invited') {
            const invite = await c.query(
              'SELECT 1 FROM owner_activations a JOIN businesses b ON b.id=a.business_id WHERE a.business_id=$1 AND b.owner_user_id=$2 AND digest=$3 AND expires_at>now()',
              [u.business_id, u.id, inviteHash],
            );
            if (!invite.rowCount)
              throw new UnauthorizedException(
                'Activation link expired or already used.',
              );
            purpose = 'activate';
          } else if (
            keys.length &&
            (session.scope !== 'business' ||
              session.business_id !== u.business_id)
          )
            throw new UnauthorizedException(
              'Sign in with an enrolled key first.',
            );
        }
      } else if (!keys.length || (!admin && u.status !== 'active'))
        throw new UnauthorizedException(
          'Activate your workspace credentials first.',
        );
      const localHttp =
        process.env.NODE_ENV !== 'production' && origin.startsWith('http://');
      const uv = localHttp ? 'preferred' : 'required';
      const options = body.enroll
        ? await generateRegistrationOptions({
            rpName: 'Turno',
            rpID,
            userID: Buffer.from(u.id),
            userName: email,
            excludeCredentials: keys,
            authenticatorSelection: {
              userVerification: uv,
              residentKey: 'preferred',
            },
          })
        : await generateAuthenticationOptions({
            rpID,
            allowCredentials: keys,
            userVerification: uv,
          });
      const challenge = await c.query(
        'INSERT INTO portal_challenges(challenge,purpose,user_id,business_id,origin,invite_hash,authorizing_session) VALUES($1,$2,$3,$4,$5,$6,$7) RETURNING id',
        [
          options.challenge,
          purpose,
          u.id,
          u.business_id,
          origin,
          inviteHash,
          authorizingSession,
        ],
      );
      return { options, id: challenge.rows[0].id };
    });
  }

  @Post('finish')
  async finish(
    @Headers() h: Record<string, string>,
    @Body()
    body: {
      id: string;
      response: RegistrationResponseJSON | AuthenticationResponseJSON;
    },
  ) {
    const origin = trustedPortal(h),
      admin = origin === process.env.ADMIN_ORIGIN;
    if (!body.response?.id) throw new BadRequestException();
    const pending = await this.db.query(
      'DELETE FROM portal_challenges WHERE id=$1 AND origin=$2 AND expires_at>now() RETURNING *',
      [body.id, origin],
    );
    const ch = pending.rows[0];
    if (!ch) throw new UnauthorizedException('Start sign-in again.');
    const localHttp =
      process.env.NODE_ENV !== 'production' && origin.startsWith('http://');
    const expected = {
      expectedOrigin: origin,
      expectedRPID: new URL(origin).hostname,
      expectedChallenge: ch.challenge,
      requireUserVerification: !localHttp,
    };
    return this.db.withServiceTransaction(async (c) => {
      await c.query('SELECT id FROM users WHERE id=$1 FOR UPDATE', [
        ch.user_id,
      ]);
      if (ch.authorizing_session) {
        const authorized = await c.query(
          'SELECT 1 FROM portal_sessions WHERE digest=$1 AND expires_at>now() AND user_id=$2 AND origin=$3 FOR SHARE',
          [ch.authorizing_session, ch.user_id, origin],
        );
        if (!authorized.rowCount)
          throw new UnauthorizedException('Start enrollment again.');
      }
      if (ch.purpose === 'authenticate') {
        const k = (
          await c.query(
            'SELECT * FROM portal_passkeys WHERE id=$1 AND user_id=$2 AND origin=$3 FOR UPDATE',
            [body.response.id, ch.user_id, origin],
          )
        ).rows[0];
        if (!k) throw new UnauthorizedException();
        const v = await verifyAuthenticationResponse({
          ...expected,
          response: body.response as AuthenticationResponseJSON,
          credential: {
            id: k.id,
            publicKey: new Uint8Array(k.public_key),
            counter: Number(k.counter),
          },
        });
        if (!v.verified) throw new UnauthorizedException();
        await c.query('UPDATE portal_passkeys SET counter=$2 WHERE id=$1', [
          k.id,
          v.authenticationInfo.newCounter,
        ]);
      } else {
        if (
          ch.purpose === 'bootstrap' &&
          (
            await c.query(
              'SELECT 1 FROM portal_passkeys WHERE user_id=$1 AND origin=$2',
              [ch.user_id, origin],
            )
          ).rowCount
        )
          throw new UnauthorizedException();
        if (ch.purpose === 'activate') {
          const used = await c.query(
            'DELETE FROM owner_activations WHERE business_id=$1 AND digest=$2 AND expires_at>now() RETURNING business_id',
            [ch.business_id, ch.invite_hash],
          );
          if (!used.rowCount)
            throw new UnauthorizedException('Activation expired.');
          await c.query(
            "UPDATE business_members SET status='active',joined_at=now() WHERE business_id=$1 AND user_id=$2 AND status='invited'",
            [ch.business_id, ch.user_id],
          );
          await c.query(
            "INSERT INTO notifications(business_id,user_id,channel,event_type,related_type,related_id,status) VALUES($1,$2,'in_app','application.activated','business_application',$1,'sent')",
            [ch.business_id, ch.user_id],
          );
        }
        const v = await verifyRegistrationResponse({
          ...expected,
          response: body.response as RegistrationResponseJSON,
        });
        if (!v.verified || !v.registrationInfo)
          throw new UnauthorizedException();
        const k = v.registrationInfo.credential;
        await c.query('INSERT INTO portal_passkeys VALUES($1,$2,$3,$4,$5)', [
          k.id,
          ch.user_id,
          origin,
          Buffer.from(k.publicKey),
          k.counter,
        ]);
      }
      await c.query(
        'INSERT INTO audit_logs(actor_user_id,actor_kind,action,business_id) VALUES($1,$2,$3,$4)',
        [
          ch.user_id,
          admin ? 'super_admin' : 'user',
          'passkey.' + ch.purpose,
          ch.business_id,
        ],
      );
      return {
        token: await this.sessions.issue(
          c,
          ch.user_id,
          admin ? 'admin' : 'business',
          origin,
          ch.business_id,
        ),
      };
    });
  }
}
