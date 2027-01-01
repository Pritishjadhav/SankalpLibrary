// @vitest-environment node
import type { Request, Response, Router } from 'express';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { hashPassword } from '../utils/password';

interface SessionRow {
  id: string;
  userId: string;
  tokenHash: string;
  expiresAt: Date;
  userAgent: string | null;
  ipAddress: string | null;
}

const sessions = new Map<string, SessionRow>();
let adminUser: {
  id: string;
  email: string;
  fullName: string;
  role: 'ADMIN';
  isPrimaryAdmin: boolean;
  isActive: boolean;
  deletedAt: null;
  mustChangePassword: boolean;
  studentRegId: null;
  passwordHash: string;
  createdAt: Date;
  studentProfile: null;
  documents: [];
};

vi.mock('../db/prisma', () => ({
  prisma: {
    $transaction: async (ops: Array<Promise<unknown>>) => Promise.all(ops),
    user: {
      findFirst: vi.fn(async ({ where }: { where: { email?: string } }) => {
        if (where?.email === adminUser.email) return adminUser;
        return null;
      }),
      findUnique: vi.fn(async ({ where }: { where: { id?: string } }) => {
        if (where?.id === adminUser.id) return adminUser;
        return null;
      }),
      update: vi.fn(async () => adminUser),
    },
    session: {
      create: vi.fn(async ({ data }: { data: Omit<SessionRow, 'id'> }) => {
        const row: SessionRow = {
          id: `sess-${sessions.size + 1}-${Math.random().toString(36).slice(2)}`,
          ...data,
        };
        sessions.set(row.tokenHash, row);
        return row;
      }),
      findUnique: vi.fn(
        async ({ where }: { where: { tokenHash: string } }) => {
          const row = sessions.get(where.tokenHash);
          if (!row) return null;
          return { ...row, user: adminUser };
        },
      ),
      delete: vi.fn(async ({ where }: { where: { id: string } }) => {
        for (const [hash, s] of sessions.entries()) {
          if (s.id === where.id) sessions.delete(hash);
        }
      }),
      deleteMany: vi.fn(
        async ({
          where,
        }: {
          where: { tokenHash?: string; userId?: string };
        }) => {
          let count = 0;
          if (where.tokenHash && sessions.has(where.tokenHash)) {
            sessions.delete(where.tokenHash);
            count += 1;
          }
          if (where.userId) {
            for (const [hash, s] of sessions.entries()) {
              if (s.userId === where.userId) {
                sessions.delete(hash);
                count += 1;
              }
            }
          }
          return { count };
        },
      ),
    },
    passwordResetToken: {
      findUnique: vi.fn(async ({ where }: { where: { tokenHash: string } }) => ({
        id: 'prt-1',
        userId: adminUser.id,
        tokenHash: where.tokenHash,
        usedAt: null,
        expiresAt: new Date(Date.now() + 60_000),
        user: adminUser,
      })),
      update: vi.fn(async () => ({})),
    },
    auditLog: {
      create: vi.fn(async () => ({})),
    },
  },
}));

function parseCookies(cookieHeader?: string): Record<string, string> {
  const out: Record<string, string> = {};
  if (!cookieHeader) return out;
  for (const part of cookieHeader.split(';')) {
    const idx = part.indexOf('=');
    if (idx > 0) {
      out[part.slice(0, idx).trim()] = decodeURIComponent(
        part.slice(idx + 1).trim(),
      );
    }
  }
  return out;
}

