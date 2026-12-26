import { StorageModule } from '../storage/storage.module';
import { Module } from '@nestjs/common';
import {
  PlatformController,
  PublicAnnouncementsController,
} from './platform.controller';
import { PlatformService } from './platform.service';

@Module({
  imports:[StorageModule],
  controllers: [PlatformController, PublicAnnouncementsController],
  providers: [PlatformService],
})
export class PlatformModule {}
