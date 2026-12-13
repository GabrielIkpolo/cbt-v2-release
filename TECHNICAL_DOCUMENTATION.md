# CBT-V2 Technical Documentation

**Version:** 2.0 · **Last updated:** 2026

This document describes the architecture, data model, API surface, and key engineering decisions of the CBT-V2 Computer-Based Testing platform. For setup instructions see the [README](README.md); for deployment specifics see [`deploy/README-DEPLOY.md`](deploy/README-DEPLOY.md).

---

## 1. System Architecture

```
┌────────────────────────────────────────────────────────────────────┐
│                            Browsers                                │
│   Students (exam UI)                    Admins/Lecturers (panel)   │
└───────────────┬────────────────────────────────┬───────────────────┘
                │  HTTP (JSON + JWT)             │  polling (~50s) + manual refresh
                ▼                                ▼
┌────────────────────────────────────────────────────────────────────┐
│                     nginx reverse proxy (:8080)                    │
│   • serves built React app (ui/dist, hashed assets, gzip)          │
│   • proxies /api/* → Node backend                                  │
└───────────────────────────────┬────────────────────────────────────┘
                                ▼
┌────────────────────────────────────────────────────────────────────┐
│              Express API — pm2 cluster mode (-i max)               │
│   controllers · routes · JWT auth middleware · SSE service         │
│   LLM grading service (OpenAI / Claude / Ollama / keyword)         │
└───────────────┬────────────────────────────────────────────────────┘
                ▼
┌────────────────────────────────────────────────────────────────────┐
│        MongoDB replica set + Prisma ORM (pooled connections)       │
└────────────────────────────────────────────────────────────────────┘
```

### Design goals
1. **Scale to 40+ concurrent exam sessions** on modest hardware over a local Wi-Fi access point — no internet required.
2. **Never lose student answers** — three-layer persistence (localStorage → periodic checkpoints → final submit).
3. **Give admins live visibility** without overwhelming the database with per-click writes.

---

## 2. Hybrid Checkpoint Architecture (core design)

Saving every mouse click to MongoDB would mean ~2,000 writes per exam session (40 students × 50 questions). CBT-V2 instead uses a **hybrid client/server model**:

```
Student clicks answer
   │
   ├─► stored in React state + localStorage immediately (survives refresh)
   │
   ├─► event-driven checkpoint (~2.5s debounce after each change)  ◄── primary sync path
   │
   ├─► interval checkpoint every 20s (best-effort fallback)
   │
   └─► final submit on "End Exam" (authoritative; recomputes score server-side)
```

### Server side (`saveCheckpoint`)
- Receives the full answer map keyed by **question ObjectId** (index-based keys from legacy clients are also accepted).
- Fetches existing `AnsweredQuestion` rows once, then performs plain updates by `_id` and a single batched `createMany` for new answers — deliberately avoiding upsert-inside-transaction patterns that abort the whole MongoDB transaction on any error.
- Recomputes the live score from **merged state** (previously saved answers + this payload): `correct MCQ / total MCQ × 100`. Unanswered questions count as incorrect, mirroring final-submit scoring exactly.
- Questions parsed from CSV may lack an explicit `questionType`; the scorer treats a missing type as `MCQ` (`q.questionType === 'MCQ' || !q.questionType`) so live scores never silently collapse to 0.

### Retake guards
- `createExamInProgress` rejects users with `takenExam >= 1` (server-side, not just UI).
- Checkpoints are blocked only when the user's latest session has an `endTime` (already submitted/timed out) — **not** by `takenExam`, because the client sets `takenExam = 1` the moment an exam *starts*. Blocking checkpoints on that flag would freeze all mid-exam updates.

---

## 3. The Browser Timer-Throttling Problem & Fix

A subtle but critical bug affected live admin monitoring: **the "Exams In Progress" table only updated at exam start and final submit — never mid-exam.**

### Root cause
Chrome applies *intensive timer throttling* to pages that have been running for more than ~5 minutes without focus/interaction: `setInterval`/`setTimeout` callbacks are limited to roughly one wake per minute, and in some contexts (background tabs, headless environments) they stop firing entirely. The exam page's 20-second checkpoint interval was therefore **frozen by the browser** after a few minutes — no checkpoints reached the server, so the admin table showed stale data.

