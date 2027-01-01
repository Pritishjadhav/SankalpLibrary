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
import { getAllowedOrigins } from './utils/origins';

export function createApp() {
  const app = express();

  app.set('trust proxy', 1);

  app.use(
    helmet({
      contentSecurityPolicy: false,
    }),
  );
  app.use(
    cors({
      origin: (origin, callback) => {
        if (!origin) {
          callback(null, true);
          return;
        }
        const allowedOrigins = getAllowedOrigins();
        if (allowedOrigins.includes(origin)) {
          callback(null, true);
        } else {
          callback(null, false);
        }
      },
      credentials: true,
      methods: ['GET', 'POST', 'PUT', 'DELETE'],
    }),
  );
  app.use(cookieParser());
  app.use(express.json({ limit: '64kb' }));

  app.use('/api', (req, res, next) => {
    if (req.path !== '/health') {
      res.setHeader(
        'Cache-Control',
        'private, no-store, no-cache, must-revalidate',
      );
      res.setHeader('Pragma', 'no-cache');
    }
    next();
  });

  app.get('/api/health', (_req, res) => {
    res.json({ status: 'ok', service: 'sankalp-abhyasika-api' });
  });

  app.use('/api/enquiry', enquiryRouter);
  app.use('/api/auth', authRouter);
  app.use('/api/student', studentRouter);
  app.use('/api/admin', adminRouter);
  app.use('/api/admin/ops', adminOpsRouter);
  app.use('/api/booking', bookingRouter);
  app.use('/api/notifications', notificationsRouter);
  app.use('/api/files', filesRouter);

  app.use(
    (
      err: unknown,
      _req: express.Request,
      res: express.Response,
      _next: express.NextFunction,
    ) => {
      console.error('[Express Error]:', err);
      if (res.headersSent) return;
      res.status(500).json({
        success: false,
        message: 'Internal server error. Please try again.',
      });
    },
  );

  return app;
}
