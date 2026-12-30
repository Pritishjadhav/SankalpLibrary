import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { createApp } from './app';
import { startBookingScheduler } from './services/schedulerService';

const app = createApp();
const port = Number(process.env.PORT || 3001);

startBookingScheduler();

if (process.env.NODE_ENV === 'production') {
  const __dirname = path.dirname(fileURLToPath(import.meta.url));
  const distPath = path.resolve(__dirname, '../dist');
  app.use(express.static(distPath));
  app.get('/{*splat}', (_req, res) => {
    res.sendFile(path.join(distPath, 'index.html'));
  });
}

app.listen(port, '0.0.0.0', () => {
  console.log(
    `Sankalp Abhyasika API server listening on http://0.0.0.0:${port}`,
  );
});
