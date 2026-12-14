# FlowForge — Visual Workflow Automation Platform

**FlowForge** is an original full-stack visual workflow automation platform built on the **MERN** stack (MongoDB, Express.js, React, Node.js). It enables users to visually design, connect, execute, and monitor automated workflows using a drag-and-drop React Flow canvas without manually writing backend orchestration code.

- **Developer:** Megaraj Srivagesh ([@srivagesh](https://github.com/srivagesh))
- **Repository:** https://github.com/srivagesh/FlowForge
- **License:** MIT

---

## Core Features

1. **Authentication & Security:** JWT + `bcryptjs` registration and login, Zod request validation, Helmet security headers, and per-user resource isolation.
2. **Automation Dashboard:** Live KPI cards (Total Workflows, Active Workflows, Total Executions, Success Rate), search & status filters, recent execution feed, and one-click sample workflow seeding.
3. **Drag-and-Drop Visual Workflow Builder:** Powered by `@xyflow/react` (React Flow) + Zustand with custom memoized node cards, typed connection handles, minimap, zoom/pan controls, and a live Node Inspector panel.
4. **5 Core Node Types:**
   - **Trigger:** Manual test run or public Webhook (`POST /api/webhooks/:workflowId/:token`) with custom sample JSON payload.
   - **Condition:** Evaluates `equals`, `notEquals`, `contains`, `gt`, `lt`, `gte`, `lte`, and `exists` against upstream context and branches down `true` or `false` handles.
   - **HTTP Request:** Executes `GET`/`POST`/`PUT`/`PATCH`/`DELETE` requests with `{{template}}` interpolation, headers, JSON body, timeout enforcement, and metadata-IP SSRF protection.
   - **Delay:** Bounded async timer pause between nodes.
   - **Action:** `log` and `transform` nodes supporting `{{trigger.*}}` and `{{steps.<nodeId>.*}}` template interpolation.
5. **DAG Workflow Execution Engine:** Validates workflows as directed acyclic graphs (rejecting cycles, self-loops, and dangling edges), traverses active branches, marks skipped branches, captures per-node input/output/duration/errors, and updates workflow statistics.
6. **Realtime Monitoring & Execution History:** Socket.IO streams live node & execution status directly onto the visual canvas and execution logs viewer (with automatic polling fallback for serverless environments).
7. **Queue Abstraction (BullMQ + Redis / In-Process Fallback):** Uses BullMQ over Redis when `REDIS_URL` is configured, and cleanly falls back to an in-process async dispatcher for zero-friction local development.
8. **Workflow Lifecycle Controls:** Activate/deactivate workflows (enforced on webhooks), duplicate workflows, and delete workflows with cascading execution cleanup.

---

## Architecture

```text
┌────────────────────────────────────────────────────────────────────┐
│  Frontend (client/) — React 18 + Vite + Tailwind CSS v4            │
│  • Zustand Stores (authStore, workflowStore)                       │
│  • React Flow Canvas + Custom Memoized Nodes + Node Inspector      │
│  • Axios API Client + Socket.IO Client (with polling fallback)     │
└───────────────────────────────┬────────────────────────────────────┘
                                │ REST (JWT) + WebSockets
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│  Backend (server/) — Node.js + Express + Zod + Mongoose            │
│  • Auth, Workflow CRUD + DAG Validator, Execution & Webhook APIs   │
│  • Execution Dispatcher: BullMQ + Redis OR In-Process Async Driver │
│  • WorkflowEngine: Topological Branching + Template Interpolation  │
│  • Socket.IO Server (Authenticated User & Execution Rooms)         │
└───────────────┬───────────────────────────────────┬────────────────┘
                │                                   │
                ▼                                   ▼
         MongoDB (Mongoose)               Redis (Optional / BullMQ)
```

---

## Folder Structure

```text
FlowForge/
├── client/                     # React + Vite + Tailwind + React Flow frontend
│   ├── src/
│   │   ├── api/                # Axios client & domain API modules
│   │   ├── components/         # Navbar, ProtectedRoute, StatsCards, Editor nodes/palette/inspector
│   │   ├── pages/              # Login, Register, Dashboard, WorkflowEditor, Executions
│   │   ├── store/              # Zustand state stores
│   │   └── utils/              # Socket.IO client helper
│   └── vercel.json             # SPA routing config for Vercel
├── server/                     # Express + Mongoose + Execution Engine backend
│   ├── api/index.js            # Vercel serverless Express entrypoint
│   ├── src/
│   │   ├── config/             # Zod env validation, MongoDB, Socket.IO
│   │   ├── controllers/        # Auth, Workflow, Execution, Webhook handlers
│   │   ├── engine/             # WorkflowEngine, templateResolver, node executors
│   │   ├── middleware/         # JWT auth, Zod validate, errorHandler
│   │   ├── models/             # User, Workflow, Execution schemas
│   │   ├── queue/              # BullMQ + in-process execution dispatcher
│   │   ├── routes/             # Express routers
│   │   ├── seed/               # Sample workflows & CLI seed script
│   │   └── validators/         # Zod request & DAG validation schemas
│   ├── tests/                  # Vitest + Supertest + MongoMemoryServer test suite
│   └── vercel.json             # Vercel serverless rewrite config
└── README.md
```

---

## Local Setup

### Prerequisites
- Node.js 20+
- MongoDB (local `mongod` or MongoDB Atlas URI)
- Redis (optional — required only to enable the BullMQ queue driver; otherwise the in-process async driver is used automatically)

### 1. Configure Environment Variables
```bash
cp server/.env.example server/.env
cp client/.env.example client/.env
```
Edit `server/.env` and set a strong `JWT_SECRET` (minimum 16 characters) and your `MONGODB_URI`.

### 2. Install Dependencies
```bash
npm run install:all
```

### 3. Seed Sample User & Workflows (Optional)
```bash
npm run seed
```
This creates a demo user (`demo@flowforge.dev` / `DemoPassword123!`) and 3 sample workflows. You can also load the 3 sample workflows into any newly registered account directly from the Dashboard UI (**Load Sample Workflows**).

### 4. Run Development Servers
In two terminals:
```bash
npm run dev:server
```
```bash
npm run dev:client
```
Open `http://localhost:5173`.

---

## Running Tests & Verification

```bash
# Backend integration & engine test suite (Vitest + Supertest + MongoMemoryServer)
npm test --prefix server

# Production frontend build check
npm run build --prefix client
```

---

## Deploying to Vercel

### Frontend (`client/`)
1. Import the GitHub repository into Vercel and set the **Root Directory** to `client`.
2. Add environment variables in Vercel Project Settings:
   - `VITE_API_URL=https://<your-backend-domain>/api`
   - `VITE_SOCKET_URL=https://<your-backend-domain>`
3. Deploy — `client/vercel.json` handles SPA routing automatically.

### Backend (`server/`)
- **Recommended for full Realtime + BullMQ:** Deploy `server/` on Render, Railway, or Fly.io with MongoDB Atlas (`MONGODB_URI`) and Redis (`REDIS_URL`), then point `CLIENT_ORIGIN` to your Vercel frontend URL.
- **Vercel Serverless Option:** `server/api/index.js` and `server/vercel.json` are included if you deploy `server/` as a separate Vercel project (`Root Directory: server`) with `MONGODB_URI`, `JWT_SECRET`, and `CLIENT_ORIGIN` configured. In Vercel serverless mode (`VERCEL=1`), executions automatically run synchronously inside the request and the UI uses its built-in polling fallback.

---

## Screenshots (Placeholders)

- `docs/screenshots/dashboard.png` — *Automation Dashboard with KPI metrics, workflow list, and recent executions*
- `docs/screenshots/editor.png` — *React Flow visual workflow builder with Condition branching and Node Inspector*
- `docs/screenshots/executions.png` — *Step-by-step execution trace and live logs viewer*

---

## Third-Party Libraries & Architectural References

FlowForge was designed and authored by **Megaraj Srivagesh** using open-source packages (`react`, `vite`, `tailwindcss`, `@xyflow/react`, `zustand`, `express`, `mongoose`, `zod`, `jsonwebtoken`, `bcryptjs`, `socket.io`, `bullmq`, `ioredis`, `vitest`, `supertest`). Architectural patterns for visual workflow orchestration and queue lifecycles were studied from public open-source projects (`n8n-io/n8n`, `abhinavkale-dev/fynt`, `xyflow/xyflow`, `taskforcesh/bullmq`) without copying source code.
