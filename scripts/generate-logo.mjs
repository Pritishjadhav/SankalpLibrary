import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const sourceLogo = path.join(rootDir, 'public/images/Sankalp Library Emblem.png');
const targets = [
  {
    file: path.join(rootDir, 'public/images/sankalp-logo-optimized.png'),
    size: 256,
  },
  {
    file: path.join(rootDir, 'public/favicon-32x32.png'),
    size: 32,
  },
  {
    file: path.join(rootDir, 'public/apple-touch-icon.png'),
    size: 180,
  },
];

async function run() {
  if (!fs.existsSync(sourceLogo)) {
    throw new Error(`Source logo not found at ${sourceLogo}`);
  }

  let sharpModule;
  try {
    sharpModule = (await import('sharp')).default;
  } catch {
    const allExist = targets.every((t) => fs.existsSync(t.file));
    if (allExist) {
      console.log(
        '[generate:logo] sharp not installed; using existing optimized logo assets.',
      );
      return;
    }
    throw new Error(
      'sharp is required to generate logo assets when prebuilt assets are missing.',
    );
  }

  await Promise.all(
    targets.map(({ file, size }) =>
      sharpModule(sourceLogo)
        .resize(size, size, { fit: 'inside', withoutEnlargement: true })
        .png({ compressionLevel: 9 })
        .toFile(file),
    ),
  );
}

run().catch((err) => {
  console.error('[generate:logo] Error:', err);
  process.exit(1);
});
