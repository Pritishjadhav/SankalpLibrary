import 'dotenv/config';
import fs from 'node:fs/promises';
import path from 'node:path';
import {
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from '@aws-sdk/client-s3';

const LOCAL_STORAGE_ROOT = path.resolve(process.cwd(), 'storage');
const isDryRun = process.argv.includes('--dry-run');

function getContentType(filePath) {
  const ext = path.extname(filePath).toLowerCase();
  switch (ext) {
    case '.jpg':
    case '.jpeg':
      return 'image/jpeg';
    case '.png':
      return 'image/png';
    case '.webp':
      return 'image/webp';
    case '.pdf':
      return 'application/pdf';
    default:
      return 'application/octet-stream';
  }
}

async function walkFiles(dir) {
  const entries = await fs.readdir(dir, { withFileTypes: true });
  const files = [];
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      files.push(...(await walkFiles(fullPath)));
    } else if (entry.isFile() && !entry.name.startsWith('.')) {
      files.push(fullPath);
    }
  }
  return files;
}

async function run() {
  const endpoint = process.env.STORAGE_ENDPOINT?.trim();
  const bucket = process.env.STORAGE_BUCKET?.trim();
  const accessKeyId = process.env.STORAGE_ACCESS_KEY?.trim();
  const secretAccessKey = process.env.STORAGE_SECRET_KEY?.trim();

  if (!isDryRun && (!endpoint || !bucket || !accessKeyId || !secretAccessKey)) {
    throw new Error(
      'Missing R2 S3 credentials. Set STORAGE_ENDPOINT, STORAGE_BUCKET, STORAGE_ACCESS_KEY, and STORAGE_SECRET_KEY (or pass --dry-run).',
    );
  }

  let files = [];
  try {
    files = await walkFiles(LOCAL_STORAGE_ROOT);
  } catch {
    console.log('No local storage/ directory found. Nothing to migrate.');
    return;
  }

  console.log(
    `Found ${files.length} file(s) in ${LOCAL_STORAGE_ROOT}${isDryRun ? ' [DRY RUN]' : ''}.`,
  );

  const client =
    !isDryRun && endpoint && accessKeyId && secretAccessKey
      ? new S3Client({
          region: process.env.STORAGE_REGION?.trim() || 'auto',
          endpoint,
          forcePathStyle: true,
          credentials: { accessKeyId, secretAccessKey },
        })
      : null;

  let uploaded = 0;
  let skipped = 0;

  for (const fullPath of files) {
    const storageKey = path
      .relative(LOCAL_STORAGE_ROOT, fullPath)
      .split(path.sep)
      .join('/');
    const contentType = getContentType(fullPath);

    if (isDryRun || !client || !bucket) {
      console.log(`[DRY RUN] Would migrate: ${storageKey} (${contentType})`);
      continue;
    }

    try {
      await client.send(
        new HeadObjectCommand({ Bucket: bucket, Key: storageKey }),
      );
      skipped++;
      continue;
    } catch {
      // Object does not exist yet — proceed with upload
    }

    const body = await fs.readFile(fullPath);
    await client.send(
      new PutObjectCommand({
        Bucket: bucket,
        Key: storageKey,
        Body: body,
        ContentType: contentType,
      }),
    );
    uploaded++;
    console.log(`Uploaded: ${storageKey}`);
  }

  console.log(
    `Migration summary: ${uploaded} uploaded, ${skipped} already existed, ${files.length} total.`,
  );
}

run().catch((err) => {
  console.error('[migrate-storage-to-r2] Error:', err);
  process.exit(1);
});
