import { Body, Controller, Delete, Get, HttpCode, Param, ParseUUIDPipe, Post, Put, Query, Res } from '@nestjs/common';
import type { Response } from 'express';
import { z } from 'zod';
import { equipmentSchema, paginationSchema, type EquipmentInput } from '@ctf/shared';
import { CurrentUser, forbidden, validationError, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { PrismaService } from '../../core/prisma.service.js';
import { EquipmentService } from './equipment.service.js';

const createSchema = equipmentSchema.extend({
  customerId: z.string().uuid().optional(),
  photoIds: z.array(z.string().uuid()).max(10).optional().default([]),
});
const listSchema = paginationSchema.extend({
  customerId: z.string().uuid().optional(),
  categoryId: z.string().uuid().optional(),
  includeArchived: z.enum(['true', 'false']).transform((v) => v === 'true').optional(),
});

@Controller('equipment')
export class EquipmentController {
  constructor(
    private readonly equipment: EquipmentService,
    private readonly prisma: PrismaService,
  ) {}

  @Post()
  async create(@CurrentUser() user: RequestUser, @Body(new ZodPipe(createSchema)) body: z.infer<typeof createSchema>) {
    let customerId: string;
    if (user.kind === 'CUSTOMER') customerId = user.customerId!;
    else {
      if (!user.permissions.has('equipment.write')) throw forbidden();
      if (!body.customerId) throw validationError({ customerId: 'Select the customer' });
      const c = await this.prisma.customer.findFirst({ where: { id: body.customerId, businessId: user.businessId } });
      if (!c) throw validationError({ customerId: 'Customer not found' });
      customerId = c.id;
    }
    const { photoIds, customerId: _ignored, ...input } = body;
    return this.equipment.create(user, customerId, input as EquipmentInput, photoIds);
  }

  @Get()
  list(@CurrentUser() user: RequestUser, @Query(new ZodPipe(listSchema)) q: z.infer<typeof listSchema>) {
    return this.equipment.list(user, q);
  }

  @Get('qr/:token')
  resolve(@CurrentUser() user: RequestUser, @Param('token') token: string) {
    return this.equipment.resolveQr(user, token.slice(0, 64));
  }

  @Get(':id')
  get(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    return this.equipment.get(user, id);
  }

  @Put(':id')
  update(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Body(new ZodPipe(equipmentSchema)) body: EquipmentInput) {
    return this.equipment.update(user, id, body);
  }

  @Delete(':id')
  @HttpCode(200)
  async archive(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string) {
    await this.equipment.archive(user, id);
    return { ok: true };
  }

  @Get(':id/qr.png')
  async qr(@CurrentUser() user: RequestUser, @Param('id', ParseUUIDPipe) id: string, @Res() res: Response) {
    const png = await this.equipment.qrPng(user, id);
    res.setHeader('Content-Type', 'image/png');
    res.setHeader('Cache-Control', 'private, max-age=3600');
    res.send(png);
  }
}
