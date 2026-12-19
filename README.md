# JARVIS — Personal AI Voice & Desktop Automation Assistant

A complete, full-stack, bilingual (**English & Telugu-English**) personal AI assistant built with **Next.js (App Router)**, **React**, **TypeScript**, **Tailwind CSS**, **Framer Motion**, **Node.js**, **Express**, **Socket.IO**, **MySQL**, and **Playwright**.

> **Zero Python:** 100% TypeScript & Node.js across frontend, backend, and local Windows desktop agent.

---

## Architecture Overview

```text
┌───────────────────────────────────────┐
│   Next.js Futuristic Frontend (3000)  │
│  • AI Chat + Bilingual Voice (WebAPI) │
│  • Telemetry Dashboard & Audit Logs   │
│  • Allowlist & Security Settings      │
└──────────────┬────────────────────────┘
               │ HTTPS REST + Socket.IO (JWT Auth)
               ▼
┌───────────────────────────────────────┐        ┌──────────────────────────┐
│   Node.js + Express Backend (5000)    │◄──────►│   MySQL 8.0 (jarvis_ai)  │
│  • Bilingual AI Intent Engine         │        │  8 Normalized Tables     │
│  • Optional OpenAI / Gemini Support   │        └──────────────────────────┘
│  • Allowlist & Confirmation Guard     │
│  • Swagger API Docs (/api/docs)       │
└──────────────┬────────────────────────┘
               │ Socket.IO /agent Namespace (AGENT_SECRET_TOKEN)
               ▼
┌───────────────────────────────────────┐
│  Local Windows Desktop Agent (Win32)  │
│  • Playwright Chromium Automation     │
│  • Safe child_process (shell: false)  │
│  • Local Allowlist + Emergency Stop   │
└───────────────────────────────────────┘

```

---

## Folder Structure

```text
jarvis-ai/
  frontend/
    app/                # Next.js App Router pages & global futuristic theme
    components/         # JarvisCoreVisualizer, AuthPortal, ChatWorkspace, DashboardView, ActivityLogsView, SettingsView
    hooks/              # useVoiceAssistant (Web Speech API + TTS), useJarvisSocket
    services/           # Typed REST API client
    types/              # Shared TypeScript interfaces
  backend/
    src/
      ai/               # Bilingual intentEngine.ts + OpenAI/Gemini llmService.ts
      automation/       # commandProcessor.ts + Socket.IO agentBridge.ts
      config/           # Environment loader
      controllers/      # Auth, Chat, Dashboard, Settings controllers
      database/         # MySQL2 pool, schema init, user allowlist seeder
      docs/             # OpenAPI 3.0 Swagger specification
      middleware/       # JWT authMiddleware & Zod/AppError errorHandler
      routes/           # Express routers
      services/         # Business logic & audit logger
  desktop-agent/
    src/
      applications/     # Windows app launcher, folder opener, safe taskkill
      browser/          # Playwright browser automation controller
      security/         # Local allowlist, path & URL validators
      services/         # Socket.IO desktop agent client
  database/
    schema.sql          # Full MySQL schema (8 tables with FKs & indexes)
  .env.example
  package.json
  README.md
```

---

## Example Commands (English & Telugu-English)

- `"Open YouTube"` / `"YouTube open cheyi"`
- `"Search React tutorials on YouTube"`
- `"YouTube lo Java tutorials search cheyi"`
- `"Google lo Next.js docs search cheyi"`
- `"Open Instagram"` / `"Open Gmail"` / `"Open GitHub"` / `"Open LinkedIn"` / `"Open Facebook"` / `"Open ChatGPT"`
- `"Open VS Code"` / `"VS Code open cheyi"`
- `"Open Notepad"` / `"Open Calculator"` / `"Open File Explorer"`
- `"Open my project folder"` / `"Project folder open cheyi"`
- `"Close Notepad"` *(triggers explicit Confirmation prompt before execution)*
- `"Tell me today's date"` / `"Eeroju date enti?"`
- `"What is JavaScript?"` / `"React ante enti?"`
- `"Stop automation"` / **Emergency Stop** button in sidebar

---

## Prerequisites

- **Node.js 20+** (`node -v`)
- **MySQL 8.0+** (and optionally **MySQL Workbench**)
- **Windows 10 / 11** (for running the local Desktop Agent)
- **Google Chrome or Microsoft Edge** (for Web Speech API voice recognition)

