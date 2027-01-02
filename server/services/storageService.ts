import { AsyncLocalStorage } from 'node:async_hooks';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  DeleteObjectCommand,
  GetObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';
import { getSignedUrl } from '@aws-sdk/s3-request-presigner';
import { signFileToken } from '../utils/crypto';

export interface WorkerR2Bucket {
  put(
    key: string,
    value: ArrayBuffer | ArrayBufferView | string,
    options?: { httpMetadata?: { contentType?: string } },
  ): Promise<unknown>;
  get(key: string): Promise<{ arrayBuffer(): Promise<ArrayBuffer> } | null>;
  delete(key: string): Promise<void>;
}

const workerR2Storage = new AsyncLocalStorage<WorkerR2Bucket>();
let latestWorkerR2: WorkerR2Bucket | undefined;

export function runWithWorkerR2<T>(
  bucket: WorkerR2Bucket,
  fn: () => Promise<T>,
): Promise<T> {
  latestWorkerR2 = bucket;
  return workerR2Storage.run(bucket, fn);
}

function getWorkerR2(): WorkerR2Bucket | undefined {
  return workerR2Storage.getStore() ?? latestWorkerR2;
}

const LOCAL_STORAGE_ROOT = path.resolve(process.cwd(), 'storage');

function getS3Config() {
  const endpoint = process.env.STORAGE_ENDPOINT?.trim();
  const bucket = process.env.STORAGE_BUCKET?.trim();
  const accessKeyId = process.env.STORAGE_ACCESS_KEY?.trim();
  const secretAccessKey = process.env.STORAGE_SECRET_KEY?.trim();
  const region = process.env.STORAGE_REGION?.trim() || 'auto';

  if (endpoint && bucket && accessKeyId && secretAccessKey) {
    return { endpoint, bucket, accessKeyId, secretAccessKey, region };
  }
  return null;
}

function createS3Client() {
  const cfg = getS3Config();
  if (!cfg) return null;
  return {
    client: new S3Client({
      region: cfg.region,
      endpoint: cfg.endpoint,
      forcePathStyle: true,
      credentials: {
        accessKeyId: cfg.accessKeyId,
        secretAccessKey: cfg.secretAccessKey,
      },
    }),
    bucket: cfg.bucket,
  };
}

/**
 * Validates file signature (magic bytes) to prevent spoofed MIME extensions.
 */
export function validateMagicBytes(
  buffer: Buffer,
  mimeType: string,
): boolean {
  if (buffer.length < 4) return false;

  if (mimeType === 'image/jpeg' || mimeType === 'image/jpg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.length >= 12 &&
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  if (mimeType === 'application/pdf') {
    return buffer.subarray(0, 4).toString('ascii') === '%PDF';
  }
  return false;
}

export async function storePrivateObject(params: {
  userId: string;
  kind:
    | 'PHOTO'
    | 'ID_FRONT'
    | 'ID_BACK'
    | 'HALL_PHOTO'
    | 'QR_CODE'
    | 'PAYMENT_PROOF';
  buffer: Buffer;
  mimeType: string;
  extension: string;
}): Promise<string> {
  const randomId = crypto.randomUUID();
  const folder =
    params.kind === 'HALL_PHOTO'
      ? `halls/${params.userId}`
      : params.kind === 'QR_CODE'
        ? 'settings'
        : `students/${params.userId}`;
  const storageKey = `${folder}/${params.kind.toLowerCase()}-${randomId}.${params.extension}`;

  const r2 = getWorkerR2();
  if (r2) {
    await r2.put(storageKey, params.buffer, {
      httpMetadata: { contentType: params.mimeType },
    });
    return storageKey;
  }

  const s3 = createS3Client();
  if (s3) {
    await s3.client.send(
      new PutObjectCommand({
        Bucket: s3.bucket,
        Key: storageKey,
        Body: params.buffer,
        ContentType: params.mimeType,
        ServerSideEncryption: 'AES256',
      }),
    );
    return storageKey;
  }

  // Private local disk storage outside public/ for local development
  const targetPath = path.resolve(LOCAL_STORAGE_ROOT, storageKey);
  await fs.mkdir(path.dirname(targetPath), { recursive: true });
  await fs.writeFile(targetPath, params.buffer);
  return storageKey;
}

export async function getSignedObjectUrl(
  storageKey: string,
  mimeType: string,
  ttlSeconds = 300,
): Promise<string> {
  const r2 = getWorkerR2();
  if (r2) {
    const token = signFileToken({ storageKey, mimeType }, ttlSeconds);
    return `/api/files/${token}`;
  }

  const s3 = createS3Client();
  if (s3) {
    const command = new GetObjectCommand({
      Bucket: s3.bucket,
      Key: storageKey,
      ResponseContentType: mimeType,
    });
    return getSignedUrl(s3.client, command, { expiresIn: ttlSeconds });
  }

  const token = signFileToken({ storageKey, mimeType }, ttlSeconds);
  return `/api/files/${token}`;
}

export async function readLocalPrivateObject(
  storageKey: string,
): Promise<Buffer> {
  const safePath = path.resolve(LOCAL_STORAGE_ROOT, storageKey);
  if (!safePath.startsWith(LOCAL_STORAGE_ROOT)) {
    throw new Error('Invalid storage path.');
  }
  return fs.readFile(safePath);
}

export async function readPrivateObjectBuffer(
  storageKey: string,
): Promise<Buffer> {
  const r2 = getWorkerR2();
  if (r2) {
    const obj = await r2.get(storageKey);
    if (!obj) {
      throw new Error('Object not found in R2 storage.');
    }
    return Buffer.from(await obj.arrayBuffer());
  }

  const s3 = createS3Client();
  if (s3) {
    const response = await s3.client.send(
      new GetObjectCommand({
        Bucket: s3.bucket,
        Key: storageKey,
      }),
    );
    if (!response.Body) {
      throw new Error('Empty object stream.');
    }
    const bytes = await response.Body.transformToByteArray();
    return Buffer.from(bytes);
  }

  return readLocalPrivateObject(storageKey);
}

export async function deletePrivateObject(storageKey: string): Promise<void> {
  const r2 = getWorkerR2();
  if (r2) {
    await r2.delete(storageKey);
    return;
  }

  const s3 = createS3Client();
  if (s3) {
    await s3.client.send(
      new DeleteObjectCommand({
        Bucket: s3.bucket,
        Key: storageKey,
      }),
    );
    return;
  }

  const safePath = path.resolve(LOCAL_STORAGE_ROOT, storageKey);
  if (safePath.startsWith(LOCAL_STORAGE_ROOT)) {
    await fs.rm(safePath, { force: true });
  }
}
