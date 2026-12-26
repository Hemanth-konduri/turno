import { Module } from '@nestjs/common';
import { AppointmentsModule } from './appointments/appointments.module';
import { AuthModule } from './auth/auth.module';
import { BusinessesModule } from './businesses/businesses.module';
import { CouponsModule } from './coupons/coupons.module';
import { CustomersModule } from './customers/customers.module';
import { DatabaseModule } from './database/database.module';
import { DomainsModule } from './domains/domains.module';
import { GymModule } from './gym/gym.module';
import { HealthController } from './health.controller';
import { JobsModule } from './jobs/jobs.module';
import { PaymentsModule } from './payments/payments.module';
import { PlatformModule } from './platform/platform.module';
import { QueuesModule } from './queues/queues.module';
import { RbacModule } from './rbac/rbac.module';
import { SalonModule } from './salon/salon.module';
import { SchedulingModule } from './scheduling/scheduling.module';
import { StorageModule } from './storage/storage.module';
import { SupportModule } from './support/support.module';

@Module({
  imports: [
    DatabaseModule,
    AuthModule,
    RbacModule,
    PlatformModule,
    BusinessesModule,
    DomainsModule,
    StorageModule,
    SupportModule,
    CustomersModule,
    SchedulingModule,
    QueuesModule,
    AppointmentsModule,
    CouponsModule,
    GymModule,
    PaymentsModule,
    SalonModule,
    JobsModule,
  ],
  controllers: [HealthController],
})
export class AppModule {}