---

## Step 1: Installation

From the root `jarvis-ai` folder:

```powershell
npm run install:all
```

Install Playwright's Chromium browser for the local desktop agent:

```powershell
npm --prefix desktop-agent run install:browsers
```

---

## Step 2: Environment Variables

1. Copy `.env.example` to `backend/.env` and `desktop-agent/.env`.
2. Update `DB_USER`, `DB_PASSWORD`, `JWT_SECRET`, and `AGENT_SECRET_TOKEN` (ensure `AGENT_SECRET_TOKEN` matches between `backend/.env` and `desktop-agent/.env`).
3. Create `frontend/.env.local` with **only** public URLs (never put API keys or secrets in frontend):

```env
NEXT_PUBLIC_API_URL=http://localhost:5000/api
NEXT_PUBLIC_SOCKET_URL=http://localhost:5000
```

4. *(Optional)* Add `OPENAI_API_KEY` or `GEMINI_API_KEY` in `backend/.env` if you want LLM-powered open-ended Q&A in addition to the built-in Bilingual Intent Engine.

---

## Step 3: Initialize MySQL Database

### Option A — Automated CLI Script
```powershell
npm run db:init
```

### Option B — MySQL Workbench
1. Open **MySQL Workbench** and connect to your local MySQL server.
2. Open `database/schema.sql`.
3. Execute the script to create the `jarvis_ai` database and all 8 tables (`users`, `conversations`, `messages`, `commands`, `automation_logs`, `user_settings`, `approved_applications`, `approved_websites`).

---

## Step 4: Run Each Service Separately

Open **3 separate PowerShell terminals** in `jarvis-ai/`:

### Terminal 1 — Backend API & Socket.IO Hub (`http://localhost:5000`)
```powershell
npm run dev:backend
```
- Swagger API Docs: `http://localhost:5000/api/docs`
- Health Check: `http://localhost:5000/api/health`

### Terminal 2 — Local Windows Desktop Agent
```powershell
npm run dev:agent
```
You should see:
`[JARVIS Desktop Agent] Connected to http://localhost:5000/agent as "windows-local-primary"`

### Terminal 3 — Next.js Frontend (`http://localhost:3000`)
```powershell
npm run dev:frontend
```
Open `http://localhost:3000` in Chrome or Edge, create an account, and start chatting or speaking with JARVIS!

---

## Security Controls

- **JWT + bcrypt** password hashing (never plain text).
- **Zero arbitrary shell execution**: `child_process.spawn` runs with `shell: false` and strict executable/process allowlists.
- **Dual Allowlist Validation**: Both the Backend (`MySQL`) and the Local Desktop Agent independently enforce approved websites, applications, and folder paths.
- **Explicit Confirmation Flow**: Closing applications or sensitive actions pause in `awaiting_confirmation` state until you click **Approve & Execute**.
- **Emergency Stop**: Clicking **Emergency Stop Automation** immediately aborts active Playwright tasks.
- **Login / CAPTCHA Respect**: Playwright detects login walls and CAPTCHA challenges and reports them cleanly without bypassing.
- **Screen Capture Permission**: Disabled by default (`allow_screen_capture = false`) and requires explicit user opt-in.

---

## Deployment Guide

1. **Frontend (Vercel)**:
   - Import `jarvis-ai/frontend` into Vercel.
   - Set environment variables:
     - `NEXT_PUBLIC_API_URL=https://your-backend-domain.com/api`
     - `NEXT_PUBLIC_SOCKET_URL=https://your-backend-domain.com`
2. **Backend + MySQL (Railway, Render, DigitalOcean, or AWS)**:
   - Provision a managed MySQL 8.0 database and run `database/schema.sql`.
   - Deploy `jarvis-ai/backend` with `npm run build` and `npm start`.
   - Set `FRONTEND_URL`, `DB_*`, `JWT_SECRET`, `AGENT_SECRET_TOKEN`, and optional `OPENAI_API_KEY` / `GEMINI_API_KEY`.
3. **Local Windows Desktop Agent (Always Local)**:
   - Never deploy `desktop-agent/` to Vercel or a cloud server.
   - Run `desktop-agent/` on your own Windows PC with `BACKEND_URL=https://your-backend-domain.com` and the matching `AGENT_SECRET_TOKEN`.


**install backend folder**
   npm install playwright
   npx playwright install chromium
