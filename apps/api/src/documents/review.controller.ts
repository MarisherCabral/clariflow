import { BadRequestException, Body, ConflictException, Controller, Delete, ForbiddenException, Get, NotFoundException, Param, Post, Req } from '@nestjs/common';
import type { Prisma } from '@prisma/client';
import { unlink } from 'node:fs/promises';
import { resolve } from 'node:path';
import { DocTypeName, documentTypes, Kind } from '../ai/document-types';
import { confidence, duplicateReason, validate } from '../ai/quality';
import { Roles } from '../auth/decorators';
import { PrismaService } from '../prisma.service';

type AuthRequest = { user: { id: string; role: string; organizationId: string } };

function clean(value: unknown, kind: Kind, name: string): unknown {
  if (kind === 'items') {
    if (!Array.isArray(value)) throw new BadRequestException(`${name} must be a list.`);
    return value.map((row: Record<string, unknown>, i) => ({
      description: clean(row?.description, 'text', `Item ${i + 1} description`),
      quantity: clean(row?.quantity, 'number', `Item ${i + 1} quantity`),
      unitPrice: clean(row?.unitPrice, 'number', `Item ${i + 1} unit price`),
      amount: clean(row?.amount, 'number', `Item ${i + 1} amount`),
    }));
  }
  const text = value === null || value === undefined ? '' : String(value).trim();
  if (!text) return null;
  if (kind === 'number') {
    const number = Number(text.replace(/,/g, ''));
    if (!Number.isFinite(number)) throw new BadRequestException(`${name} must be a number.`);
    return number;
  }
  if (kind === 'date') {
    const date = new Date(`${text}T00:00:00Z`);
    if (!/^\d{4}-\d{2}-\d{2}$/.test(text) || Number.isNaN(date.getTime()) || !date.toISOString().startsWith(text))
      throw new BadRequestException(`${name} must be a real date written as YYYY-MM-DD.`);
  }
  return text;
}

@Controller('documents')
export class ReviewController {
  constructor(private prisma: PrismaService) {}

  private async find(id: string, { user }: AuthRequest) {
    const doc = await this.prisma.document.findFirst({
      where: { id, organizationId: user.organizationId, ...(user.role === 'STAFF' && { uploadedById: user.id }) },
      include: { extractions: { orderBy: { createdAt: 'desc' }, take: 1 }, verified: true },
    });
    if (!doc) throw new NotFoundException();
    return doc;
  }

  @Get(':id')
  async detail(@Param('id') id: string, @Req() req: AuthRequest) {
    const doc = await this.find(id, req);
    const logs = await this.prisma.auditLog.findMany({ where: { documentId: id }, orderBy: { createdAt: 'asc' } });
    const users = await this.prisma.user.findMany({ where: { organizationId: req.user.organizationId }, select: { id: true, email: true } });
    const fields = (doc.extractions[0]?.data as { fields?: Record<string, unknown> } | undefined)?.fields ?? {};
    const current = (doc.verified?.data as Record<string, unknown> | undefined) ?? fields;
    const others = await this.prisma.document.findMany({
      where: {
        id: { not: id }, organizationId: req.user.organizationId, ...(req.user.role === 'STAFF' && { uploadedById: req.user.id }),
        OR: [{ fileHash: doc.fileHash }, ...(doc.type ? [{ type: doc.type }] : [])],
      },
      include: { extractions: { orderBy: { createdAt: 'desc' }, take: 1 }, verified: true },
    });
    const duplicates = others.flatMap((other) => {
      const data = (other.verified?.data ?? (other.extractions[0]?.data as { fields?: unknown } | undefined)?.fields ?? {}) as Record<string, unknown>;
      const reason = other.fileHash === doc.fileHash ? 'identical file' : duplicateReason(current, data);
      return reason ? [{ id: other.id, fileName: other.fileName, status: other.status, reason }] : [];
    });
    return {
      duplicates,
      problems: validate(current),
      confidence: doc.verified ? {} : confidence(fields, doc.extractedText ?? ''),
      fileName: doc.fileName,
      status: doc.status,
      type: doc.type,
      spec: doc.type ? documentTypes[doc.type as DocTypeName] : {},
      ai: doc.extractions[0]?.data ?? null,
      verified: doc.verified?.data ?? null,
      canReview: ['REVIEWER', 'ADMIN'].includes(req.user.role) && doc.status === 'NEEDS_REVIEW',
      history: logs.map((l) => ({ action: l.action, at: l.createdAt, by: users.find((u) => u.id === l.userId)?.email, details: l.details })),
    };
  }

