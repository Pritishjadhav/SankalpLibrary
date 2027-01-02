import { AsyncLocalStorage } from 'node:async_hooks';
import { PrismaD1 } from '@prisma/adapter-d1';
import { PrismaClient } from '@prisma/client';

type WorkerD1Database = ConstructorParameters<typeof PrismaD1>[0];

const globalForPrisma = globalThis as unknown as {
  prisma: PrismaClient | undefined;
};

const workerPrismaStorage = new AsyncLocalStorage<PrismaClient>();
let latestWorkerD1: WorkerD1Database | null = null;
let latestWorkerClient: PrismaClient | null = null;

function isWorkersRuntime(): boolean {
  return (
    typeof navigator !== 'undefined' &&
    navigator.userAgent === 'Cloudflare-Workers'
  );
}

function getNodePrisma(): PrismaClient {
  if (isWorkersRuntime()) {
    if (latestWorkerClient) {
      return latestWorkerClient;
    }
    if (latestWorkerD1) {
      latestWorkerClient = new PrismaClient({
        adapter: new PrismaD1(latestWorkerD1),
      });
      return latestWorkerClient;
    }
    throw new Error(
      'Worker D1 binding is not initialized; refusing to start Node PrismaClient in Workers.',
    );
  }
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
  d1Database: WorkerD1Database,
  fn: () => Promise<T>,
): Promise<T> {
  if (latestWorkerD1 !== d1Database || !latestWorkerClient) {
    latestWorkerD1 = d1Database;
    latestWorkerClient = new PrismaClient({
      adapter: new PrismaD1(d1Database),
    });
  }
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
    if (prop === '$transaction' && (workerClient || isWorkersRuntime())) {
      return (arg: unknown, options?: unknown) => {
        if (Array.isArray(arg)) {
          return (
            activeClient.$transaction as (
              queries: unknown[],
              opts?: unknown,
            ) => Promise<unknown[]>
          )(arg, options);
        }
        if (typeof arg === 'function') {
          return (arg as (tx: PrismaClient) => Promise<unknown>)(activeClient);
        }
        return (
          activeClient.$transaction as (a: unknown, o?: unknown) => unknown
        )(arg, options);
      };
    }

    const value = Reflect.get(activeClient, prop, receiver);
    return typeof value === 'function' ? value.bind(activeClient) : value;
  },
});
