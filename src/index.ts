import express, { Request, Response, NextFunction } from 'express';
import dotenv, { DotenvConfigOptions } from "dotenv";
import cors from 'cors';
import cookieParser from 'cookie-parser';
import path from 'path';

const IS_DEV = Boolean(process.env.NODE_ENV === 'dev');

let dotEnvConfig: DotenvConfigOptions = {};

if (IS_DEV) {
  dotEnvConfig.path = path.resolve(__dirname, '..', '.env');
}

// setup env variables
dotenv.config(dotEnvConfig);

// Important load db first to apply mongoose plugins before model will be loaded
import connectDB from './db';
// then import schemas
import profilesRouter from './api/ProfilesRouter';
import commentsRouter from './api/CommentsRouter';
import postsRouter from './api/PostsRouter';
import notificationsRouter from './api/NotificationsRouter';
import postRatingRouter from './api/PostRatingRouter';
import authRouter from './api/AuthRouter';
import usersRouter from './api/UserRouter';
import dashboardRouter from './api/DashboardRouter';
import agentRouter from './api/AgentRouter';
import { ApiError } from './agent/contracts';

// Import middlewares
import loggerMiddleware from "./middlewares/logger";
import authMiddleware from "./middlewares/auth";

// Another imports
import { logServerConnection } from './lib/print';

const app = express();

const corsOrigin = process.env.CORS_ORIGIN || (IS_DEV ? true : undefined);

app.use(cors({
  origin: corsOrigin,
  credentials: true,
}));
app.use(express.json());
app.use(cookieParser());

// Add requests logger
app.use(loggerMiddleware);

app.get('/', (req, res) => {
  return res.json({ message: "Welcome! 'skills-up-server' is working fine!" });
});

// temporary api-point
app.get("/favicon.ico", (req: Request, res: Response) => {
  return res.status(204).end(); // No content, but successful response
});

app.use('/api/agent', agentRouter);
app.use('/api/agent', (
  error: unknown,
  _req: Request,
  res: Response,
  next: NextFunction,
) => {
  if (res.headersSent) {
    next(error);
    return;
  }
  const status = typeof error === 'object' && error && 'status' in error &&
    typeof error.status === 'number' && error.status >= 400 && error.status < 600
    ? error.status
    : 500;
  res.status(status).json(ApiError.parse({
    code: status === 400 ? 'BAD_REQUEST' : 'PROVIDER_ERROR',
    message: status === 400 ? 'Invalid JSON request body.' : 'Agent API request failed.',
  }));
});

app.use('/auth', authRouter);

app.use(authMiddleware).use('/profiles', profilesRouter);
app.use(authMiddleware).use('/comments', commentsRouter);
app.use(authMiddleware).use('/posts', postsRouter);
app.use(authMiddleware).use('/notifications', notificationsRouter);
app.use(authMiddleware).use('/post-rating', postRatingRouter);
app.use(authMiddleware).use('/users', usersRouter);
app.use(authMiddleware).use('/dashboard', dashboardRouter);

const PORT = process.env.PORT || 7000;

async function startup() {
  await connectDB();

  app.listen(PORT, () => {
    logServerConnection(PORT);
  });
}

if (IS_DEV) {
  // start server
  startup();
}

export default async (req: Request, res: Response) => {
  if (!IS_DEV) {
    await connectDB();
  }

  app(req, res);  // Pass the request and response to the Express app
};
