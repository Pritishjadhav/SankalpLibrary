import { Router } from 'express';
import { readPrivateObjectBuffer } from '../services/storageService';
import { verifyFileToken } from '../utils/crypto';

export const filesRouter = Router();

filesRouter.get('/:token', async (req, res) => {
  try {
    const verified = verifyFileToken(req.params.token);
    if (!verified) {
      return res.status(403).json({
        success: false,
        message: 'Invalid or expired file link.',
      });
    }

    const buffer = await readPrivateObjectBuffer(verified.storageKey);
    res.setHeader('Content-Type', verified.mimeType);
    res.setHeader('Cache-Control', 'private, no-store');
    res.setHeader('X-Content-Type-Options', 'nosniff');
    return res.send(buffer);
  } catch {
    return res.status(404).json({
      success: false,
      message: 'File not found.',
    });
  }
});
