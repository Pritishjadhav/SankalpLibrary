import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaD1 } from '@prisma/adapter-d1';
import { PrismaClient } from '@prisma/client';

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const workerPrismaStorage = new AsyncLocalStorage<PrismaClient>();

function getNodePrisma(): PrismaClient {
  if (!globalForPrisma.prisma) {
    globalForPrisma.prisma = new PrismaClient({
      log:
        process.env.NODE_ENV === 'development' ? ['error', 'warn'] : ['error'],
    });
  }
  return globalForPrisma.prisma;
}

/**
 * Runs a Cloudflare Worker request/scheduled handler with a request-scoped
 * PrismaClient backed by Cloudflare D1 (@prisma/adapter-d1).
 */
export async function runWithWorkerD1<T>(
  d1Database: Parameters<typeof PrismaD1>[0],
  fn: () => Promise<T>,
): Promise<T> {
  const adapter = new PrismaD1(d1Database);
  const client = new PrismaClient({ adapter });
  return workerPrismaStorage.run(client, fn);
}

export const prisma = new Proxy({} as PrismaClient, {
  get(_target, prop, receiver) {
    const workerClient = workerPrismaStorage.getStore();
    const activeClient = workerClient ?? getNodePrisma();

    // Cloudflare D1 supports array batch $transaction([...]) natively,
    // but does not support interactive callback $transaction(async (tx) => ...).
    if (prop === '$transaction' && workerClient) {
      return (arg: unknown, options?: unknown) => {
        if (Array.isArray(arg)) {
          return (
            workerClient.$transaction as (
              queries: unknown[],
              opts?: unknown,
            ) => Promise<unknown[]>
          )(arg, options);
        }
        if (typeof arg === 'function') {
          return (arg as (tx: PrismaClient) => Promise<unknown>)(workerClient);
        }
        return (
          workerClient.$transaction as (a: unknown, o?: unknown) => unknown
        )(arg, options);
      };
    }

    const value = Reflect.get(activeClient, prop, receiver);
    return typeof value === 'function' ? value.bind(activeClient) : value;
  },
});
