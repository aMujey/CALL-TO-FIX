import { Injectable } from '@nestjs/common';
import { randomUUID } from 'node:crypto';
import { createReadStream } from 'node:fs';
import { mkdir, rm, stat, writeFile } from 'node:fs/promises';
import path from 'node:path';
import type { Readable } from 'node:stream';
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from '@aws-sdk/client-s3';
import { fileTypeFromBuffer } from 'file-type';
import { badRequest } from '../common/http.js';
import { config } from './config.js';

const IMAGE = new Set(['image/jpeg', 'image/png', 'image/webp', 'image/heic', 'image/heif']);
const VIDEO = new Set(['video/mp4', 'video/quicktime']);
const DOCUMENT = new Set(['application/pdf']);

export interface StoredFile {
  storageKey: string;
  mimeType: string;
  size: number;
  kind: 'PHOTO' | 'VIDEO' | 'DOCUMENT';
}

/**
 * Private file storage. Files are never served from a public URL: the API streams
 * them only after checking that the requester may see the record they belong to.
 * The real type is detected from file contents, not from the client-supplied name or MIME type.
 */
@Injectable()
export class StorageService {
  private s3?: S3Client;

  private get driver() {
    return config().STORAGE_DRIVER;
  }

  private client() {
    if (!this.s3) {
      const c = config();
      this.s3 = new S3Client({
        region: c.S3_REGION ?? 'auto',
        endpoint: c.S3_ENDPOINT,
        forcePathStyle: !!c.S3_ENDPOINT,
        credentials: c.S3_ACCESS_KEY_ID ? { accessKeyId: c.S3_ACCESS_KEY_ID, secretAccessKey: c.S3_SECRET_ACCESS_KEY ?? '' } : undefined,
      });
    }
    return this.s3;
  }

  async validate(buffer: Buffer, allow: ('PHOTO' | 'VIDEO' | 'DOCUMENT')[] = ['PHOTO', 'VIDEO']) {
    const detected = await fileTypeFromBuffer(buffer);
    const mime = detected?.mime ?? '';
    let kind: StoredFile['kind'] | null = null;
    if (IMAGE.has(mime)) kind = 'PHOTO';
    else if (VIDEO.has(mime)) kind = 'VIDEO';
    else if (DOCUMENT.has(mime)) kind = 'DOCUMENT';
    if (!kind || !allow.includes(kind)) throw badRequest('This file type is not allowed. Upload JPG, PNG, WEBP, HEIC photos or MP4/MOV videos.');
    const limitMb = kind === 'VIDEO' ? config().MAX_VIDEO_MB : config().MAX_IMAGE_MB;
    if (buffer.length > limitMb * 1024 * 1024) throw badRequest(`File is too large (max ${limitMb} MB).`);
    return { mime, kind, ext: detected!.ext };
  }

  async put(businessId: string, buffer: Buffer, allow?: ('PHOTO' | 'VIDEO' | 'DOCUMENT')[]): Promise<StoredFile> {
    const { mime, kind, ext } = await this.validate(buffer, allow);
    const now = new Date();
    const storageKey = `${businessId}/${now.getUTCFullYear()}/${String(now.getUTCMonth() + 1).padStart(2, '0')}/${randomUUID()}.${ext}`;
    if (this.driver === 's3') {
      await this.client().send(new PutObjectCommand({ Bucket: config().S3_BUCKET, Key: storageKey, Body: buffer, ContentType: mime }));
    } else {
      const full = this.localPath(storageKey);
      await mkdir(path.dirname(full), { recursive: true });
      await writeFile(full, buffer, { mode: 0o640 });
    }
    return { storageKey, mimeType: mime, size: buffer.length, kind };
  }

  async get(storageKey: string): Promise<Readable> {
    if (this.driver === 's3') {
      const r = await this.client().send(new GetObjectCommand({ Bucket: config().S3_BUCKET, Key: storageKey }));
      return r.Body as Readable;
    }
    const full = this.localPath(storageKey);
    await stat(full);
    return createReadStream(full);
  }

  async remove(storageKey: string) {
    if (this.driver === 's3') {
      await this.client().send(new DeleteObjectCommand({ Bucket: config().S3_BUCKET, Key: storageKey }));
    } else {
      await rm(this.localPath(storageKey), { force: true });
    }
  }

  private localPath(key: string) {
    const root = path.resolve(config().STORAGE_LOCAL_DIR);
    const full = path.resolve(root, key);
    if (!full.startsWith(root + path.sep)) throw badRequest('Invalid file path');
    return full;
  }
}
