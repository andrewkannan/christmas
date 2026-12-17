import path from 'node:path';
import fs from 'node:fs';
import { fileURLToPath } from 'node:url';
import express from 'express';
import { ArcadeDatabase } from './db.ts';
import { createApiRouter } from './routes.ts';
import { getConfiguredTeamPin } from './auth.ts';
import { connectPostgresFromEnv, resolvePostgresConnectionUrl } from './postgres.ts';

const __dirname = path.dirname(fileURLToPath(import.meta.url));
const envPath = path.resolve(__dirname, '../.env');
if (fs.existsSync(envPath) && typeof process.loadEnvFile === 'function') {
  process.loadEnvFile(envPath);
}
if (process.argv.includes('--production') && !process.env.NODE_ENV) {
  process.env.NODE_ENV = 'production';
}

export function createApp(
  dbPath = process.env.DB_PATH || './data/christmas.db',
  options: { now?: () => number } = {}
) {
  const app = express();
  const db = new ArcadeDatabase(dbPath, options);

  app.disable('x-powered-by');
  app.use((_req, res, next) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  app.use(express.json({ limit: '512kb' }));
  app.use('/api', createApiRouter(db, options));

  const distDir = path.resolve(__dirname, '../dist');
  if (fs.existsSync(distDir)) {
    const indexPath = path.join(distDir, 'index.html');
    const cachedIndexHtml = fs.existsSync(indexPath) ? fs.readFileSync(indexPath, 'utf8') : '';
    const sgIndexHtml = cachedIndexHtml
      .replaceAll(
        'Jesus, the King of Glory · A Bilingual Christmas Celebration | CCCJB Bilingual',
        'A Christmas Celebration · Singapore | CCC SG Bilingual'
      )
      .replaceAll(
        'CCCJB Bilingual · Jesus, the King of Glory',
        'CCC SG Bilingual · Jesus, the King of Glory'
      )
      .replaceAll(
        'Jesus, the King of Glory · A Bilingual Christmas Celebration',
        'A Christmas Celebration · Jesus, the King of Glory (Singapore)'
      )
      .replaceAll(
        'You’re warmly invited to our Bilingual Christmas Celebration on Thursday, 24 December 2026 at 7:30 PM — Menara Zurich, Level 8 (Auditorium 3), Johor Bahru.',
        'Singapore, Christmas is calling! Join us on Saturday, 19 December 2026 at 6:00 PM — Yuanju Wellness, 12 Arumugam Road, #01-01A, Singapore 409958 (Nearest MRT: MacPherson MRT, 200 m).'
      );

    app.use(express.static(distDir, { index: false }));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        next();
        return;
      }
      res.setHeader('Cache-Control', 'no-cache');
      const lowerPath = req.path.toLowerCase();
      if (
        sgIndexHtml &&
        (lowerPath.startsWith('/sggame') || lowerPath.startsWith('/sgregister'))
      ) {
        res.type('html').send(sgIndexHtml);
        return;
      }
      if (cachedIndexHtml) {
        res.type('html').send(cachedIndexHtml);
        return;
      }
      res.sendFile(indexPath);
    });
  }

  return { app, db };
}

export async function initDatabasePersistence(
  db: ArcadeDatabase,
  env: NodeJS.ProcessEnv = process.env
): Promise<void> {
  const pgUrl = resolvePostgresConnectionUrl(env);
  if (!pgUrl) {
    if (env.RAILWAY_ENVIRONMENT || env.RAILWAY_PROJECT_ID || env.NODE_ENV === 'production') {
      console.warn(
        '⚠️  No DATABASE_URL detected — falling back to container-local SQLite. Link DATABASE_URL=${{Postgres.DATABASE_URL}} on your Railway Web service so deploys never reset your database.'
      );
    }
    return;
  }

  try {
    const adapter = await connectPostgresFromEnv(env);
    if (adapter) {
      const counts = await db.attachRemoteAdapter(adapter);
      console.log(
        `🐘 PostgreSQL persistence active (${counts.hydratedLeads} contacts, ${counts.hydratedEvents} events, ${counts.hydratedRuns} runs hydrated).`
      );
    }
  } catch (err) {
    const rawMsg = err instanceof Error ? err.message : 'Connection failed';
    const safeMsg = rawMsg.replace(/\/\/([^:/@]+):([^@]+)@/g, '//$1:***@');
    console.error('❌ PostgreSQL startup connection failed:', safeMsg);
    db.setStartupWarning(
      'DATABASE_URL was detected, but connecting to PostgreSQL failed on startup. Verify your Railway Postgres service is running and DATABASE_URL=${{Postgres.DATABASE_URL}} is up to date.'
    );
  }
}

const isMainModule =
  process.argv[1] && path.resolve(process.argv[1]) === path.resolve(fileURLToPath(import.meta.url));

if (isMainModule) {
  const port = Number(process.env.PORT || 3001);
  const { app, db } = createApp();

  void initDatabasePersistence(db).finally(() => {
    const server = app.listen(port, () => {
      console.log(`🎄 Christmas Pocket Arcade server running on http://localhost:${port}`);
      if (process.env.NODE_ENV !== 'production' && !process.env.TEAM_PIN) {
        console.log(
          `🔐 Dev Team Dashboard PIN: ${getConfiguredTeamPin()} (set TEAM_PIN in .env for production)`
        );
      }
    });

    let shuttingDown = false;
    const shutdown = (signal: string) => {
      if (shuttingDown) return;
      shuttingDown = true;
      console.log(`🛑 Received ${signal}, flushing database writes before exit...`);
      server.close(() => {
        void db.closeAsync().finally(() => process.exit(0));
      });
      setTimeout(() => {
        void db.closeAsync().finally(() => process.exit(0));
      }, 5000).unref();
    };

    process.on('SIGTERM', () => shutdown('SIGTERM'));
    process.on('SIGINT', () => shutdown('SIGINT'));
  });
}
