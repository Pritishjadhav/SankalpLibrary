import {
  classifyIdentityDocument,
  type DocumentClassificationResult,
} from './documentClassifier';

export interface OcrProgressUpdate {
  stage: 'PREPARING' | 'PDF_TEXT' | 'OCR_ENGINE' | 'ANALYZING';
  progress: number; // 0..100
  message: string;
}

const MAX_OCR_IMAGE_DIMENSION = 1800;

async function fileToCanvas(
  file: File,
  signal?: AbortSignal,
): Promise<HTMLCanvasElement> {
  if (signal?.aborted) {
    throw new DOMException('Scan cancelled', 'AbortError');
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not decode image file.'));
      el.src = objectUrl;
    });

    if (signal?.aborted) {
      throw new DOMException('Scan cancelled', 'AbortError');
    }

    const scale = Math.min(
      1,
      MAX_OCR_IMAGE_DIMENSION / Math.max(img.width || 1, img.height || 1),
    );
    const width = Math.max(1, Math.round(img.width * scale));
    const height = Math.max(1, Math.round(img.height * scale));

    const canvas = document.createElement('canvas');
    canvas.width = width;
    canvas.height = height;
    const ctx = canvas.getContext('2d');
    if (!ctx) throw new Error('Canvas 2D context unavailable.');

    ctx.drawImage(img, 0, 0, width, height);

    // Mild grayscale + contrast boost for sharper OCR
    try {
      const imageData = ctx.getImageData(0, 0, width, height);
      const data = imageData.data;
      const contrast = 1.2;
      const intercept = 128 * (1 - contrast);
      for (let i = 0; i < data.length; i += 4) {
        const gray =
          0.299 * data[i] + 0.587 * data[i + 1] + 0.114 * data[i + 2];
        const enhanced = Math.min(255, Math.max(0, gray * contrast + intercept));
        data[i] = enhanced;
        data[i + 1] = enhanced;
        data[i + 2] = enhanced;
      }
      ctx.putImageData(imageData, 0, 0);
    } catch {
      // Ignore pixel-level enhancement errors on restricted canvases
    }

    return canvas;
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}

async function extractPdfTextAndCanvases(
  file: File,
  onProgress?: (update: OcrProgressUpdate) => void,
  signal?: AbortSignal,
): Promise<{ embeddedText: string; pageCanvases: HTMLCanvasElement[] }> {
  const pdfjs = await import('pdfjs-dist');
  pdfjs.GlobalWorkerOptions.workerSrc = new URL(
    'pdfjs-dist/build/pdf.worker.min.mjs',
    import.meta.url,
  ).toString();

  const arrayBuffer = await file.arrayBuffer();
  if (signal?.aborted) {
    throw new DOMException('Scan cancelled', 'AbortError');
  }

  const pdf = await pdfjs.getDocument({ data: arrayBuffer }).promise;
  const maxPages = Math.min(pdf.numPages, 3);
  const textParts: string[] = [];

  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    if (signal?.aborted) {
      throw new DOMException('Scan cancelled', 'AbortError');
    }
    const page = await pdf.getPage(pageNum);
    const content = await page.getTextContent();
    const pageText = content.items
      .map((item) => ('str' in item ? item.str : ''))
      .join(' ')
      .trim();
    if (pageText) textParts.push(pageText);
  }

  const embeddedText = textParts.join('\n').trim();
  if (embeddedText.length >= 40) {
    onProgress?.({
      stage: 'PDF_TEXT',
      progress: 85,
      message: 'Checking your identity document...',
    });
    return { embeddedText, pageCanvases: [] };
  }

  // Scanned PDF: render pages to canvases for OCR
  const pageCanvases: HTMLCanvasElement[] = [];
  for (let pageNum = 1; pageNum <= maxPages; pageNum++) {
    if (signal?.aborted) {
      throw new DOMException('Scan cancelled', 'AbortError');
    }
    const page = await pdf.getPage(pageNum);
    const viewport = page.getViewport({ scale: 1.8 });
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(viewport.width));
    canvas.height = Math.max(1, Math.round(viewport.height));
    const ctx = canvas.getContext('2d');
    if (ctx) {
      await page.render({ canvasContext: ctx, viewport, canvas }).promise;
      pageCanvases.push(canvas);
    }
  }

  return { embeddedText, pageCanvases };
}

