import { Controller, Get, Req } from '@nestjs/common';
import { PrismaService } from '../prisma.service';

type AuthRequest = { user: { id: string; role: string; organizationId: string } };

@Controller('notifications')
export class NotificationsController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list(@Req() { user }: AuthRequest) {
    const reviewer = ['REVIEWER', 'ADMIN'].includes(user.role);
    const docs = await this.prisma.document.findMany({
      where: { organizationId: user.organizationId, ...(user.role === 'STAFF' && { uploadedById: user.id }) },
      select: { id: true, fileName: true, uploadedById: true },
    });
    const byId = new Map(docs.map((d) => [d.id, d]));
    const logs = await this.prisma.auditLog.findMany({
      where: { documentId: { in: [...byId.keys()] }, action: { in: ['document.ready', 'document.failed', 'document.approved', 'document.rejected'] } },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return logs
      .flatMap((log) => {
        const doc = byId.get(log.documentId!)!;
        const own = doc.uploadedById === user.id;
        const event = log.action.split('.')[1];
        const message =
          event === 'ready' ? (reviewer ? ((log.details as { attention?: boolean } | null)?.attention ? 'needs careful review: some values look doubtful' : 'needs your review') : own && 'was processed and is waiting for review')
          : event === 'failed' ? (own || user.role === 'ADMIN' || user.role === 'MANAGER') && 'failed to process'
          : own && log.userId !== user.id && `was ${event}`;
        return message ? [{ id: log.id, documentId: doc.id, text: `${doc.fileName} ${message}`, at: log.createdAt }] : [];
      })
      .slice(0, 15);
  }
}
