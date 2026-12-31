import { beforeEach, describe, expect, it, vi } from 'vitest';

const readPrivateObjectBufferMock = vi.fn();
const verifyFileTokenMock = vi.fn();

vi.mock('../services/storageService', () => ({
  readPrivateObjectBuffer: (...args: unknown[]) =>
    readPrivateObjectBufferMock(...args),
}));

vi.mock('../utils/crypto', () => ({
  verifyFileToken: (...args: unknown[]) => verifyFileTokenMock(...args),
}));

function invokeFilesRoute(token: string) {
  return new Promise<{
    statusCode: number;
    headers: Record<string, string>;
    body: unknown;
  }>((resolve, reject) => {
    import('./files')
      .then(({ filesRouter }) => {
        const headers: Record<string, string> = {};
        let statusCode = 200;
        const req = {
          method: 'GET',
          url: `/${token}`,
          path: `/${token}`,
          params: { token },
        } as never;
        const res = {
          setHeader(key: string, val: string) {
            headers[key.toLowerCase()] = val;
          },
          status(code: number) {
            statusCode = code;
            return this;
          },
          json(payload: unknown) {
            resolve({ statusCode, headers, body: payload });
            return this;
          },
          send(payload: unknown) {
            resolve({ statusCode, headers, body: payload });
            return this;
          },
        } as never;

        filesRouter(req, res, (err: unknown) => {
          if (err) reject(err);
        });
      })
      .catch(reject);
  });
}

describe('filesRouter', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('serves private R2 object with Content-Type and no-store cache headers for valid token', async () => {
    verifyFileTokenMock.mockReturnValue({
      storageKey: 'students/u1/photo-123.jpg',
      mimeType: 'image/jpeg',
    });
    const expectedBuf = Buffer.from('jpeg-bytes');
    readPrivateObjectBufferMock.mockResolvedValue(expectedBuf);

    const res = await invokeFilesRoute('valid-tok');
    expect(res.statusCode).toBe(200);
    expect(res.headers['content-type']).toBe('image/jpeg');
    expect(res.headers['cache-control']).toBe('private, no-store');
    expect(res.body).toEqual(expectedBuf);
    expect(readPrivateObjectBufferMock).toHaveBeenCalledWith(
      'students/u1/photo-123.jpg',
    );
  });

  it('rejects invalid or expired tokens with 403', async () => {
    verifyFileTokenMock.mockReturnValue(null);

    const res = await invokeFilesRoute('bad-tok');
    expect(res.statusCode).toBe(403);
    expect(readPrivateObjectBufferMock).not.toHaveBeenCalled();
  });
});