function rotateCanvas(
  source: HTMLCanvasElement,
  degrees: 90 | 180 | 270,
): HTMLCanvasElement {
  const rotated = document.createElement('canvas');
  const swap = degrees === 90 || degrees === 270;
  rotated.width = swap ? source.height : source.width;
  rotated.height = swap ? source.width : source.height;
  const ctx = rotated.getContext('2d');
  if (!ctx) return source;
  ctx.translate(rotated.width / 2, rotated.height / 2);
  ctx.rotate((degrees * Math.PI) / 180);
  ctx.drawImage(source, -source.width / 2, -source.height / 2);
  return rotated;
}

async function runTesseractOnCanvases(
  canvases: HTMLCanvasElement[],
  onProgress?: (update: OcrProgressUpdate) => void,
  signal?: AbortSignal,
): Promise<{ text: string; confidence: number }> {
  if (canvases.length === 0) return { text: '', confidence: 0 };
  if (signal?.aborted) {
    throw new DOMException('Scan cancelled', 'AbortError');
  }

  const Tesseract = await import('tesseract.js');
  let worker: Awaited<ReturnType<typeof Tesseract.createWorker>> | null = null;

  try {
    const logger = (m: { status?: string; progress?: number }) => {
      if (typeof m.progress === 'number') {
        onProgress?.({
          stage: 'OCR_ENGINE',
          progress: Math.min(92, Math.max(15, Math.round(m.progress * 80) + 12)),
          message: 'Checking your identity document...',
        });
      }
    };

    try {
      // Lazy-load English + Hindi + Marathi models in browser Web Worker
      worker = await Tesseract.createWorker(['eng', 'hin', 'mar'], 1, {
        logger,
      });
    } catch {
      // Fallback to English if multilingual model fails to load
      worker = await Tesseract.createWorker('eng', 1, { logger });
    }

    const parts: string[] = [];
    const confidences: number[] = [];

    for (const canvas of canvases) {
      if (signal?.aborted) {
        throw new DOMException('Scan cancelled', 'AbortError');
      }
      let bestText = '';
      let bestConf = 0;

      const initial = await worker.recognize(canvas);
      bestText = initial.data?.text || '';
      bestConf = typeof initial.data?.confidence === 'number' ? initial.data.confidence : 0;

      // Try 90/270/180 rotation if orientation looks sideways/upside-down
      if (bestConf < 45 || bestText.trim().length < 30) {
        for (const deg of [90, 270, 180] as const) {
          if (signal?.aborted) {
            throw new DOMException('Scan cancelled', 'AbortError');
          }
          const rotated = rotateCanvas(canvas, deg);
          const attempt = await worker.recognize(rotated);
          const attemptText = attempt.data?.text || '';
          const attemptConf =
            typeof attempt.data?.confidence === 'number' ? attempt.data.confidence : 0;
          if (
            attemptText.trim().length > bestText.trim().length + 15 ||
            (attemptConf > bestConf + 10 && attemptText.trim().length >= 20)
          ) {
            bestText = attemptText;
            bestConf = attemptConf;
          }
          if (bestConf >= 60 && bestText.trim().length >= 60) break;
        }
      }

      if (bestText.trim()) {
        parts.push(bestText);
      }
      confidences.push(bestConf);
    }

    const avgConfidence =
      confidences.length > 0
        ? confidences.reduce((sum, c) => sum + c, 0) / confidences.length
        : 0;
    return { text: parts.join('\n').trim(), confidence: avgConfidence };
  } finally {
    if (worker) {
      await worker.terminate().catch(() => {});
    }
  }
}

