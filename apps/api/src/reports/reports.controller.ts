import { Controller, Get, Req, Res } from '@nestjs/common';
import type { Response } from 'express';
import { Roles } from '../auth/decorators';
import { PrismaService } from '../prisma.service';

type AuthRequest = { user: { organizationId: string } };
type Data = Record<string, string | number | null | undefined>;

// Quote every cell, and stop spreadsheet apps from running a cell as a formula.
const cell = (v: unknown) => {
  let s = String(v ?? '');
  if (typeof v !== 'number' && /^[=+\-@\t\r]/.test(s)) s = `'${s}`;
  return `"${s.replace(/"/g, '""')}"`;
};

@Roles('ADMIN', 'MANAGER')
@Controller('reports')
export class ReportsController {
  constructor(private prisma: PrismaService) {}

  private documents({ user }: AuthRequest) {
    return this.prisma.document.findMany({
      where: { organizationId: user.organizationId },
      orderBy: { createdAt: 'asc' },
      select: { id: true, fileName: true, type: true, status: true, createdAt: true, verified: true },
    });
  }

  @Get()
  async report(@Req() req: AuthRequest) {
    const docs = await this.documents(req);
    const vendors = new Map<string, { vendor: string; currency: string; count: number; total: number }>();
    const invoices: Record<string, number> = {};
    // Money figures use approved records only, and never mix currencies.
    for (const doc of docs) {
      if (!doc.verified) continue;
      const data = doc.verified.data as Data;
      const vendor = String(data.vendor ?? data.merchant ?? 'Unknown');
      const currency = String(data.currency ?? '?').toUpperCase();
      const total = Number(data.total) || 0;
      const key = `${vendor.toLowerCase()}|${currency}`;
      const row = vendors.get(key) ?? { vendor, currency, count: 0, total: 0 };
      vendors.set(key, { ...row, count: row.count + 1, total: row.total + total });
      if (doc.type === 'INVOICE') invoices[currency] = (invoices[currency] ?? 0) + total;
    }
    const failed = docs.filter((d) => d.status === 'FAILED').length;
    const processed = docs.filter((d) => ['NEEDS_REVIEW', 'APPROVED', 'REJECTED'].includes(d.status)).length;
    return {
      successRate: processed + failed ? Math.round((processed / (processed + failed)) * 100) : null,
      processed, failed, invoices,
      vendors: [...vendors.values()].sort((a, b) => b.total - a.total),
      pending: docs.filter((d) => d.status === 'NEEDS_REVIEW').map((d) => ({ id: d.id, fileName: d.fileName, createdAt: d.createdAt })),
    };
  }

  @Get('export')
  async export(@Req() req: AuthRequest, @Res() res: Response) {
    const columns = ['fileName', 'type', 'number', 'date', 'vendor', 'currency', 'subtotal', 'tax', 'total', 'approvedAt'];
    const rows = (await this.documents(req)).flatMap((doc) => {
      if (!doc.verified) return [];
      const d = doc.verified.data as Data;
      return [[
        doc.fileName, doc.type, d.invoiceNumber ?? d.receiptNumber ?? d.poNumber,
        d.invoiceDate ?? d.transactionDate ?? d.orderDate, d.vendor ?? d.merchant,
        d.currency, d.subtotal, d.tax, d.total, doc.verified.approvedAt.toISOString(),
      ]];
    });
    res.set({ 'Content-Type': 'text/csv; charset=utf-8', 'Content-Disposition': 'attachment; filename="clariflow-verified.csv"' });
    res.send('\ufeff' + [columns, ...rows].map((r) => r.map(cell).join(',')).join('\r\n'));
  }
}
