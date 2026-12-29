import { Injectable, Logger, OnModuleDestroy, OnModuleInit } from '@nestjs/common';
import { readFile } from 'node:fs/promises';
import { resolve } from 'node:path';
import { confidence, validate } from '../ai/quality';
import { AiError, extractFields, modelName } from '../ai/extract';
import { PrismaService } from '../prisma.service';

/** Uses the documents table as its queue. Run only one API instance with this worker. */
@Injectable()
export class ExtractionWorker implements OnModuleInit, OnModuleDestroy {
  private timer?: NodeJS.Timeout;
  private busy = false;
  private logger = new Logger(ExtractionWorker.name);

  constructor(private prisma: PrismaService) {}

  async onModuleInit() {
    // Recover documents interrupted by a restart.
    await this.prisma.document.updateMany({ where: { status: 'PROCESSING' }, data: { status: 'UPLOADED' } });
    this.timer = setInterval(() => void this.tick(), 2000);
  }

  onModuleDestroy() {
    clearInterval(this.timer);
  }

  private async tick() {
    if (this.busy) return;
    this.busy = true;
    try {
      const doc = await this.prisma.document.findFirst({
        where: { status: 'UPLOADED', extractedText: null },
        orderBy: { createdAt: 'asc' },
      });
      if (doc) await this.process(doc.id, doc.storageKey);
      else await this.analyse();
    } catch (error) {
      this.logger.warn(`Processing paused: ${(error as Error).message}`);
    } finally {
      this.busy = false;
    }
  }

  private log(documentId: string, action: string, details?: { attention: boolean }) {
    return this.prisma.auditLog.create({ data: { documentId, action, details } });
  }

  private async analyse() {
    const doc = await this.prisma.document.findFirst({
      where: { status: 'UPLOADED', extractedText: { not: null } },
      orderBy: { createdAt: 'asc' },
    });
    if (!doc?.extractedText) return;
    const set = (data: { status: 'UPLOADED' | 'PROCESSING' | 'FAILED'; error?: string }) =>
      this.prisma.document.update({ where: { id: doc.id }, data });
    await set({ status: 'PROCESSING' });
    try {
      const { type, fields, warnings } = await extractFields(doc.extractedText);
      await this.prisma.document.update({
        where: { id: doc.id },
        data: {
          type, status: 'NEEDS_REVIEW', error: null,
          extractions: { create: { model: modelName(), data: { fields, warnings } } },
        },
      });
      // Routing rule: everything is reviewed by a person; doubtful results are flagged.
      const doubtful = Object.values(confidence(fields, doc.extractedText)).includes('check') || validate(fields).length > 0;
      await this.log(doc.id, 'document.ready', { attention: doubtful });
    } catch (error) {
      if (error instanceof AiError) {
        await this.log(doc.id, 'document.failed');
        return set({ status: 'FAILED', error: error.message });
      }
      if ((error as Error).name === 'TimeoutError') {
        await this.log(doc.id, 'document.failed');
        return set({ status: 'FAILED', error: 'The AI took too long. Try a smaller model, then retry.' });
      }
      // Ollama isn't running: keep the document queued.
      await set({ status: 'UPLOADED' });
      throw error;
    }
  }

  private async process(id: string, storageKey: string) {
    const set = (data: { status: 'UPLOADED' | 'PROCESSING' | 'FAILED'; extractedText?: string; error?: string | null }) =>
      this.prisma.document.update({ where: { id }, data });
    await set({ status: 'PROCESSING' });
    const file = await readFile(resolve(process.cwd(), 'uploads', storageKey)).catch(() => null);
    if (!file) return set({ status: 'FAILED', error: 'The stored file is missing. Upload it again.' });
    try {
      const res = await fetch(`${process.env.PROCESSOR_URL ?? 'http://localhost:8000'}/extract`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/octet-stream' },
        body: new Uint8Array(file),
        signal: AbortSignal.timeout(120_000),
      });
      const body = (await res.json()) as { text?: string; detail?: string };
      if (res.ok && body.text) await set({ status: 'UPLOADED', extractedText: body.text, error: null });
      else {
        await this.log(id, 'document.failed');
        await set({ status: 'FAILED', error: typeof body.detail === 'string' ? body.detail : 'Text extraction failed.' });
      }
    } catch (error) {
      // The processor is off or slow: put the document back in the queue.
      await set({ status: 'UPLOADED' });
      throw error;
    }
  }
}
