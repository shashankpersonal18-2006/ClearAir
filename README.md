# ClearAir — Urban Air Quality Assistant

ClearAir is a responsive, multilingual urban air quality and winter smog assistant built with React, TypeScript, Tailwind CSS, Express (local/Node.js runtime), and Cloudflare Workers (`worker.ts` + `wrangler.jsonc`). It pairs live Open-Meteo air quality and boundary-layer weather telemetry with indoor exposure modeling, push alert thresholds, and optional AI coaching.

## Key Features

- **Seven Dedicated Views**:
  1. **Today**: Live or simulated PM2.5 / US AQI gauge, outdoor-vs-indoor estimates, cigarette-equivalent metric, 6-card household traffic-light activity guide, next-24-hour curve, 5-day outlook, and time-of-day routine.
  2. **My plan**: Interactive clean-air action checklist with category filters (`All`, `Daily routine`, `Indoor air`, `Sustainable`), personal exposure notes, and custom action creation.
  3. **Indoor air**: Multi-state indoor infiltration comparison, room volume & CADR purifier calculator, **Smog Lens** photo inspection, room-by-room guide, and myth debunking.
  4. **Community**: Nearby hospital/pharmacy/clean-air shelter lookup via OpenStreetMap, shareable/printable air alert cards, civic letter writer, and persistent push alert threshold + quiet-hours controls.
  5. **Impact**: Streak & CO2 metrics, 7-day habit bar chart, 8 unlockable milestones, and an interactive exposure **What-if simulator**.
  6. **Ask coach**: Grounded conversational assistant with starter prompts and household context.
  7. **Data & method**: Full documentation of Open-Meteo APIs, US EPA AQI & WHO benchmarks, and editable indoor infiltration/mask/transport parameters.
- **AQI, PM2.5 & PM10 Simulation + Manual Input**: Switch between **Live data**, smog presets (`PM2.5 20`, `60`, `150`, `320`), or **Custom** manual AQI / PM2.5 / PM10 readings.
- **14 Languages + Light/Dark Themes**: Native UI labels, AQI categories, voice read-aloud locale, and AI responses across English, Hindi, Bengali, Tamil, Telugu, Marathi, Gujarati, Kannada, Malayalam, Punjabi, Simplified Chinese, Polish, German, and Spanish.
- **Security & Accessibility**: Zero client-side secrets (all AI calls run through `/api/*`), HTML escaping/text sanitization, safe URL protocol checks, semantic landmarks, explicit `<label>` bindings, and visible keyboard `:focus-visible` outlines.

## Project Structure

```text
├── src/
│   ├── components/       # Today, MyPlan, IndoorAir, Community, Impact, AskCoach, DataMethod, SidebarLayout
│   ├── i18n/             # 14-language translations and AQI category localizations
│   ├── utils/            # airCalculations.ts, alerts.ts, preferences.ts, security.ts
│   └── types/            # Shared TypeScript interfaces
├── worker/api.ts         # Cloudflare Workers / Pages Functions API handler (Gemini + free-tier Workers AI fallback)
├── worker.ts             # Cloudflare Worker entry point serving static assets + /api/*
├── server.ts             # Node.js / Express + Vite dev & production server
├── tests/clearair.test.ts# Automated unit tests using node:test
└── wrangler.jsonc        # Cloudflare Workers configuration (Assets + AI binding)
```

## Local Setup & Verification

**Prerequisites:** Node.js 20+ (tested on Node 22).

1. Install dependencies:
   ```bash
   npm install
   ```
2. Optional for AI endpoints locally — create `.env` from `.env.example` and add your Gemini key (never commit `.env`):
   ```bash
   cp .env.example .env
   ```
3. Run the development server (serves frontend + API on `http://localhost:3000`):
   ```bash
   npm run dev
   ```
4. Run unit tests, TypeScript check, and production build:
   ```bash
   npm test
   npm run lint
   npm run build
   ```

## Pushing to GitHub

1. Initialize Git (if not already a repo) and verify `.env` and `node_modules` stay ignored by `.gitignore`:
   ```bash
   git init
   git status
   ```
2. Commit and push to your GitHub repository:
   ```bash
   git add .
   git commit -m "Initial ClearAir web application"
   git branch -M main
   git remote add origin https://github.com/<your-username>/<your-repo>.git
   git push -u origin main
   ```

## Deploying to Cloudflare Workers

ClearAir ships with `wrangler.jsonc` configured for Cloudflare Workers Static Assets (`dist/`), SPA fallback routing, `/api/*` routed to `worker.ts`, and a free-tier **Workers AI** binding (`AI`) as an automatic fallback when no Gemini secret is configured.

1. Authenticate Wrangler with your Cloudflare account:
   ```bash
   npx wrangler login
   ```
2. Preview locally in the Workers runtime:
   ```bash
   npm run cf:dev
   ```
3. *(Optional, recommended for best multilingual/vision quality)* Add your Gemini API key as an encrypted Cloudflare secret:
   ```bash
   npx wrangler secret put GEMINI_API_KEY
   ```
   Or in the **Cloudflare Dashboard**: go to **Workers & Pages** → select `clearair` → **Settings** → **Variables and Secrets** → **Add** → choose **Secret** → set name `GEMINI_API_KEY` → save and redeploy.
4. Build and deploy to Cloudflare Workers:
   ```bash
   npm run cf:deploy
   ```
