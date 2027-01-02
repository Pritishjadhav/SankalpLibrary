import type { Request, Response } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { requireAuth, SESSION_COOKIE_NAME } from './auth';

const findUniqueMock = vi.fn();
const updateMock = vi.fn();
const deleteMock = vi.fn();

vi.mock('../db/prisma', () => ({
  prisma: {
    session: {
      findUnique: (...args: unknown[]) => findUniqueMock(...args),
      update: (...args: unknown[]) => updateMock(...args),
      delete: (...args: unknown[]) => deleteMock(...args),
    },
  },
}));

function makeReq(token?: string): Request {
  return {
    cookies: token ? { [SESSION_COOKIE_NAME]: token } : {},
    secure: true,
    protocol: 'https',
  } as unknown as Request;
}

function makeRes() {
  const res = {
    statusCode: 200,
    body: null as unknown,
    cookies: [] as Array<{ name: string; value: string }>,
    clearedCookies: [] as string[],
    status(code: number) {
      this.statusCode = code;
      return this;
    },
    json(payload: unknown) {
      this.body = payload;
      return this;
    },
    cookie(name: string, value: string) {
      this.cookies.push({ name, value });
      return this;
    },
    clearCookie(name: string) {
      this.clearedCookies.push(name);
      return this;
    },
  };
  return res as unknown as Response & typeof res;
}

describe('requireAuth middleware', () => {
  beforeEach(() => {
    vi.clearAllMocks();
  });

  it('retries transient D1 errors and authenticates when retry succeeds', async () => {
    findUniqueMock
      .mockRejectedValueOnce(new Error('D1_ERROR: transient overload'))
      .mockResolvedValueOnce({
        id: 'sess-1',
        expiresAt: new Date(Date.now() + 20 * 60 * 60 * 1000),
        user: {
          id: 'stu-1',
          email: 'student@example.com',
          fullName: 'Aarav Kulkarni',
          role: 'STUDENT',
          isPrimaryAdmin: false,
          isActive: true,
          deletedAt: null,
          mustChangePassword: false,
          studentRegId: 'SL-2027-0001',
        },
      });

    const req = makeReq('valid-token');
    const res = makeRes();
    const next = vi.fn();

    await requireAuth(req, res, next);

    expect(findUniqueMock).toHaveBeenCalledTimes(2);
    expect(next).toHaveBeenCalledTimes(1);
    expect(req.authUser?.id).toBe('stu-1');
  });

  it('returns 503 without clearing cookie if all D1 retries fail', async () => {
    findUniqueMock.mockRejectedValue(new Error('D1_ERROR: persistent'));

    const req = makeReq('valid-token');
    const res = makeRes();
    const next = vi.fn();

    await requireAuth(req, res, next);

    expect(findUniqueMock).toHaveBeenCalledTimes(3);
    expect(next).not.toHaveBeenCalled();
    expect(res.statusCode).toBe(503);
    expect(res.clearedCookies).toHaveLength(0);
    expect((res.body as { code?: string }).code).toBe(
      'AUTH_TEMPORARILY_UNAVAILABLE',
    );
  });

  it('renews valid sessions that have less than 12 hours remaining', async () => {
    updateMock.mockResolvedValue({});
    findUniqueMock.mockResolvedValueOnce({
      id: 'sess-2',
      expiresAt: new Date(Date.now() + 2 * 60 * 60 * 1000),
      user: {
        id: 'stu-2',
        email: 'student2@example.com',
        fullName: 'Riya Deshmukh',
        role: 'STUDENT',
        isPrimaryAdmin: false,
        isActive: true,
        deletedAt: null,
        mustChangePassword: false,
        studentRegId: 'SL-2027-0002',
      },
    });

    const req = makeReq('soon-expiring-token');
    const res = makeRes();
    const next = vi.fn();

    await requireAuth(req, res, next);

    expect(next).toHaveBeenCalledTimes(1);
    expect(updateMock).toHaveBeenCalledTimes(1);
    expect(res.cookies).toHaveLength(1);
    expect(res.cookies[0].name).toBe(SESSION_COOKIE_NAME);
  });
});
