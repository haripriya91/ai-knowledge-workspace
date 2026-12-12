import 'dotenv/config';
import type { NestExpressApplication } from '@nestjs/platform-express';
import { json } from 'express';
import { NestFactory } from '@nestjs/core';
import { AppModule } from './app.module';
import { ValidationPipe } from '@nestjs/common';

async function bootstrap() {
  const app = await NestFactory.create<NestExpressApplication>(AppModule);

  app.disable('x-powered-by');
  // Trust only explicitly configured proxy networks, never arbitrary forwarded headers.
  if (process.env.TRUST_PROXY)
    app.set(
      'trust proxy',
      process.env.TRUST_PROXY.split(',').map((value) => value.trim()),
    );
  app.use(json({ limit: '1mb' }));
  app.setGlobalPrefix('api');
  app.enableCors({
    origin: process.env.FRONTEND_URL || 'http://localhost:4200',
  });
  app.useGlobalPipes(new ValidationPipe({ transform: true, whitelist: true }));

  await app.listen(process.env.PORT ?? 3000, process.env.HOST || '127.0.0.1');
}
bootstrap().catch((error) => {
  console.error('Application failed to start:', error);
  process.exit(1);
});
