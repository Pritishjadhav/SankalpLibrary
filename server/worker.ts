import { httpServerHandler } from 'cloudflare:node';
import { createApp } from './app';
import { runWithWorkerD1 } from './db/prisma';
import { runBookingMaintenancePass } from './services/schedulerService';
import {
  runWithWorkerR2,
  type WorkerR2Bucket,
} from './services/storageService';
import { runWithWorkerAssets } from './utils/workerAssets';

export interface WorkerEnv {
  ASSETS: { fetch: typeof fetch };
  DB?: Parameters<typeof runWithWorkerD1>[0];
  R2_STORAGE?: WorkerR2Bucket;
  [key: string]: unknown;
}

const app = createApp();
app.listen(3001);
const expressHandler = httpServerHandler({ port: 3001 });

function syncWorkerEnvToProcess(env: WorkerEnv): void {
  for (const [key, value] of Object.entries(env)) {
    if (typeof value === 'string') {
      process.env[key] = value;
    }
  }
}

async function runWithBindings<T>(
  env: WorkerEnv,
  fn: () => Promise<T>,
): Promise<T> {
  syncWorkerEnvToProcess(env);
  const runWithAssets = () =>
    env.ASSETS ? runWithWorkerAssets(env.ASSETS, fn) : fn();
  const runStorage = () =>
    env.R2_STORAGE
      ? runWithWorkerR2(env.R2_STORAGE, runWithAssets)
      : runWithAssets();

  if (env.DB) {
    return runWithWorkerD1(env.DB, runStorage);
  }
  return runStorage();
}

export default {
  async fetch(
    request: Request,
    env: WorkerEnv,
    ctx: { waitUntil(promise: Promise<unknown>): void },
  ): Promise<Response> {
    const url = new URL(request.url);

    if (url.pathname.startsWith('/api/')) {
      try {
        return await runWithBindings(env, () =>
          expressHandler.fetch(request, env, ctx),
        );
      } catch (err) {
        console.error('[Worker Fetch] Unhandled API error:', err);
        return new Response(
          JSON.stringify({
            success: false,
            message: 'Internal server error. Please try again.',
          }),
          {
            status: 500,
            headers: {
              'Content-Type': 'application/json',
              'Cache-Control': 'no-store',
            },
          },
        );
      }
    }

    return env.ASSETS.fetch(request);
  },

  async scheduled(
    _controller: unknown,
    env: WorkerEnv,
    ctx: { waitUntil(promise: Promise<unknown>): void },
  ): Promise<void> {
    ctx.waitUntil(
      runWithBindings(env, async () => {
        await runBookingMaintenancePass();
      }),
    );
  },
};
