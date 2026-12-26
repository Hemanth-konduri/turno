import {
  Body,
  Controller,
  Get,
  Param,
  Post,
  Query,
  UseGuards,
} from '@nestjs/common';
import type { AppointmentStatus } from '@turno/shared';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import { AppointmentsService } from './appointments.service';

@UseGuards(JwtAuthGuard)
@Controller()
export class AppointmentsController {
  constructor(private readonly appointments: AppointmentsService) {}

  @Post('appointments')
  book(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body()
    body: {
      businessId: string;
      branchId: string;
      providerId: string;
      serviceId?: string;
      serviceIds?: string[];
      resourceId?: string;
      startsAt: string;
      paymentMethod: 'online' | 'pay_at_location';
      dependentId?: string;
      reason?: string;
      intake?: Record<string, unknown>;
      idempotencyKey?: string;
    },
  ) {
    return this.appointments.bookAppointment(user.userId, body);
  }

  @Post('appointments/:appointmentId/cancel')
  cancelMine(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('appointmentId') appointmentId: string,
    @Body() body: { reason?: string },
  ) {
    return this.appointments.cancelByCustomer(
      user.userId,
      appointmentId,
      body.reason,
    );
  }

  @Post('appointments/:appointmentId/reschedule')
  rescheduleMine(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('appointmentId') appointmentId: string,
    @Body() body: { startsAt: string },
  ) {
    return this.appointments.rescheduleByCustomer(
      user.userId,
      appointmentId,
      body.startsAt,
    );
  }

  @Post('appointments/:appointmentId/review')
  submitReview(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('appointmentId') appointmentId: string,
    @Body() body: { rating: number; comment?: string },
  ) {
    return this.appointments.submitReview(
      user.userId,
      appointmentId,
      body.rating,
      body.comment,
    );
  }

  @Post('businesses/:businessId/appointments')
  createByStaff(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: {
      branchId: string;
      providerId: string;
      serviceId: string;
      startsAt: string;
      customerName: string;
      customerPhone: string;
      source?: 'reception' | 'phone';
      reason?: string;
      intake?: Record<string, unknown>;
    },
  ) {
    return this.appointments.createByStaff(user.userId, businessId, body);
  }

  @Get('businesses/:businessId/appointments')
  listForBusiness(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Query('branchId') branchId?: string,
    @Query('providerId') providerId?: string,
    @Query('status') status?: string,
    @Query('date') date?: string,
  ) {
    return this.appointments.listBusinessAppointments(user.userId, businessId, {
      branchId,
      providerId,
      status,
      date,
    });
  }

  @Post('businesses/:businessId/appointments/:appointmentId/transition')
  transitionByStaff(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Param('appointmentId') appointmentId: string,
    @Body() body: { status: AppointmentStatus; reason?: string; expectedStatus?: AppointmentStatus },
  ) {
    return this.appointments.transitionByStaff(
      user.userId,
      businessId,
      appointmentId,
      body.status,
      body.reason,
      body.expectedStatus,
    );
  }
}
