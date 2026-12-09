import { Logger } from '@nestjs/common';
import { createApp } from './bootstrap.js';
import { config } from './core/config.js';

const app = await createApp();
await app.listen(config().PORT);
new Logger('Bootstrap').log(`CALL TO FIX API listening on :${config().PORT}`);
