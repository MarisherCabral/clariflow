import { Module } from '@nestjs/common';
import { APP_GUARD } from '@nestjs/core';
import { JwtModule } from '@nestjs/jwt';
import { AppController } from './app.controller';
import { AppService } from './app.service';
import { AuthController } from './auth/auth.controller';
import { AuthGuard } from './auth/auth.guard';
import { DocumentsController } from './documents/documents.controller';
import { NotificationsController } from './documents/notifications.controller';
import { ReviewController } from './documents/review.controller';
import { ReportsController } from './reports/reports.controller';
import { AuditController } from './audit/audit.controller';
import { ExtractionWorker } from './documents/extraction.worker';
import { PrismaService } from './prisma.service';

@Module({
  imports: [JwtModule.registerAsync({ useFactory: () => {
    if (!process.env.JWT_SECRET) throw new Error('JWT_SECRET is missing from .env. Run: node prisma/seed.mjs');
    return { secret: process.env.JWT_SECRET, signOptions: { expiresIn: '8h' } };
  } })],
  controllers: [AppController, AuthController, DocumentsController, ReviewController, NotificationsController, ReportsController, AuditController],
  providers: [AppService, PrismaService, ExtractionWorker, { provide: APP_GUARD, useClass: AuthGuard }],
})
export class AppModule {}