async function invokeApp(
  router: Router,
  opts: {
    method: string;
    url: string;
    headers?: Record<string, string>;
    body?: unknown;
  },
): Promise<{
  status: number;
  headers: Record<string, string | string[]>;
  json: Record<string, unknown>;
}> {
  const headers: Record<string, string> = {};
  for (const [k, v] of Object.entries(opts.headers ?? {})) {
    headers[k.toLowerCase()] = v;
  }
  const resHeaders: Record<string, string | string[]> = {};
  const setCookies: string[] = [];

  return new Promise((resolve) => {
    let statusCode = 200;
    const req = {
      method: opts.method,
      url: opts.url.replace(/^\/api\/auth/, '') || '/',
      originalUrl: opts.url,
      headers,
      body: opts.body ?? {},
      cookies: parseCookies(headers.cookie),
      ip: '127.0.0.1',
      get: (name: string) => headers[name.toLowerCase()],
    } as unknown as Request;

    const res = {
      status(code: number) {
        statusCode = code;
        return this;
      },
      setHeader(k: string, v: string | string[]) {
        resHeaders[k.toLowerCase()] = v;
        return this;
      },
      cookie(name: string, val: string) {
        setCookies.push(`${name}=${encodeURIComponent(val)}; Path=/; HttpOnly`);
        resHeaders['set-cookie'] = setCookies;
        return this;
      },
      clearCookie(name: string) {
        setCookies.push(`${name}=; Path=/; Max-Age=0`);
        resHeaders['set-cookie'] = setCookies;
        return this;
      },
      json(data: Record<string, unknown>) {
        resolve({ status: statusCode, headers: resHeaders, json: data });
        return this;
      },
    } as unknown as Response;

    router(req, res, () => {
      resolve({ status: 404, headers: resHeaders, json: {} });
    });
  });
}

describe('Simultaneous Admin Login on Multiple Devices', () => {
  let router: Router;

  beforeEach(async () => {
    sessions.clear();
    const passwordHash = await hashPassword('StrongAdminPass#2027');
    adminUser = {
      id: 'admin-1',
      email: 'sankalpabhyasika25@gmail.com',
      fullName: 'Mayur Ghumatkar',
      role: 'ADMIN',
      isPrimaryAdmin: true,
      isActive: true,
      deletedAt: null,
      mustChangePassword: false,
      studentRegId: null,
      passwordHash,
      createdAt: new Date(),
      studentProfile: null,
      documents: [],
    };

    const { authRouter } = await import('./auth');
    router = authRouter;
  });

  it('supports 12 simultaneous admin sessions, isolated single-device logout, and full revocation on password reset', async () => {
    const cookies: string[] = [];

    // Log in on 12 independent devices simultaneously
    for (let i = 0; i < 12; i += 1) {
      const res = await invokeApp(router, {
        method: 'POST',
        url: '/api/auth/login',
        headers: { 'user-agent': `Device-${i + 1}` },
        body: {
          email: 'sankalpabhyasika25@gmail.com',
          password: 'StrongAdminPass#2027',
          role: 'ADMIN',
        },
      });
      expect(res.status).toBe(200);
      const setCookie = res.headers['set-cookie'];
      const cookieStr = Array.isArray(setCookie) ? setCookie[0] : setCookie;
      expect(cookieStr).toBeTruthy();
      cookies.push(cookieStr!.split(';')[0]);
    }

    expect(sessions.size).toBe(12);

    // All 12 sessions remain active and authenticated simultaneously
    for (const cookie of cookies) {
      const me = await invokeApp(router, {
        method: 'GET',
        url: '/api/auth/me',
        headers: { cookie },
      });
      expect(me.status).toBe(200);
      expect((me.json.user as { email: string }).email).toBe(
        'sankalpabhyasika25@gmail.com',
      );
    }

    // Logging out from device 0 does not affect devices 1..11
    const logoutRes = await invokeApp(router, {
      method: 'POST',
      url: '/api/auth/logout',
      headers: { cookie: cookies[0] },
    });
    expect(logoutRes.status).toBe(200);
    expect(sessions.size).toBe(11);

    const meLoggedOut = await invokeApp(router, {
      method: 'GET',
      url: '/api/auth/me',
      headers: { cookie: cookies[0] },
    });
    expect(meLoggedOut.status).toBe(401);

    for (let i = 1; i < cookies.length; i += 1) {
      const me = await invokeApp(router, {
        method: 'GET',
        url: '/api/auth/me',
        headers: { cookie: cookies[i] },
      });
      expect(me.status).toBe(200);
    }

    // Password reset revokes all remaining sessions
    const resetRes = await invokeApp(router, {
      method: 'POST',
      url: '/api/auth/reset-password',
      body: {
        token: 'valid-reset-token-123456',
        password: 'NewStrongPassword#2027',
        confirmPassword: 'NewStrongPassword#2027',
      },
    });
    expect(resetRes.status).toBe(200);
    expect(sessions.size).toBe(0);
  });
});
