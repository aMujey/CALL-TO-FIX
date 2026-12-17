import { Logger } from '@nestjs/common';
import { createApp } from './bootstrap.js';
import { config } from './core/config.js';

const app = await createApp();
// HOST lets a shared-hosting start script keep the API private (127.0.0.1).
await app.listen(config().PORT, process.env.HOST ?? '0.0.0.0');
new Logger('Bootstrap').log(`CALL TO FIX API listening on :${config().PORT}`);
