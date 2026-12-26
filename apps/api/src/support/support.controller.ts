import {
  Body,
  Controller,
  Get,
  Param,
  Patch,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type {
  SupportTicketPriority,
  SupportTicketStatus,
} from '@turno/shared';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { RequirePlatformAdmin } from '../rbac/rbac.decorators';
import { PermissionsGuard } from '../rbac/rbac.guard';
import { SupportService } from './support.service';

@UseGuards(JwtAuthGuard)
@Controller()
export class SupportController {
  constructor(private readonly support: SupportService) {}

  @Post('support/tickets')
  createTicket(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body()
    body: {
      businessId?: string;
      category: string;
      subject: string;
      body: string;
      priority?: SupportTicketPriority;
    },
  ) {
    return this.support.createTicket(user.userId, body);
  }

  @Get('support/tickets')
  listTickets(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Query('businessId') businessId?: string,
  ) {
    return this.support.listUserTickets(user.userId, businessId);
  }

  @Get('support/tickets/:ticketId')
  getTicket(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('ticketId') ticketId: string,
  ) {
    return this.support.getTicketThread(user.userId, ticketId);
  }

  @Post('support/tickets/:ticketId/messages')
  addMessage(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('ticketId') ticketId: string,
    @Body() body: { body: string },
  ) {
    return this.support.addMessage(user.userId, ticketId, body.body);
  }

  @UseGuards(PermissionsGuard)
  @RequirePlatformAdmin()
  @Get('admin/support/tickets')
  adminList(
    @Query('status') status?: string,
    @Query('priority') priority?: string,
    @Query('category') category?: string,
  ) {
    return this.support.adminListTickets({ status, priority, category });
  }

  @UseGuards(PermissionsGuard)
  @RequirePlatformAdmin()
  @Patch('admin/support/tickets/:ticketId')
  adminUpdate(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('ticketId') ticketId: string,
    @Body()
    body: {
      status?: SupportTicketStatus;
      priority?: SupportTicketPriority;
      assignedTo?: string | null;
    },
  ) {
    return this.support.adminUpdateTicket(user.userId, ticketId, body);
  }
}
