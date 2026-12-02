import express from 'express';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import { createServer as createViteServer } from 'vite';

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PUBLIC_SYNC_PATH = path.resolve(__dirname, 'public', 'exam_sessions_sync.json');
const DIST_SYNC_PATH = path.resolve(__dirname, 'dist', 'exam_sessions_sync.json');

function readSyncFile() {
  try {
    if (fs.existsSync(PUBLIC_SYNC_PATH)) {
      const raw = fs.readFileSync(PUBLIC_SYNC_PATH, 'utf-8');
      return JSON.parse(raw);
    }
    if (fs.existsSync(DIST_SYNC_PATH)) {
      const raw = fs.readFileSync(DIST_SYNC_PATH, 'utf-8');
      return JSON.parse(raw);
    }
  } catch (e) {
    console.error('Error reading exam_sessions_sync.json:', e);
  }
  return null;
}

function writeSyncFile(data) {
  try {
    const jsonStr = JSON.stringify(data);
    const pubDir = path.dirname(PUBLIC_SYNC_PATH);
    if (!fs.existsSync(pubDir)) {
      fs.mkdirSync(pubDir, { recursive: true });
    }
    fs.writeFileSync(PUBLIC_SYNC_PATH, jsonStr, 'utf-8');

    const distDir = path.dirname(DIST_SYNC_PATH);
    if (fs.existsSync(distDir)) {
      fs.writeFileSync(DIST_SYNC_PATH, jsonStr, 'utf-8');
    }
  } catch (e) {
    console.error('Error writing exam_sessions_sync.json:', e);
  }
}

async function startServer() {
  const app = express();
  const PORT = Number(process.env.PORT) || 3000;

  app.use(express.json({ limit: '15mb' }));

  app.get('/api/exam-sessions', (_req, res) => {
    res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate, proxy-revalidate');
    const data = readSyncFile();
    if (data && Array.isArray(data.sessions)) {
      res.json(data);
    } else {
      res.json({ sessions: [], updatedAt: 0 });
    }
  });

  app.post('/api/exam-sessions', (req, res) => {
    const body = req.body;
    if (!body || !Array.isArray(body.sessions)) {
      res.status(400).json({ error: 'Invalid sessions payload' });
      return;
    }
    const payload = {
      sessions: body.sessions,
      updatedAt: typeof body.updatedAt === 'number' ? body.updatedAt : Date.now()
    };
    writeSyncFile(payload);
    res.json({ ok: true, updatedAt: payload.updatedAt });
  });

  const distPath = path.resolve(__dirname, 'dist');
  const isProd = process.env.NODE_ENV === 'production';

  if (!isProd) {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    app.use(express.static(distPath, {
      setHeaders: (res, filePath) => {
        if (filePath.endsWith('exam_sessions_sync.json')) {
          res.setHeader('Cache-Control', 'no-store, no-cache, must-revalidate');
        }
      }
    }));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distPath, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Server running on http://0.0.0.0:${PORT}`);
  });
}

startServer();
