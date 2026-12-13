# CBT-V2 — Computer-Based Testing Platform

A modern, self-hosted **Computer-Based Testing (CBT)** platform designed for schools, universities, and training institutions that need to run secure examinations over a local network — no internet connection required.

Built with **React + Vite**, **Node.js/Express**, **Prisma ORM**, and **MongoDB**.

---

## ✨ Features

### For Students
- 📝 **MCQ exams** with shuffled questions and options
- ✍️ **Essay/theory questions** with rich-text answers and automatic grading (LLM-powered, with keyword-based fallback)
- 💾 **Resilient answer persistence** — answers are cached in `localStorage` and synced to the server via debounced checkpoints; a page refresh never loses progress
- ⏱️ Server-calibrated exam timer that survives page reloads
- 📸 Optional passport photo upload during registration
- 🔒 Anti-cheat monitoring: tab-switch detection, copy/paste blocking, DevTools detection (events logged for the invigilator)

### For Admins & Lecturers
- 👁️ **Live "Exams In Progress" dashboard** — watch students' progress and scores update in real time while exams are running
- 🏫 Manage **Schools → Faculties → Departments** hierarchy
- 👥 User management with role-based access (ADMIN / LECTURER / STUDENT) and per-user exam reset
- 📤 Bulk question upload via CSV (MCQ and/or essay in one file)
- ✍️ Manual question entry, image attachments for questions
- 🤖 **Essay grading review** — auto-graded essays with AI feedback, plus manual override by lecturers
- 📊 Paginated results with school/department filtering and export
- 🔐 Audit log of administrative actions

### Architecture Highlights
- **Hybrid client/server checkpoint system** — answers are batched and synced efficiently (≈80% fewer DB writes than per-click saving) while still giving the admin near-real-time visibility
- **Throttle-proof checkpoints** — event-driven answer syncing that works around browser timer throttling (see [Technical Documentation](TECHNICAL_DOCUMENTATION.md))
- **Production-ready deployment** — pm2 cluster mode, nginx reverse proxy with gzip and static caching, Docker Compose option included

---

## 🧱 Tech Stack

| Layer | Technology |
|-------|-----------|
| Frontend | React 18, Vite, Axios, react-hot-toast |
| Backend | Node.js, Express |
| Database | MongoDB (replica set) + Prisma ORM |
| Auth | JWT + bcrypt |
| Real-time admin view | Polling-based live dashboard (SSE supported as an option) |
| Essay grading | Pluggable LLM service (OpenAI / Claude / local Ollama / keyword fallback) |
| Deployment | pm2 cluster, nginx, Docker Compose (optional) |

---

## 📁 Repository Structure

```
cbt-V2/
├── server/                  # Express + Prisma backend
│   ├── app.js               # Entry point
│   ├── controller/          # Route handlers (exams, users, results, essays…)
│   ├── routes/              # API route definitions
│   ├── services/            # SSE service, LLM grading service
│   ├── helpers/             # Prisma client, auth middleware, logger
│   ├── prisma/schema.prisma # Database schema
│   └── fileStorage/         # Uploaded images & passport photos (gitignored)
├── ui/                      # React + Vite frontend
│   ├── src/pages/           # Student & admin pages
│   ├── src/components/      # Reusable components
│   └── public/              # Static assets incl. CSV template
├── samples/                 # Sample exam CSVs (MCQ-only and MCQ+essay)
├── deploy/                  # Docker Compose, nginx config, deployment docs
├── exam-question-format.txt # CSV format reference
└── TECHNICAL_DOCUMENTATION.md
```

---

## 🚀 Quick Start

### Prerequisites
- Node.js ≥ 18
- MongoDB (a single-node replica set is sufficient — see `deploy/` for a Docker setup)
- pnpm (or npm/yarn)

### 1. Database
Start MongoDB with a replica set and create the database:

```bash
# Example: single-node replica set
mongod --replSet myReplicaSet --dbpath /data/db
mongosh --eval "rs.initiate()"
```

Connection string format:
```
mongodb://localhost:27017/cbt-V2?maxPoolSize=50&minPoolSize=10&w=majority&retryWrites=true
```

### 2. Backend
```bash
cd server
cp ../deploy/.env.example .env   # then edit values (DATABASE_URL, JWT_SECRETE, ALLOWED_ORIGINS)
pnpm install
npx prisma db push               # create/update the schema
node app.js                      # or: pm2 start app.js -i max
```

### 3. Frontend
```bash
cd ui
# set VITE_REACT_APP_API_BASE_URL in .env (e.g. http://localhost:3000)
pnpm install
pnpm run dev                     # development
pnpm run build                   # production build → ui/dist
```

### 4. Production (recommended)
Serve the built frontend through nginx and run the backend under pm2 cluster mode. Ready-made configs live in [`deploy/`](deploy/) — see [`deploy/README-DEPLOY.md`](deploy/README-DEPLOY.md).

---

## 📄 Question CSV Format

Exams are uploaded as CSV files. Two formats are supported for options:

**Current (recommended):** `A|Option text;B|Option text;C|...`
**Legacy (still accepted):** `A: Option text; B: Option text; C: ...`

Columns:

| Column | Required | Notes |
|--------|----------|-------|
| `subject` | ✅ | Exam title (first row defines the exam) |
| `durationMinutes` | ✅ | Exam duration in minutes |
| `text` | ✅ | Question text |
| `options` | MCQ only | `A\|text;B\|text;C\|text;D\|text` (E optional) |
| `correctAnswer` | MCQ only | Single letter, e.g. `B` |
| `image` | ❌ | Image filename or URL |
| `questionType` | ❌ | `MCQ` (default) or `ESSAY` |
| `referenceAnswer` | ESSAY | Model answer used for grading |
| `essayModuleEnabled` | ❌ | `true` to enable the essay section |
| `essayMaxScore` | ❌ | Max score for essay questions |

### Sample files
- [`samples/mcq-only-sample.csv`](samples/mcq-only-sample.csv) — a clean MCQ-only exam
- [`samples/mcq-and-essay-sample.csv`](samples/mcq-and-essay-sample.csv) — mixed MCQ + essay exam with reference answers
- [`ui/public/example-questions-template.csv`](ui/public/example-questions-template.csv) — annotated template

Full format details: [`exam-question-format.txt`](exam-question-format.txt)

---

## 🔐 Security Notes

- Passwords are hashed with bcrypt; sessions use JWT
- Server-side retake guards prevent exam duplication even if the UI is bypassed
- All admin endpoints require authentication; role checks enforced server-side
- Never commit your `.env` — it is gitignored, and `deploy/.env.example` shows the required variables with safe placeholders

---

## 📚 Documentation

- **[TECHNICAL_DOCUMENTATION.md](TECHNICAL_DOCUMENTATION.md)** — architecture, database schema, API reference, checkpoint system design, deployment & troubleshooting
- **[exam-question-format.txt](exam-question-format.txt)** — CSV question format reference
- **[deploy/README-DEPLOY.md](deploy/README-DEPLOY.md)** — Docker/nginx/pm2 deployment guide

---

## 📜 License

This project is provided as-is for educational and institutional use. See the repository for license details.
