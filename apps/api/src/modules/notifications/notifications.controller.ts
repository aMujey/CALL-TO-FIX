import { Body, Controller, Get, HttpCode, Post, Query } from '@nestjs/common';
import { z } from 'zod';
import { paginationSchema, type Pagination } from '@ctf/shared';
import { CurrentUser, ZodPipe } from '../../common/http.js';
import type { RequestUser } from '../../common/request-user.js';
import { NotificationsService } from './notifications.service.js';

const markSchema = z.object({ ids: z.union([z.array(z.string().uuid()).max(100), z.literal('all')]) });

@Controller('notifications')
export class NotificationsController {
  constructor(private readonly notifications: NotificationsService) {}

  @Get()
  list(@CurrentUser() user: RequestUser, @Query(new ZodPipe(paginationSchema)) q: Pagination) {
    return this.notifications.listForUser(user.id, q.page, q.pageSize);
  }

  @HttpCode(200)
  @Post('read')
  async read(@CurrentUser() user: RequestUser, @Body(new ZodPipe(markSchema)) body: z.infer<typeof markSchema>) {
    await this.notifications.markRead(user.id, body.ids);
    return { ok: true };
  }
}