/**
 * Performs browser-side OCR on an image or PDF file using Web Workers,
 * then classifies the document and extracts non-sensitive student profile fields.
 * Never sends documents to external OCR services.
 */
export async function scanIdentityDocumentInBrowser(
  files: File[],
  onProgress?: (update: OcrProgressUpdate) => void,
  signal?: AbortSignal,
): Promise<DocumentClassificationResult> {
  if (files.length === 0) {
    return classifyIdentityDocument('');
  }

  onProgress?.({
    stage: 'PREPARING',
    progress: 10,
    message: 'Checking your identity document...',
  });

  const allTextParts: string[] = [];
  const ocrCanvases: HTMLCanvasElement[] = [];
  let hasEmbeddedPdfText = false;

  for (const file of files) {
    if (signal?.aborted) {
      throw new DOMException('Scan cancelled', 'AbortError');
    }

    if (file.type === 'application/pdf' || file.name.toLowerCase().endsWith('.pdf')) {
      const { embeddedText, pageCanvases } = await extractPdfTextAndCanvases(
        file,
        onProgress,
        signal,
      );
      if (embeddedText) {
        allTextParts.push(embeddedText);
        hasEmbeddedPdfText = true;
      }
      ocrCanvases.push(...pageCanvases);
    } else {
      const canvas = await fileToCanvas(file, signal);
      ocrCanvases.push(canvas);
    }
  }

  let ocrConfidence: number | undefined = hasEmbeddedPdfText ? 95 : undefined;
  if (ocrCanvases.length > 0) {
    const ocrResult = await runTesseractOnCanvases(ocrCanvases, onProgress, signal);
    if (ocrResult.text) allTextParts.push(ocrResult.text);
    ocrConfidence = ocrResult.confidence;
  }

  onProgress?.({
    stage: 'ANALYZING',
    progress: 96,
    message: 'Checking your identity document...',
  });

  const combinedText = allTextParts.join('\n').trim();
  return classifyIdentityDocument(combinedText, ocrConfidence);
}

/**
 * Compresses an image file client-side if it exceeds targetMaxBytes or maxDimension,
 * preserving readability for documents and quality for profile photos.
 */
export async function compressImageFileIfNeeded(
  file: File,
  options: { maxDimension?: number; targetMaxBytes?: number; quality?: number } = {},
): Promise<File> {
  const {
    maxDimension = 1800,
    targetMaxBytes = 4.5 * 1024 * 1024,
    quality = 0.86,
  } = options;

  if (
    !file.type.startsWith('image/') ||
    file.type === 'image/svg+xml' ||
    file.size <= targetMaxBytes
  ) {
    return file;
  }

  const objectUrl = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const el = new Image();
      el.onload = () => resolve(el);
      el.onerror = () => reject(new Error('Could not load image for compression.'));
      el.src = objectUrl;
    });

    const scale = Math.min(
      1,
      maxDimension / Math.max(img.width || 1, img.height || 1),
    );
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.round(img.width * scale));
    canvas.height = Math.max(1, Math.round(img.height * scale));
    const ctx = canvas.getContext('2d');
    if (!ctx) return file;
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    const outputMime =
      file.type === 'image/webp' ? 'image/webp' : 'image/jpeg';
    const blob = await new Promise<Blob | null>((resolve) =>
      canvas.toBlob(resolve, outputMime, quality),
    );
    if (!blob || blob.size >= file.size) return file;

    const ext = outputMime === 'image/webp' ? 'webp' : 'jpg';
    const baseName = file.name.replace(/\.[^.]+$/, '') || 'image';
    return new File([blob], `${baseName}.${ext}`, { type: outputMime });
  } finally {
    URL.revokeObjectURL(objectUrl);
  }
}
