import { Module } from '@nestjs/common';
import { GymController } from './gym.controller';
import { GymDeskController } from './gym-desk.controller';
import { GymService } from './gym.service';

@Module({
  controllers: [GymController,GymDeskController],
  providers: [GymService],
  exports: [GymService],
})
export class GymModule {}
