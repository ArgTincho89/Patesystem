[Español](README.md) | **English**

# PateSystem

Multi-user personal finance tool. Installable PWA.

## Local development

```bash
# Install dependencies
npm install

# Create the .env file
cp .env.example .env
# Edit .env with your values

# Start in development mode
npm run dev
```

The app runs at http://localhost:3000

## Environment variables

| Variable | Description | Default |
|---|---|---|
| `SESSION_SECRET` | Secret used to sign cookies | (dev fallback) |
| `APP_URL` | Base URL of the app | http://localhost:3000 |
| `DATA_DIR` | Directory of the JSON DB | ./data |
| `PORT` | Server port | 3000 |
| `SMTP_HOST` | SMTP host | smtp.gmail.com |
| `SMTP_PORT` | SMTP port | 587 |
| `SMTP_USER` | SMTP user | |
| `SMTP_PASS` | SMTP password | |
| `SMTP_FROM` | Sender email | no-reply@patesystem.com |

## Tests

```bash
npm test                    # Run tests
npm run test:coverage       # With coverage
```

## Deploying to Fly.io

```bash
# Create the app
fly apps create patesystem

# Create the volume
fly volumes create patesystem_data --region iad --size 1

# Set secrets
fly secrets set SESSION_SECRET="$(openssl rand -hex 32)" \
  SMTP_HOST="..." SMTP_PORT="587" SMTP_USER="..." SMTP_PASS="..." \
  SMTP_FROM="no-reply@patesystem.com" \
  APP_URL="https://patesystem.fly.dev" \
  DATA_DIR="/data" \
  --app patesystem

# Deploy
fly deploy
```

Automatic deployment runs on every push to `master` via GitHub Actions.

## Structure

```
src/
  server.js        # Entry point
  app.js           # Express config
  config.js        # Env vars
  db/jsondb.js     # Flat JSON DB
  db/seed.js       # Default categories
  middleware/       # Auth + error handler
  routes/          # REST API
  services/        # Email + cron
public/
  index.html       # SPA shell
  css/             # Styles (custom properties)
  js/              # Vanilla JS frontend
    pages/         # Pages (login, home, summary, trends)
    components/    # Reusable components
    utils/         # Helpers
tests/             # Jest + Supertest
```
