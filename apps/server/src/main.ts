import 'reflect-metadata';
import { NestFactory } from '@nestjs/core';
import type { NextFunction, Request, Response } from 'express';
import { AppModule } from './app.module.js';
import { getCorsOrigin } from './config/cors.js';

async function bootstrap(): Promise<void> {
  const app = await NestFactory.create(AppModule);

  const expressApp = app.getHttpAdapter().getInstance() as {
    disable?: (setting: string) => void;
    use?: (fn: (req: Request, res: Response, next: NextFunction) => void) => void;
  };
  expressApp.disable?.('x-powered-by');
  expressApp.use?.((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Permissions-Policy', 'camera=(), microphone=(), geolocation=()');
    next();
  });

  app.enableCors({
    origin: getCorsOrigin(),
    methods: ['GET', 'POST', 'OPTIONS'],
  });

  const host = process.env.HOST ?? '0.0.0.0';
  const port = Number(process.env.PORT ?? 3001);
  await app.listen(port, host);
  console.log(`Cardgames server listening on http://${host}:${port}`);
}

void bootstrap();
