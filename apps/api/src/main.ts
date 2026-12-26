import 'reflect-metadata';
import { trustedPortal } from './auth/portal-session';
import { requestScope } from './auth/request-scope';
import type { Request, Response, NextFunction } from 'express';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { ValidationPipe } from '@nestjs/common';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { loadConfig, loadEnvFileIfPresent } from './config/env';

async function bootstrap() {
  loadEnvFileIfPresent();
  const cfg = loadConfig();
  const app = await NestFactory.create<NestExpressApplication>(AppModule, {
    rawBody: true, // Required for Razorpay HMAC-SHA256 webhook verification
  });

  app.useBodyParser('json', { limit: '8500kb' });
  app.use((_req: Request, _res: Response, next: NextFunction) =>
    requestScope.run({}, next),
  );
  app.use((req: Request, res: Response, next: NextFunction) => {
    if (/^\/admin(?:\/|$)/i.test(req.path)) {
      try {
        if (trustedPortal(req.headers) !== process.env.ADMIN_ORIGIN) {
          res.sendStatus(404);
          return;
        }
      } catch {
        res.sendStatus(404);
        return;
      }
    }
    next();
  });
  app.enableCors({
    origin: [cfg.webUrl, 'http://localhost:3000'],
    credentials: true,
  });

  app.useGlobalPipes(
    new ValidationPipe({
      whitelist: true,
      transform: true,
    }),
  );

  const bindAddress =
    process.env.API_BIND_ADDRESS ||
    (process.env.RENDER ||
    process.env.RAILWAY_ENVIRONMENT ||
    process.env.FLY_APP_NAME
      ? '0.0.0.0'
      : '127.0.0.1');

  await app.listen(cfg.port, bindAddress);
  console.log(`Turno NestJS API listening on http://${bindAddress}:${cfg.port}`);
}

void bootstrap();