This also explained the symptom pattern precisely:
- OK: Start worked — the first checkpoint fires seconds after page load (before throttling kicks in)
- NOT OK: Mid-exam never updated — interval frozen
- OK: End worked — button clicks are *event handlers*, which browsers never throttle

### The fix (three layers, all in `ui/src/pages/ExamPage.jsx`)
1. **Event-driven checkpoints** — every answer change schedules a debounced (~2.5s) checkpoint send. User interaction always resets Chrome's throttle budget, so an active student's answers reach the DB within seconds regardless of throttling.
2. **Visibility flush** — a `visibilitychange` listener sends pending answers the moment the tab becomes visible again.
3. **Wall-clock auto-submit guard** — the countdown interval is *also* subject to throttling, so timeout auto-submit could be delayed indefinitely. A wall-clock check runs on every click/keydown (event handlers are never throttled) and triggers `endExamWithoutEvent()` when real elapsed time exceeds the exam duration.

The original 20s interval remains as a best-effort fallback for idle periods.

---

## 4. Live Admin Dashboard

- The admin "Exams In Progress" view polls `GET /api/all-exams-in-progress` every ~50 seconds (paused while the tab is hidden, with an immediate refresh on tab focus) plus a manual **Refresh now** button.
- The endpoint returns per-session: stored score, a **live fallback score** recomputed from saved answers when the stored score is missing/zero, answered/total question counts, and a progress percentage.
- An optional SSE service (`server/services/sseService.js`, `GET /api/sse/*`) exists for push-based updates; polling is the default mechanism because it is simpler to operate behind nginx and across pm2 cluster workers (no sticky sessions or event-bus required).

---

## 5. Database Schema (Prisma / MongoDB)

| Model | Purpose |
|-------|---------|
| `User` | Students, lecturers, admins. Roles enum; `takenExam` retake flag; optional passport photo; FKs to School/Faculty/Department |
| `School` → `Faculty` → `Department` | Admin-managed academic hierarchy (cascade endpoints for registration dropdowns) |
| `Exam` | Subject, duration, essay-module flags (`essayModuleEnabled`, `essayMaxScore`), active/inactive status |
| `Question` | Text, options (JSON object `{A: "...", B: "..."}` or legacy array), `correctAnswer`, optional image, `questionType` (MCQ/ESSAY), `referenceAnswer` for essays |
| `ExamInProgress` | One row per exam session: user, exam, current question index, live score, start/end time |
| `AnsweredQuestion` | Per-question answer rows linked to a session (`selectedOption`, `isCorrect`) |
| `EssayAnswer` | Essay text + `llmGrade`/`llmFeedback` + `humanGrade` override; status enum (PENDING/GRADED/REVIEWED) |
| `UserExamResult` / `ExamResult` | Final submitted results and score records |
| `AuditLog`, `GradeAuditLog` | Administrative action trail and grade-change history |
| `Feedback` | User feedback/suggestions with category enum |

Connection pooling is tuned for concurrency via the connection string: `maxPoolSize=50&minPoolSize=10&w=majority&retryWrites=true`.

---

## 6. API Reference (grouped)

All endpoints are prefixed `/api`. Authenticated routes require `Authorization: Bearer <JWT>` (or a `cbt_token` cookie for EventSource clients).

### Authentication & users
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/login` | Login, returns JWT |
| POST | `/register` | Student registration (optional passport photo) |
| GET/PUT/DELETE | `/the-users/:id` | User CRUD; `PUT {takenExam: 0}` is the admin "Reset Exam" action |
| GET | `/paginated-users` | Paginated, searchable user list |
| PUT | `/resetAllExam` (also mounted at `/api/resetAllExam`) | Reset every user's `takenExam` flag |

### Exams & questions
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/exams/upload` | Bulk CSV exam upload (MCQ and/or essay) |
| GET/PUT/DELETE | `/exams/:id` | Exam management |
| POST/GET/PUT/DELETE | `/questions`, `/questions/:id` | Manual question CRUD |
| GET | `/admin/exam-status/*` | Activate/deactivate exams |

