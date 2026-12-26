import { Module } from '@nestjs/common';
import { CouponsModule } from '../coupons/coupons.module';
import { GymModule } from '../gym/gym.module';
import { PaymentsController } from './payments.controller';
import { PaymentsService } from './payments.service';

@Module({
  imports: [CouponsModule, GymModule],
  controllers: [PaymentsController],
  providers: [PaymentsService],
  exports: [PaymentsService],
})
export class PaymentsModule {}
