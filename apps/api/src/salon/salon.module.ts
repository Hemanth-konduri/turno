import { Module } from '@nestjs/common';
import { SalonController } from './salon.controller';
import { SchedulingModule } from '../scheduling/scheduling.module';
import { SalonDeskController } from './salon-desk.controller';
import { SalonService } from './salon.service';

@Module({
  imports: [SchedulingModule],
  controllers: [SalonController, SalonDeskController],
  providers: [SalonService],
  exports: [SalonService],
})
export class SalonModule {}
