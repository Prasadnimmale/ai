// Load and validate environment configuration BEFORE importing database or route modules
import { env, logAiProviderStartupStatus, validateDatabaseEnv } from './config/env';
import http from 'http';
import express from 'express';
import cors from 'cors';
import helmet from 'helmet';
import rateLimit from 'express-rate-limit';
import jwt from 'jsonwebtoken';
import { Server as SocketIOServer } from 'socket.io';
import swaggerUi from 'swagger-ui-express';
import { testDatabaseConnection } from './database/connection';
import { agentBridge } from './automation/agentBridge';
import { getAiServiceStatus } from './ai/llmService';
import { errorHandler } from './middleware/errorHandler';
import { swaggerSpec } from './docs/swagger';
import authRoutes from './routes/authRoutes';
import chatRoutes from './routes/chatRoutes';
import dashboardRoutes from './routes/dashboardRoutes';
import settingsRoutes from './routes/settingsRoutes';
import { AuthUser } from './types';

const app = express();
const server = http.createServer(app);

const io = new SocketIOServer(server, {
  cors: {
    origin: env.frontendUrl,
    methods: ['GET', 'POST', 'PATCH', 'DELETE'],
    credentials: true,
  },
});

// Initialize desktop agent Socket.IO bridge (/agent namespace)
agentBridge.initialize(io);

// Frontend real-time Socket.IO connection
io.on('connection', (socket) => {
  const token = socket.handshake.auth?.token;
  if (typeof token === 'string' && token.length > 0) {
    try {
      const user = jwt.verify(token, env.jwtSecret) as AuthUser;
      socket.join(`user:${user.id}`);
    } catch {
      // Allow public status subscription but no private user room
    }
  }
  socket.emit('system:agent_status', agentBridge.getStatus());
});

app.use(helmet({ contentSecurityPolicy: false }));
app.use(
  cors({
    origin: env.frontendUrl,
    credentials: true,
  })
);
app.use(express.json({ limit: '1mb' }));

const apiLimiter = rateLimit({
  windowMs: 60 * 1000,
  max: 120,
  standardHeaders: true,
  legacyHeaders: false,
});
app.use('/api', apiLimiter);

app.get('/api/health', async (_req, res) => {
  const db = await testDatabaseConnection();
  res.json({
    service: 'jarvis-backend',
    status: db.connected ? 'ok' : 'degraded',
    timestamp: new Date().toISOString(),
    database: db,
    ai: getAiServiceStatus(),
    desktopAgent: agentBridge.getStatus(),
  });
});

app.use('/api/docs', swaggerUi.serve, swaggerUi.setup(swaggerSpec));
app.use('/api/auth', authRoutes);
app.use('/api/chat', chatRoutes);
app.use('/api/dashboard', dashboardRoutes);
app.use('/api/settings', settingsRoutes);

app.use(errorHandler);

try {
  validateDatabaseEnv();
  logAiProviderStartupStatus();
} catch (err) {
  console.error(`[Startup Error] ${err instanceof Error ? err.message : err}`);
  process.exit(1);
}

server.listen(env.port, async () => {
  console.log(`[JARVIS Backend] Running on http://localhost:${env.port}`);
  console.log(`[JARVIS Backend] Swagger API Docs: http://localhost:${env.port}/api/docs`);
  const dbCheck = await testDatabaseConnection();
  if (dbCheck.connected) {
    console.log(`[JARVIS Backend] MySQL connection verified (${env.db.user}@${env.db.host}:${env.db.port}/${env.db.name})`);
  } else {
    console.error(`[JARVIS Backend] MySQL connection failed: ${dbCheck.error}`);
  }
});
