import { Module } from '@nestjs/common';
import { BusinessesController } from './businesses.controller';
import { ClinicController } from './clinic.controller';
import { BusinessesService } from './businesses.service';

@Module({
  controllers: [BusinessesController, ClinicController],
  providers: [BusinessesService],
  exports: [BusinessesService],
})
export class BusinessesModule {}
