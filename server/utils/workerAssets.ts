import { AsyncLocalStorage } from 'node:async_hooks';

export interface WorkerAssetsBinding {
  fetch: typeof fetch;
}

const workerAssetsStorage = new AsyncLocalStorage<WorkerAssetsBinding>();

export function runWithWorkerAssets<T>(
  assets: WorkerAssetsBinding,
  fn: () => Promise<T>,
): Promise<T> {
  return workerAssetsStorage.run(assets, fn);
}

export function getWorkerAssets(): WorkerAssetsBinding | undefined {
  return workerAssetsStorage.getStore();
}
