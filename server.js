// ============================================
// ГЛАВНЫЙ СЕРВЕР — BrawlGame
// Node.js + Express + Socket.IO
// ============================================

import express from 'express';
import { createServer } from 'http';
import { Server } from 'socket.io';
import { fileURLToPath } from 'url';
import { createRequire } from 'module';
import path from 'path';

// CJS require для серверных игровых модулей
const require = createRequire(import.meta.url);
const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

// Импортируем CJS игровые модули
const GameManager = require('./game/GameManager.cjs');

// ============================================
// ИНИЦИАЛИЗАЦИЯ EXPRESS + HTTP + SOCKET.IO
// ============================================
const app = express();
const server = createServer(app);

const io = new Server(server, {
  cors: {
    origin: '*',
    methods: ['GET', 'POST']
  },
  transports: ['websocket', 'polling'],
  perMessageDeflate: {
    zlibDeflateOptions: { chunkSize: 1024, memLevel: 7, level: 3 },
    zlibInflateOptions: { chunkSize: 10 * 1024 },
    threshold: 1024
  },
  pingTimeout: 60000,
  pingInterval: 25000,
  maxHttpBufferSize: 1e5,
});

const PORT = process.env.PORT || 3000;

// ============================================
// СТАТИЧЕСКИЕ ФАЙЛЫ
// ============================================
app.use(express.static(path.join(__dirname, 'public'), {
  // Умеренный кеш, чтобы после деплоя клиент быстрее получал свежие файлы.
  maxAge: '5m',
  etag: true,
}));

app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'public', 'index.html'));
});

app.get('/health', (req, res) => {
  res.json({
    status: 'ok',
    uptime: Math.round(process.uptime()),
    memory: Math.round(process.memoryUsage().heapUsed / 1024 / 1024) + 'MB',
    ...(gameManager ? gameManager.getServerStats() : {})
  });
});

// ============================================
// ИГРОВОЙ МЕНЕДЖЕР
// ============================================
let gameManager = null;

io.on('connection', (socket) => {
  console.log(`[Server] Подключение: ${socket.id} (${socket.handshake.address})`);
  if (gameManager) {
    gameManager.onPlayerConnect(socket);
  }
});

// ============================================
// ЗАПУСК
// ============================================
server.listen(PORT, '0.0.0.0', () => {
  console.log(`
  ╔══════════════════════════════════════╗
  ║     ⚔️  BrawlGame Server ⚔️          ║
  ║  Порт: ${String(PORT).padEnd(29)}║
  ║  Env:  ${(process.env.NODE_ENV || 'development').padEnd(28)}║
  ║  URL:  http://localhost:${String(PORT).padEnd(22)}║
  ╚══════════════════════════════════════╝
  `);
  gameManager = new GameManager(io);
});

// ============================================
// GRACEFUL SHUTDOWN
// ============================================
function shutdown() {
  console.log('[Server] Завершение работы...');
  if (gameManager) gameManager.stop();
  server.close(() => {
    console.log('[Server] Сервер остановлен');
    process.exit(0);
  });
  setTimeout(() => process.exit(1), 10000);
}

process.on('SIGTERM', shutdown);
process.on('SIGINT', shutdown);

process.on('uncaughtException', (err) => {
  console.error('[Server] Необработанное исключение:', err.message, err.stack);
});

process.on('unhandledRejection', (reason) => {
  console.error('[Server] Необработанное отклонение:', reason);
});
