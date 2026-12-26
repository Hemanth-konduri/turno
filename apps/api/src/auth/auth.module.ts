import { Global, Module } from '@nestjs/common';
import { AuthController } from './auth.controller';
import { AuthService } from './auth.service';
import { SupabaseAuthService } from './supabase-auth.service';

import { PortalSessions } from './portal-session';
import { PasskeyController } from './passkey.controller';

@Global()
@Module({
  controllers: [AuthController, PasskeyController],
  providers: [SupabaseAuthService, AuthService, PortalSessions],
  exports: [SupabaseAuthService, AuthService, PortalSessions],
})
export class AuthModule {}
