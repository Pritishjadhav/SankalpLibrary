import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const rootDir = path.resolve(__dirname, '..');

const sourceLogo = path.join(rootDir, 'public/sankalp.png');
const optimizedLogoFile = path.join(
  rootDir,
  'public/images/sankalp-logo-optimized.png',
);
const favicon32File = path.join(rootDir, 'public/favicon-32x32.png');
const favicon96File = path.join(rootDir, 'public/favicon-96x96.png');
const faviconIcoFile = path.join(rootDir, 'public/favicon.ico');
const appleTouchFile = path.join(rootDir, 'public/apple-touch-icon.png');

// Exact bounding box of the book + pen nib + flame symbol in public/sankalp.png
const SYMBOL_CROP = {
  left: 594,
  top: 272,
  width: 860,
  height: 941,
};

function buildIcoBuffer(pngBuffersWithSizes) {
  const headerSize = 6;
  const entrySize = 16;
  let offset = headerSize + entrySize * pngBuffersWithSizes.length;

  const header = Buffer.alloc(headerSize);
  header.writeUInt16LE(0, 0); // Reserved
  header.writeUInt16LE(1, 2); // Type: 1 = ICO
  header.writeUInt16LE(pngBuffersWithSizes.length, 4);

  const entries = [];
  const payloads = [];

  for (const { size, buffer } of pngBuffersWithSizes) {
    const entry = Buffer.alloc(entrySize);
    entry.writeUInt8(size >= 256 ? 0 : size, 0);
    entry.writeUInt8(size >= 256 ? 0 : size, 1);
    entry.writeUInt8(0, 2); // Color palette count
    entry.writeUInt8(0, 3); // Reserved
    entry.writeUInt16LE(1, 4); // Color planes
    entry.writeUInt16LE(32, 6); // Bits per pixel
    entry.writeUInt32LE(buffer.length, 8);
    entry.writeUInt32LE(offset, 12);

    entries.push(entry);
    payloads.push(buffer);
    offset += buffer.length;
  }

  return Buffer.concat([header, ...entries, ...payloads]);
}

async function renderFaviconPng(sharpModule, symbolBuffer, size, rounded = true) {
  const innerSize = Math.max(12, Math.round(size * 0.88));
  const resizedSymbol = await sharpModule(symbolBuffer)
    .resize(innerSize, innerSize, {
      fit: 'contain',
      background: { r: 0, g: 0, b: 0, alpha: 0 },
    })
    .png()
    .toBuffer();

  const rx = rounded ? Math.round(size * 0.22) : 0;
  const bgSvg = Buffer.from(
    `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 ${size} ${size}">
      <rect width="${size}" height="${size}" rx="${rx}" ry="${rx}" fill="#FFFFFF"/>
    </svg>`,
  );

  return sharpModule(bgSvg)
    .composite([{ input: resizedSymbol, gravity: 'center' }])
    .png({ compressionLevel: 9 })
    .toBuffer();
}

async function run() {
  if (!fs.existsSync(sourceLogo)) {
    throw new Error(`Source logo not found at ${sourceLogo}`);
  }

  let sharpModule;
  try {
    sharpModule = (await import('sharp')).default;
  } catch {
    const requiredFiles = [
      optimizedLogoFile,
      favicon32File,
      favicon96File,
      faviconIcoFile,
      appleTouchFile,
    ];
    if (requiredFiles.every((f) => fs.existsSync(f))) {
      console.log(
        '[generate:logo] sharp not installed; using existing optimized logo assets.',
      );
      return;
    }
    throw new Error(
      'sharp is required to generate logo assets when prebuilt assets are missing.',
    );
  }

  // 1. Generate optimized full logo for website UI and PDFs
  await sharpModule(sourceLogo)
    .resize(512, 512, { fit: 'inside', withoutEnlargement: true })
    .png({ compressionLevel: 9 })
    .toFile(optimizedLogoFile);

  // 2. Extract the symbol-only region for crisp small favicons
  const symbolBuffer = await sharpModule(sourceLogo)
    .extract(SYMBOL_CROP)
    .png()
    .toBuffer();

  // 3. Generate PNG favicons and Apple Touch Icon
  const [ico16, ico32, ico48, png96, apple180] = await Promise.all([
    renderFaviconPng(sharpModule, symbolBuffer, 16, true),
    renderFaviconPng(sharpModule, symbolBuffer, 32, true),
    renderFaviconPng(sharpModule, symbolBuffer, 48, true),
    renderFaviconPng(sharpModule, symbolBuffer, 96, true),
    renderFaviconPng(sharpModule, symbolBuffer, 180, false),
  ]);

  await Promise.all([
    fs.promises.writeFile(favicon32File, ico32),
    fs.promises.writeFile(favicon96File, png96),
    fs.promises.writeFile(appleTouchFile, apple180),
    fs.promises.writeFile(
      faviconIcoFile,
      buildIcoBuffer([
        { size: 16, buffer: ico16 },
        { size: 32, buffer: ico32 },
        { size: 48, buffer: ico48 },
      ]),
    ),
  ]);
}

run().catch((err) => {
  console.error('[generate:logo] Error:', err);
  process.exit(1);
});
