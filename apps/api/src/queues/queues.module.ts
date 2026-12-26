import { Module } from '@nestjs/common';
import { QueueGateway } from './queue.gateway';
import { QueuesController } from './queues.controller';
import { QueuesService } from './queues.service';
import { WaitlistAllocatorService } from './waitlist-allocator.service';

@Module({
  controllers: [QueuesController],
  providers: [QueueGateway, WaitlistAllocatorService, QueuesService],
  exports: [QueueGateway, WaitlistAllocatorService, QueuesService],
})
export class QueuesModule {}
