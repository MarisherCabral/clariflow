import { Controller, Get, Req } from '@nestjs/common';
import { Roles } from '../auth/decorators';
import { PrismaService } from '../prisma.service';

@Roles('ADMIN')
@Controller('audit')
export class AuditController {
  constructor(private prisma: PrismaService) {}

  @Get()
  async list(@Req() { user }: { user: { organizationId: string } }) {
    const { organizationId } = user;
    const users = await this.prisma.user.findMany({ where: { organizationId }, select: { id: true, email: true } });
    const docs = await this.prisma.document.findMany({ where: { organizationId }, select: { id: true, fileName: true } });
    // Deleted documents have no row left, so also match on who acted.
    const logs = await this.prisma.auditLog.findMany({
      where: { OR: [{ documentId: { in: docs.map((d) => d.id) } }, { userId: { in: users.map((u) => u.id) } }] },
      orderBy: { createdAt: 'desc' },
      take: 200,
    });
    return logs.map((log) => ({
      id: log.id,
      at: log.createdAt,
      action: log.action.replace('document.', ''),
      by: users.find((u) => u.id === log.userId)?.email ?? 'system',
      documentId: docs.some((d) => d.id === log.documentId) ? log.documentId : null,
      fileName: docs.find((d) => d.id === log.documentId)?.fileName ?? (log.details as { fileName?: string } | null)?.fileName ?? 'deleted document',
    }));
  }
}
