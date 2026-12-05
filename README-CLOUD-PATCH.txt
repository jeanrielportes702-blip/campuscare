# CampusCare Cloud Patch Files

Drop these files into your CampusCare project folder (`campuscare3.0`) before pushing to GitHub and deploying on Render:

1. `backend/config/database.js` — Replaces your local-only `database.js` so it supports `DB_PORT` (such as `4000` for TiDB Cloud) and TLS/SSL connections when `DB_SSL=true`.
2. `.gitignore` — Keeps `node_modules/` and `.env` out of your GitHub repository.
