import { existsSync } from 'node:fs';
import { createServer, type Server as HttpServer } from 'node:http';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import express, { type Express } from 'express';
import { Server as SocketIOServer } from 'socket.io';
import { SqliteRoomStore } from './db.js';
import { attachBingoSocket } from './socket.js';

const __dirname = dirname(fileURLToPath(import.meta.url));
const DEFAULT_DB_PATH = resolve(process.env.DB_PATH || join(__dirname, '..', 'data', 'bingo.db'));
const DEFAULT_STATIC_DIR = resolve(join(__dirname, '..', 'dist'));

export interface AppServerBundle {
  app: Express;
  httpServer: HttpServer;
  io: SocketIOServer;
  store: SqliteRoomStore;
}

export function createAppServer(options?: {
  dbPath?: string;
  staticDir?: string;
}): AppServerBundle {
  const dbPath = options?.dbPath ?? DEFAULT_DB_PATH;
  const staticDir = options?.staticDir ?? DEFAULT_STATIC_DIR;

  const store = new SqliteRoomStore(dbPath);
  const app = express();
  app.disable('x-powered-by');

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      service: 'brintell-bingo-3d',
      timestamp: new Date().toISOString(),
    });
  });

  if (existsSync(join(staticDir, 'index.html'))) {
    app.use(express.static(staticDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api') || req.path.startsWith('/socket.io')) {
        next();
        return;
      }
      res.sendFile(join(staticDir, 'index.html'));
    });
  }

  const httpServer = createServer(app);
  const corsOrigin =
    process.env.CORS_ORIGIN || (process.env.NODE_ENV === 'production' ? false : true);
  const io = new SocketIOServer(httpServer, {
    maxHttpBufferSize: 10_000, // as mensagens do jogo têm poucas centenas de bytes
    cors: {
      origin: corsOrigin,
      methods: ['GET', 'POST'],
    },
  });

  attachBingoSocket(io, store);

  return { app, httpServer, io, store };
}

const isDirectExecution =
  process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href;

if (isDirectExecution) {
  const port = Number(process.env.PORT || 3000);
  const { httpServer, io, store } = createAppServer();

  httpServer.listen(port, '0.0.0.0', () => {
    console.log(`[Brintell Bingo 3D] Servidor online na porta ${port}`);
  });

  const shutdown = () => {
    const forceExit = setTimeout(() => {
      store.close();
      process.exit(1);
    }, 5000);
    forceExit.unref();

    io.close(() => {
      httpServer.close(() => {
        store.close();
        process.exit(0);
      });
    });
  };

  process.on('SIGINT', shutdown);
  process.on('SIGTERM', shutdown);
}
