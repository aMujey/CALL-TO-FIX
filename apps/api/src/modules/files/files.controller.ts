import { Controller, Get, Module, Param, ParseUUIDPipe, Post, Res, UploadedFile, UseInterceptors, Body } from '@nestjs/common';
import { FileInterceptor } from '@nestjs/platform-express';
import type { Response } from 'express';
import { memoryStorage } from 'multer';
import { z } from 'zod';
import { badRequest, CurrentUser, notFound, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { config } from '../../core/config.js';
import { PrismaService } from '../../core/prisma.service.js';
import { StorageService } from '../../core/storage.service.js';

const uploadSchema = z.object({ context: z.string().max(40).optional() });

/**
 * Upload first, then link: the client uploads a file and gets an id, then passes
 * the id when saving the equipment / request / job record. Unlinked files are
 * only visible to their uploader.
 */
@Controller('files')
export class FilesController {
  constructor(
    private readonly prisma: PrismaService,
    private readonly storage: StorageService,
  ) {}

  @Post()
  @UseInterceptors(FileInterceptor('file', { storage: memoryStorage(), limits: { fileSize: 52 * 1024 * 1024, files: 1 } }))
  async upload(
    @CurrentUser() user: RequestUser,
    @UploadedFile() file: Express.Multer.File | undefined,
    @Body(new ZodPipe(uploadSchema)) body: z.infer<typeof uploadSchema>,
  ) {
    if (!file) throw badRequest('No file received');
    const stored = await this.storage.put(user.businessId, file.buffer);
    const att = await this.prisma.attachment.create({
      data: {
        businessId: user.businessId,
        kind: stored.kind,
        storageKey: stored.storageKey,
        fileName: file.originalname.replace(/[^\w.\- ]/g, '_').slice(0, 120) || 'upload',
        mimeType: stored.mimeType,
        size: stored.size,
        context: body.context ?? null,
        uploadedById: user.id,
      },
      select: { id: true, fileName: true, kind: true, mimeType: true, size: true },
    });
    return att;
  }

  @Get(':id')
  async download(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const att = await this.prisma.attachment.findFirst({ where: { id, businessId: user.businessId } });
    if (!att || !(await this.canView(user, att))) throw notFound('File');
    const stream = await this.storage.get(att.storageKey);
    res.setHeader('Content-Type', att.mimeType);
    res.setHeader('Content-Disposition', `inline; filename="${att.fileName}"`);
    res.setHeader('Cache-Control', 'private, max-age=86400');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    stream.pipe(res);
  }

  private async canView(
    user: RequestUser,
    att: { uploadedById: string; equipmentId: string | null; serviceRequestId: string | null; jobCardId: string | null; inspectionId: string | null },
  ) {
    if (att.uploadedById === user.id) return true;
    if (user.kind === 'CUSTOMER') {
      const cid = user.customerId ?? '';
      if (att.equipmentId && (await this.prisma.equipment.count({ where: { id: att.equipmentId, customerId: cid } }))) return true;
      if (att.serviceRequestId && (await this.prisma.serviceRequest.count({ where: { id: att.serviceRequestId, customerId: cid } }))) return true;
      if (att.jobCardId && (await this.prisma.jobCard.count({ where: { id: att.jobCardId, customerId: cid } }))) return true;
      return false;
    }
    const p = user.permissions;
    if (p.has('jobs.read') || p.has('equipment.read') || p.has('requests.read')) return true;
    if (user.technicianId) {
      const onMyJob = { assignments: { some: { technicianId: user.technicianId, removedAt: null } } };
      if (att.jobCardId && (await this.prisma.jobCard.count({ where: { id: att.jobCardId, ...onMyJob } }))) return true;
      if (att.equipmentId && (await this.prisma.jobCard.count({ where: { equipmentId: att.equipmentId, ...onMyJob } }))) return true;
      if (att.serviceRequestId && (await this.prisma.jobCard.count({ where: { serviceRequestId: att.serviceRequestId, ...onMyJob } }))) return true;
      if (att.inspectionId && (await this.prisma.inspection.count({ where: { id: att.inspectionId, jobCard: onMyJob } }))) return true;
    }
    return false;
  }
}

@Module({ controllers: [FilesController] })
export class FilesModule {}

export const uploadLimitsMb = () => ({ image: config().MAX_IMAGE_MB, video: config().MAX_VIDEO_MB });
