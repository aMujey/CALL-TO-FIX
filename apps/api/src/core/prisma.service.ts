import { Injectable, OnModuleDestroy } from '@nestjs/common';
import { prismaAdapter } from './db.js';
import { PrismaClient } from '../generated/prisma/client.js';
import { config } from './config.js';

export type Tx = Omit<PrismaClient, '$connect' | '$disconnect' | '$on' | '$transaction' | '$extends'>;

@Injectable()
export class PrismaService extends PrismaClient implements OnModuleDestroy {
  constructor() {
    super({ adapter: prismaAdapter(config().DATABASE_URL) });
  }

  async onModuleDestroy() {
    await this.$disconnect();
  }
}
