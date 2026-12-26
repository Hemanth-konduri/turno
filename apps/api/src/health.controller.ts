import { Controller, Get } from '@nestjs/common';
import { DatabaseService } from './database/database.service';

@Controller('health')
export class HealthController {
  constructor(private readonly db: DatabaseService) {}

  @Get()
  async check() {
    let dbStatus = 'disconnected';
    try {
      await this.db.query('SELECT 1');
      dbStatus = 'connected';
    } catch {
      dbStatus = 'unavailable';
    }
    return {
      status: 'ok',
      service: 'turno-api',
      database: dbStatus,
      timestamp: new Date().toISOString(),
    };
  }
}
