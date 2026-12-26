import { Module } from '@nestjs/common';
import { GymModule } from '../gym/gym.module';
import { QueuesModule } from '../queues/queues.module';
import { JobsService } from './jobs.service';

@Module({
  imports: [QueuesModule, GymModule],
  providers: [JobsService],
  exports: [JobsService],
})
export class JobsModule {}