### Exam sessions & live monitoring
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/exam-in-progress` | Start a session (retake-guarded) |
| POST | `/checkpoint` | Hybrid checkpoint: batched answers + live score recompute |
| GET | `/all-exams-in-progress` | Admin polling endpoint (paginated, searchable, live fallback scores) |
| GET | `/exam-in-progress/user/:userId/:examId` | Active session for timer calibration after refresh |
| POST | `/student-logout` | End a session on logout, preserving answers |
| POST | `/security-events` | Anti-cheat event ingestion (tab switches, DevTools, etc.) |

### Results & essays
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/user-exam-result/submit-final-exam-result` | Authoritative final submission + score |
| GET | `/user-exam-result/paginated-results` | Filtered/exportable results |
| POST | `/essays/submit` | Submit essay answers |
| POST | `/essays/:id/grade`, `/essays/exam/:id/batch-grade` | LLM grading (single/batch) |
| POST | `/essays/:id/human-grade` | Lecturer override + audit trail |

### Administration
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST/PUT/DELETE | `/admin/settings/schools|faculties|departments` | Academic hierarchy CRUD; `/schools/cascade` for registration dropdowns |
| POST | `/reset-user-exam-progress`, `/reset-all-exam-progress` | Clear answers, scores and retake flags |
| GET/POST/PUT/DELETE | `/admin/user-roles/*` | Role management + audit logs |
| POST | `/passport/upload` | Passport photo upload (Multer) |

---

## 7. Essay Grading Pipeline

1. Student submits essay text → stored as `EssayAnswer` with status `PENDING`.
2. Grading service (`server/services/llmGrader.js`) is pluggable via env: `LLM_PROVIDER=openai|claude|local|keyword`.
   - LLM providers receive the question, the student's answer and the `referenceAnswer`, returning a score (0–`essayMaxScore`) plus feedback.
   - The `keyword` provider is a dependency-free fallback for offline deployments.
3. Lecturers can review, override (`human-grade`) and re-grade; every change is recorded in `GradeAuditLog`.

---

## 8. Security Measures

- **Passwords**: bcrypt hashing; never returned by APIs.
- **Sessions**: JWT signed with `JWT_SECRETE`; middleware validates on every protected route.
- **Roles**: ADMIN / LECTURER / STUDENT enforced server-side (`isLecturerOrAdmin` guards on admin endpoints); the UI menu filtering is cosmetic only.
- **Retake integrity**: server-side guard in session creation; idempotent cleanup of stale completed sessions.
- **Anti-cheat**: client records tab switches, copy/paste attempts and DevTools usage; events are buffered and flushed to `/security-events` for invigilators.
- **Secrets hygiene**: `.env` files are gitignored; `deploy/.env.example` documents every variable with safe placeholders. Uploaded passport photos live outside version control.

---

## 9. Deployment & Scaling Notes

### Production layout (reference)
- **nginx** on :8080 serves the built SPA (`try_files … /index.html`) with gzip and 30-day immutable caching for hashed assets; `/api/` is reverse-proxied to Node.
- **pm2 cluster mode** (`pm2 start app.js -i max`) uses all CPU cores; workers share port 3000 via the cluster master. Run `pm2 save` after changes and enable the pm2 systemd unit so the stack survives reboots.
- **MongoDB** single-node replica set is sufficient for tens of concurrent sessions; pool settings are in the connection string (see §5).

### Scaling guidance
| Users | Recommendation |
|-------|----------------|
| ≤ 40 | Current setup (local AP + pm2 cluster) |
| 40–100 | Enterprise-grade 5 GHz AP; consider a Redis cache layer |
| 100+ | Multiple APs, load balancer, or cloud deployment with WebSockets |

### Troubleshooting
| Symptom | Likely cause / fix |
|---------|--------------------|
| Admin table not updating mid-exam | Old frontend bundle cached — hard-refresh; ensure `ui/dist` was rebuilt after changes (nginx serves the build, not the dev server) |
| Port 3000 conflicts | nodemon and pm2 running simultaneously — keep only one |
| Features "randomly" broken after reboot | pm2 not restored at boot — enable the pm2 systemd startup unit and `pm2 save` |
| Checkpoint 403/404 errors | Session ended (submitted/timed out) or user record missing — check `/api/exam-in-progress/user/:userId/:examId` |

---

## 10. Development Workflow Notes

- **Dev mode**: `nodemon app.js` (server) + `pnpm run dev` (UI, Vite proxies `/api` to the backend via `VITE_REACT_APP_API_BASE_URL`).
- **Production builds**: always `pnpm run build` in `ui/` after source changes — nginx serves `dist`, and hashed filenames make cache-busting automatic.
- Sample exam files for testing live in [`samples/`](samples/); the annotated template is at `ui/public/example-questions-template.csv`.
