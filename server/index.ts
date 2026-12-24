import 'dotenv/config';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import cookieParser from 'cookie-parser';
import cors from 'cors';
import express from 'express';
import helmet from 'helmet';
import { adminRouter } from './routes/admin';
import { adminOpsRouter } from './routes/adminOps';
import { authRouter } from './routes/auth';
import { bookingRouter } from './routes/booking';
import { enquiryRouter } from './routes/enquiry';
import { filesRouter } from './routes/files';
import { notificationsRouter } from './routes/notifications';
import { studentRouter } from './routes/student';
import { startBookingScheduler } from './services/schedulerService';

const app = express();
const port = Number(process.env.PORT || 3001);
const allowedOrigins = [
  process.env.ALLOWED_ORIGIN || 'http://localhost:5173',
  process.env.APP_URL || 'http://localhost:5173',
  ...(process.env.RAILWAY_PUBLIC_DOMAIN
    ? [`https://${process.env.RAILWAY_PUBLIC_DOMAIN}`]
    : []),
  'http://localhost:5173',
  'http://localhost:5174',
];

app.set('trust proxy', 1);

app.use(
  helmet({
    contentSecurityPolicy: false,
  }),
);
app.use(
  cors({
    origin: allowedOrigins,
    credentials: true,
    methods: ['GET', 'POST', 'PUT', 'DELETE'],
  }),
);
app.use(cookieParser());
app.use(express.json({ limit: '64kb' }));

app.get('/api/health', (_req, res) => {
  res.json({ status: 'ok', service: 'sankalp-library-api' });
});

app.use('/api/enquiry', enquiryRouter);
app.use('/api/auth', authRouter);
app.use('/api/student', studentRouter);
app.use('/api/admin', adminRouter);
app.use('/api/admin/ops', adminOpsRouter);
app.use('/api/booking', bookingRouter);
app.use('/api/notifications', notificationsRouter);
app.use('/api/files', filesRouter);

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
    `Sankalp Library API server listening on http://0.0.0.0:${port}`,
  );
});
