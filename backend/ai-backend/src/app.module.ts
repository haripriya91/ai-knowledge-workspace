import { ThrottlerModule, ThrottlerGuard } from '@nestjs/throttler';
import { APP_GUARD } from '@nestjs/core';
import { UrlSourcesModule } from './modules/url-sources/url-sources.module';
import { PublicCatalogueModule } from './modules/public-catalogue/public-catalogue.module';
import { Module } from '@nestjs/common';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { UserModule } from './modules/user/user.module';
import { AuthModule } from './modules/auth/auth.module';
import { PrismaModule } from './modules/prisma/prisma.module';
import { MailModule } from './modules/mail/mail.module';
import { WorkspaceModule } from './modules/workspace/workspace.module';
import { AssetModule } from './modules/asset/asset.module';
import { AiModule } from './modules/ai/ai.module';

@Module({
  imports: [
    ThrottlerModule.forRoot({
      throttlers: [{ ttl: 60000, limit: 120 }],
      errorMessage: 'Too many requests. Please wait before trying again.',
    }),
    UserModule,
    AuthModule,
    PrismaModule,
    MailModule,
    WorkspaceModule,
    AssetModule,
    AiModule,
    UrlSourcesModule,
    PublicCatalogueModule,
  ],
  controllers: [AppController],
  providers: [AppService, { provide: APP_GUARD, useClass: ThrottlerGuard }],
})
export class AppModule {}