  @Roles('REVIEWER', 'ADMIN')
  @Post(':id/approve')
  async approve(@Param('id') id: string, @Body() body: { data?: Record<string, unknown> }, @Req() req: AuthRequest) {
    const doc = await this.find(id, req);
    if (!doc.type) throw new ConflictException('This document has no AI results yet.');
    const data: Record<string, unknown> = {};
    for (const [name, kind] of Object.entries(documentTypes[doc.type as DocTypeName])) data[name] = clean(body?.data?.[name], kind, name);
    if (data.total === null) throw new BadRequestException('Enter the total before approving.');

    const ai = (doc.extractions[0]?.data as { fields?: Record<string, unknown> } | undefined)?.fields ?? {};
    const changes = Object.keys(data)
      .filter((name) => JSON.stringify(data[name]) !== JSON.stringify(clean(ai[name] ?? (name === 'lineItems' ? [] : null), documentTypes[doc.type as DocTypeName][name], name)))
      .map((field) => ({ field, from: ai[field] ?? null, to: data[field] }));

    await this.prisma.$transaction(async (tx) => {
      await this.close(tx, id, 'APPROVED');
      await tx.verifiedRecord.create({ data: { documentId: id, data: data as Prisma.InputJsonValue, approvedById: req.user.id } });
      await tx.auditLog.create({ data: { userId: req.user.id, documentId: id, action: 'document.approved', details: { changes } as Prisma.InputJsonValue } });
    });
    return { ok: true };
  }

  @Roles('REVIEWER', 'ADMIN')
  @Post(':id/reject')
  async reject(@Param('id') id: string, @Body() body: { reason?: unknown }, @Req() req: AuthRequest) {
    await this.find(id, req);
    const reason = typeof body?.reason === 'string' ? body.reason.trim().slice(0, 500) : '';
    if (!reason) throw new BadRequestException('Say why you are rejecting it.');
    await this.prisma.$transaction(async (tx) => {
      await this.close(tx, id, 'REJECTED');
      await tx.auditLog.create({ data: { userId: req.user.id, documentId: id, action: 'document.rejected', details: { reason } } });
    });
    return { ok: true };
  }

  // Only one decision can win, even if two people click at once.
  private async close(tx: Prisma.TransactionClient, id: string, status: 'APPROVED' | 'REJECTED') {
    const { count } = await tx.document.updateMany({ where: { id, status: 'NEEDS_REVIEW' }, data: { status } });
    if (!count) throw new ConflictException('This document is no longer waiting for review.');
  }

  /** Admins can delete anything; others only their own uploads that aren't approved. */
  @Delete(':id')
  async remove(@Param('id') id: string, @Req() req: AuthRequest) {
    const doc = await this.find(id, req);
    const own = doc.uploadedById === req.user.id && doc.status !== 'APPROVED';
    if (req.user.role !== 'ADMIN' && !own) throw new ForbiddenException('You can’t delete this document.');
    if (doc.status === 'PROCESSING') throw new ConflictException('Wait until processing finishes.');
    await this.prisma.$transaction([
      this.prisma.extraction.deleteMany({ where: { documentId: id } }),
      this.prisma.verifiedRecord.deleteMany({ where: { documentId: id } }),
      this.prisma.document.delete({ where: { id } }),
      this.prisma.auditLog.create({ data: { userId: req.user.id, documentId: id, action: 'document.deleted', details: { fileName: doc.fileName } } }),
    ]);
    await unlink(resolve(process.cwd(), 'uploads', doc.storageKey)).catch(() => {});
    return { ok: true };
  }
}
