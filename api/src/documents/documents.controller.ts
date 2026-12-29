import { BadRequestException, Controller, Get, NotFoundException, Param, Post, Req, Res, UploadedFile, UseInterceptors } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { createHash, randomUUID } from 'node:crypto';
import { mkdir, unlink, writeFile } from 'node:fs/promises';
import { extname, resolve } from 'node:path';
import { PrismaService } from '../prisma.service';

type AuthRequest = { user: { id: string; role: string; organizationId: string } };
const folder = resolve(process.cwd(), 'uploads');
// The type is decided by the file's first bytes, never by its name.
const types = [
  { ext: '.pdf', mime: 'application/pdf', magic: '25504446' },
  { ext: '.png', mime: 'image/png', magic: '89504e47' },
  { ext: '.jpg', mime: 'image/jpeg', magic: 'ffd8ff' },
];

@Controller('documents')
export class DocumentsController {
  constructor(private prisma: PrismaService) {}

  private visibleTo({ user }: AuthRequest) {
    return { organizationId: user.organizationId, ...(user.role === 'STAFF' && { uploadedById: user.id }) };
  }

  @Post()
  @UseInterceptors(FileInterceptor('file', { limits: { fileSize: 10 * 1024 * 1024, files: 1 } }))
  async upload(@UploadedFile() file: { buffer: Buffer; originalname: string } | undefined, @Req() req: AuthRequest) {
    if (!file) throw new BadRequestException('Choose a file to upload.');
    const type = types.find((t) => file.buffer.toString('hex', 0, 4).startsWith(t.magic));
    if (!type) throw new BadRequestException('Only PDF, JPG and PNG files are supported.');

    const fileHash = createHash('sha256').update(file.buffer).digest('hex');
    const duplicate = await this.prisma.document.findFirst({ where: { ...this.visibleTo(req), fileHash } });
    const storageKey = randomUUID() + type.ext;
    await mkdir(folder, { recursive: true });
    await writeFile(resolve(folder, storageKey), file.buffer);
    try {
      const doc = await this.prisma.document.create({
        data: {
          fileName: Buffer.from(file.originalname, 'latin1').toString('utf8'),
          storageKey, fileHash, organizationId: req.user.organizationId, uploadedById: req.user.id,
        },
      });
      await this.prisma.auditLog.create({ data: { userId: req.user.id, documentId: doc.id, action: 'document.uploaded' } });
      return { id: doc.id, duplicate: Boolean(duplicate) };
    } catch (error) {
      await unlink(resolve(folder, storageKey)).catch(() => {});
      throw error;
    }
  }

  @Get()
  list(@Req() req: AuthRequest) {
    return this.prisma.document.findMany({
      where: this.visibleTo(req),
      orderBy: { createdAt: 'desc' },
      take: 100,
      select: { id: true, fileName: true, status: true, createdAt: true, error: true, extractedText: true, type: true, extractions: { orderBy: { createdAt: 'desc' }, take: 1, select: { data: true } }, uploadedBy: { select: { email: true } } },
    });
  }

  @Post(':id/retry')
  async retry(@Param('id') id: string, @Req() req: AuthRequest) {
    const { count } = await this.prisma.document.updateMany({
      where: { ...this.visibleTo(req), id, status: 'FAILED' },
      data: { status: 'UPLOADED', error: null },
    });
    if (!count) throw new NotFoundException();
    return { ok: true };
  }

  @Get(':id/file')
  async file(@Param('id') id: string, @Req() req: AuthRequest, @Res() res: Response) {
    const doc = await this.prisma.document.findFirst({ where: { ...this.visibleTo(req), id } });
    if (!doc) throw new NotFoundException();
    const type = types.find((t) => t.ext === extname(doc.storageKey));
    res.set({
      'Content-Type': type?.mime ?? 'application/octet-stream',
      'Content-Disposition': `inline; filename*=UTF-8''${encodeURIComponent(doc.fileName)}`,
      'X-Content-Type-Options': 'nosniff',
    });
    res.sendFile(resolve(folder, doc.storageKey));
  }
}
