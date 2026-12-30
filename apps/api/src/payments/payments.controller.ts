import {
  Body,
  Controller,
  Get,
  Headers,
  Param,
  Post,
  Req,
  UseGuards,
} from '@nestjs/common';
import type { Request } from 'express';
import { JwtAuthGuard } from '../auth/auth.guard';
import { AuthenticatedPrincipal, CurrentUser } from '../auth/auth.types';
import {
  PaymentsService,
  type RazorpayWebhookPayload,
} from './payments.service';

interface RawBodyRequest extends Request {
  rawBody?: Buffer;
}

@Controller()
export class PaymentsController {
  constructor(private readonly payments: PaymentsService) {}

  @UseGuards(JwtAuthGuard)
  @Get('businesses/:businessId/billing')
  platformBilling(@CurrentUser() user: AuthenticatedPrincipal, @Param('businessId') id: string) {
    return this.payments.platformBilling(user.userId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('businesses/:businessId/billing/checkout')
  createPlatformOrder(@CurrentUser() user: AuthenticatedPrincipal, @Param('businessId') id: string, @Body() body: { planCode: string }) {
    return this.payments.createPlatformOrder(user.userId, id, body.planCode);
  }

  @UseGuards(JwtAuthGuard)
  @Post('payments/orders/appointment')
  createAppointmentOrder(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body()
    body: {
      appointmentId: string;
      idempotencyKey?: string;
      couponCode?: string;
    },
  ) {
    return this.payments.createAppointmentOrder(
      user.userId,
      body.appointmentId,
      body.idempotencyKey,
      body.couponCode,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Post('payments/orders/membership')
  createMembershipOrder(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Body()
    body: {
      membershipId: string;
      idempotencyKey?: string;
      couponCode?: string;
    },
  ) {
    return this.payments.createMembershipOrder(
      user.userId,
      body.membershipId,
      body.idempotencyKey,
      body.couponCode,
    );
  }

  @UseGuards(JwtAuthGuard)
  @Get('payments/orders/:orderId/status')
  orderStatus(@CurrentUser() user: AuthenticatedPrincipal, @Param('orderId') id: string) {
    return this.payments.customerOrderStatus(user.userId, id);
  }

  @UseGuards(JwtAuthGuard)
  @Post('payments/orders/:orderId/confirm')
  confirmCustomerPayment(@CurrentUser() user: AuthenticatedPrincipal, @Param('orderId') id: string, @Body() body: { paymentId: string }) {
    return this.payments.confirmCustomerPayment(user.userId,id,body?.paymentId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('payments/orders/:orderId/simulate-capture')
  devSimulateCapture(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('orderId') orderId: string,
  ) {
    return this.payments.devSimulateCapture(user.userId, orderId);
  }

  @UseGuards(JwtAuthGuard)
  @Get('businesses/:businessId/payments')
  listBusinessPayments(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
  ) {
    return this.payments.listBusinessPayments(user.userId, businessId);
  }

  @UseGuards(JwtAuthGuard)
  @Post('businesses/:businessId/refunds')
  createRefund(
    @CurrentUser() user: AuthenticatedPrincipal,
    @Param('businessId') businessId: string,
    @Body()
    body: { paymentOrderId: string; amountMinor?: number; reason?: string },
  ) {
    return this.payments.createRefund(user.userId, businessId, body);
  }

  @Post('webhooks/razorpay')
  handleWebhook(
    @Req() req: RawBodyRequest,
    @Headers('x-razorpay-signature') signature: string | undefined,
    @Headers('x-razorpay-event-id') eventId: string | undefined,
    @Body() body: RazorpayWebhookPayload,
  ) {
    return this.payments.handleRazorpayWebhook(req.rawBody, signature, eventId, body);
  }
}
