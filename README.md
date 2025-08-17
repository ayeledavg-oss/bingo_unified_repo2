# Bingo Unified Repo (Bootstrap Admin, Vercel-ready)

**Admin login:** `admin` / `admin123` (stored in Firestore, plain text).

## Deploy (Vercel)
1. Push this folder to GitHub (repo root must contain `vercel.json` and `package.json`).
2. Import in Vercel.
3. Set env vars: `FIREBASE_PROJECT_ID`, `FIREBASE_CLIENT_EMAIL`, `FIREBASE_PRIVATE_KEY` (use `\n` for newlines).
4. Open `/admin` to manage settings. Collections/Docs are created automatically on first open.

## Deploy Bot (Railway/Render)
1. New Project → Deploy from GitHub.
2. Start command: `node telegram_bot/bot.js` (Procfile provided).
3. Env vars: `TELEGRAM_BOT_TOKEN`, `WEB_APP_URL` (your Vercel URL), `API_BASE` (same as WEB_APP_URL).

## Endpoints
- `/api/index.js` – health check
- `/api/admin.js/login` – POST {username,password}
- `/api/admin.js/settings` – GET/POST
- `/api/admin.js/player-stats` – GET
- `/api/admin.js/add-balance` – POST {playerId, amount}
- `/api/admin.js/ban` – POST {playerId, banned}
- `/api/game.js?action=status|join|start|draw` – GET/POST