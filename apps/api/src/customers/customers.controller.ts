import {
  Body,
  Controller,
  Delete,
  Get,
  Param,
  Patch,
  Post,
  Put,
  UseGuards,
} from '@nestjs/common';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { CustomersService } from './customers.service';

@UseGuards(JwtAuthGuard)
@Controller('me')
export class CustomersController {
  constructor(private readonly customers: CustomersService) {}

  @Get('favourites')
  favourites(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.customers.favourites(user.userId);
  }

  @Put('favourites')
  saveFavourite(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() body: { businessId: string; saved: boolean },
  ) {
    return this.customers.saveFavourite(
      user.userId,
      body?.businessId,
      body?.saved,
    );
  }

  @Get('live')
  live(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.customers.live(user.userId);
  }
  @Patch('notifications/read')
  readInbox(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() body: { ids: string[] },
  ) {
    return this.customers.readInbox(user.userId, body?.ids);
  }

  @Get('account')
  getAccount(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.customers.getAccountSummary(user.userId);
  }

  @Post('dependents')
  addDependent(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body()
    body: {
      fullName: string;
      relationship?: string;
      dateOfBirth?: string;
      gender?: string;
    },
  ) {
    return this.customers.addDependent(user.userId, body);
  }

  @Patch('dependents')
  editDependent(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body()
    body: {
      id: string;
      fullName: string;
      relationship?: string;
      dateOfBirth?: string;
      gender?: string;
    },
  ) {
    return this.customers.addDependent(user.userId, body, body.id || 'invalid');
  }
  @Post('dependents/remove')
  removeDependent(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() body: { id: string },
  ) {
    return this.customers.removeDependent(user.userId, body.id);
  }

  @Get('notification-preferences')
  getNotificationPreferences(@CurrentUser() user: AuthenticatedPrincipal) {
    return this.customers.getNotificationPreferences(user.userId);
  }

  @Put('notification-preferences')
  setNotificationPreference(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() body: { channel: string; eventType: string; enabled: boolean },
  ) {
    return this.customers.setNotificationPreference(user.userId, body);
  }

  @Patch('notifications/:notificationId/read')
  markNotificationRead(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('notificationId') notificationId: string,
  ) {
    return this.customers.markNotificationRead(user.userId, notificationId);
  }

  @Post('push-devices')
  registerPushDevice(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body() body: { platform: 'web' | 'android' | 'ios'; token: string },
  ) {
    return this.customers.registerPushDevice(user.userId, body);
  }

  @Delete('push-devices/:token')
  unregisterPushDevice(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('token') token: string,
  ) {
    return this.customers.unregisterPushDevice(user.userId, token);
  }
}
