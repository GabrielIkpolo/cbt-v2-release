# CBT-V2 — Computer-Based Testing Application

A full-featured, production-ready Computer-Based Testing (CBT) platform built with Node.js, Express, React, and MongoDB. Designed for administering exams to 8–150 concurrent students through a local access point.

---

## Features

### Authentication & User Management
- Role-based access control: **Student**, **Lecturer**, **Admin**
- JWT-based authentication with secure password hashing (bcrypt)
- Registration with optional passport photo upload (JPEG, PNG, GIF, WebP — max 5MB)
- Profile update functionality for students (including photo management)
- Admin user management: view, search, paginate, reset exam status

### Organizational Structure
- Hierarchical School → Faculty → Department management
- Cascading dropdowns during registration
- Full CRUD operations for schools, faculties, and departments
- Users can be assigned to any level of the hierarchy

### Exam Management
- **CSV Upload**: Bulk import exams with questions in a single file
- **Manual Question Entry**: Add questions one at a time through the UI
- Two question types:
  - **MCQ** (Multiple Choice): A/B/C/D/E options, auto-scored
  - **Essay/Theory**: Rich text input, graded via LLM or manually by lecturers
- Exam settings: duration, active/inactive toggle, essay module enable/disable, max essay score allocation
- Question randomization per exam session
- **Image Support**: Questions can include images (diagrams, charts, figures). Admins upload images through the admin panel; images are stored on disk and served via a dedicated API endpoint. Images appear inline during the exam.

### Exam Taking (Student Experience)
- Secure exam environment with screen security:
  - Tab-switch detection and logging
  - Copy-paste prevention
  - Browser back-button/refresh protection
- Hybrid answer caching:
  - Answers saved to localStorage on every selection (survives page refresh)
  - Auto-save checkpoint every 10–15 seconds
  - Full server sync every 5 minutes
- Section-based layout for exams with both MCQ and Essay questions
- Live countdown timer with warnings at 5 min, 1 min, and 30 sec remaining
- Progress tracking (25%, 50%, 75% milestones)
- One-exam-per-student enforcement (admin must reset to allow retake)

### Real-Time Admin Monitoring
- Server-Sent Events (SSE) for live exam progress dashboard
- See which students have started, their current score, and questions answered in real time
- Security event alerts (tab switches, copy attempts, etc.)
- Exam submission notifications
- Auto-heartbeat to keep SSE connections alive

### Grading & Results
- **MCQ**: Instant auto-grading on submission
- **Essay**: Multi-tier grading:
  - LLM auto-grading (OpenAI GPT, Anthropic Claude, or local model via Ollama/LM Studio)
  - Keyword-based fallback when no API key is configured
  - Human override by lecturers/admins with full audit trail
- Grade audit logs track every score change (who changed it, from what to what, why)
- Paginated results table with search and filter by school/faculty/department
- Score breakdown: MCQ correct count, essay scores, final weighted percentage

### Audit & Security
- Comprehensive audit logging for all admin actions:
  - Role changes (Student → Lecturer/Admin)
  - Exam activation/deactivation
  - Essay grade changes with full history
- Detailed server-side and client-side logging throughout the application
- Input validation on all endpoints
- Graceful error handling and process management

### Feedback System
- Students can submit feedback, bug reports, feature requests, or suggestions
- Rating system (1–5 stars)
- Admin view to read and manage feedback

---

## Technology Stack

| Layer | Technology |
|-------|-----------|
| **Backend** | Node.js 20+, Express.js |
| **Frontend** | React 18, Vite, React Router DOM |
| **Database** | MongoDB (single-node replica set) |
| **ORM** | Prisma 5.x |
| **Authentication** | JWT (jsonwebtoken), bcrypt |
| **Real-time** | Server-Sent Events (SSE) |
| **File Handling** | Multer + static serving. Images and passport photos stored on disk (`server/fileStorage/`), served via `/api/images/*` and `/api/passports/*` endpoints.
| **CSV Parsing** | fast-csv |
| **UI Components** | Ant Design, react-hot-toast |
| **Rich Text Editor** | react-quill (for essay questions) |

---

## Prerequisites

- Node.js 18+ and npm/pnpm
- MongoDB with replica set enabled (required for write concern `w: majority`)
- For LLM-based essay grading: OpenAI API key, Claude API key, or a local model (Ollama/LM Studio) — all optional; falls back to keyword-based grading

---

## Installation & Setup

### 1. Clone the Repository

```bash
git clone https://github.com/GabrielIkpolo/cbt-v2-release.git
cd cbt-v2-release
```

### 2. Backend Setup

```bash
cd server
npm install
```

Create a `.env` file in the `server/` directory:

```env
DATABASE_URL=mongodb://localhost:27017/cbt-V2?maxPoolSize=50&minPoolSize=10&w=majority&retryWrites=true
PORT=3000
JWT_SECRETE=your-secret-key-here
ALLOWED_ORIGINS=http://localhost:5173,http://localhost:4173

# LLM Grading (optional — falls back to keyword-based if not configured)
LLM_PROVIDER=keyword  # openai, claude, local, keyword
OPENAI_API_KEY=your_key_here
OPENAI_MODEL=gpt-4o-mini
CLAUDE_API_KEY=your_key_here
LOCAL_MODEL_URL=http://localhost:11434/api/generate
LOCAL_MODEL_NAME=qwen3.5-35b-a3
```

Initialize the database schema:

```bash
npx prisma generate
npx prisma db push
```

### 3. Frontend Setup

```bash
cd ../ui
npm install
```

Create a `.env` file in the `ui/` directory:

```env
VITE_REACT_APP_API_BASE_URL=http://localhost:3000
SECURE=false
```

---

## Running the Application

### Development Mode

Terminal 1 (Backend):
```bash
cd server && npm run dev
```

Terminal 2 (Frontend):
```bash
cd ui && npm run dev
```

The application will be available at:
- Frontend: http://localhost:5173
- Backend API: http://localhost:3000

### Production Mode

Build the frontend:
```bash
cd ui && npm run build
```

Start the backend with PM2 (multi-process, uses all CPU cores):
```bash
cd server && npm run deploy
# Equivalent to: npx prisma generate && npx prisma db push && pm2 start app.js -i max
```

---

## MongoDB Replica Set Setup

The application requires a MongoDB replica set for write concern `w: majority`.

### Local Development (Single Node)

```bash
mongod --replSet rs0 --port 27017 --dbpath /data/db
```

Then initialize the replica set from the mongo shell:

```javascript
mongo --port 27017
rs.initiate({ _id: "rs0", members: [{ _id: 0, host: "localhost:27017" }] })
```

### Windows Development (Multiple Nodes)

```cmd
mongod --dbpath C:\data\db1 --port 27017 --replSet rs0
mongod --dbpath C:\data\db2 --port 27018 --replSet rs0
mongod --dbpath C:\data\db3 --port 27019 --replSet rs0
```

Then initialize:
```javascript
mongo --port 27017
rs.initiate({
    _id: "rs0",
    members: [
        { _id: 0, host: "localhost:27017" },
        { _id: 1, host: "localhost:27018" },
        { _id: 2, host: "localhost:27019" }
    ]
})
```

### Production / Cloud MongoDB

Mongo Atlas and other cloud providers handle replica sets automatically. Simply use the connection string provided by your host — no manual replica set initialization needed.

---

## API Endpoints Overview

### Authentication
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/register` | Register a new user |
| POST | `/api/login` | Login and receive JWT token |

### Exams
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/exams` | List all exams (active for students, all for admin/lecturer) |
| POST | `/api/exams/csv` | Upload exam via CSV file |
| POST | `/api/admin/questions` | Add a single question manually |
| PUT | `/api/admin/exam-status/toggle` | Activate/deactivate an exam |

### Exam Taking
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/exams/start` | Start an exam session |
| POST | `/api/save-user-response` | Save a single MCQ answer (real-time) |
| POST | `/api/check-answer` | Check and save answer |
| POST | `/api/checkpoint` | Batch save answers (auto-save every 10s + checkpoint every 5min) |
| POST | `/api/user-exam-result/submit` | Submit final exam result |

### Results & Monitoring
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/exams/in-progress` | List all exams in progress (admin) |
| GET | `/api/paginated-users-results` | Paginated results with school/faculty/department filters |
| GET | `/api/sse/events` | SSE stream for live admin monitoring |

### User Management
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/the-users` | List all users (paginated) |
| PUT | `/api/the-users/:id` | Update user details |
| DELETE | `/api/the-users/:id` | Delete a user |
| PUT | `/api/resetAllExam` | Reset all students' exam status |

### Admin Settings
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET/POST/PUT/DELETE | `/api/admin/settings/schools/*` | School CRUD |
| GET/POST/PUT/DELETE | `/api/admin/settings/faculties/*` | Faculty CRUD |
| GET/POST/PUT/DELETE | `/api/admin/settings/departments/*` | Department CRUD |
| GET | `/api/admin/settings/cascade` | Cascading school→faculty→department for registration |

### Essay Grading
| Method | Endpoint | Description |
|--------|----------|-------------|
| POST | `/api/essays/:id/grade` | Trigger LLM grading for an essay answer |
| POST | `/api/essays/batch-grade/:examInProgressId` | Batch grade all essays for a student |
| PUT | `/api/essays/:id/human-grade` | Submit human grade override |
| GET | `/api/essays/:examInProgressId` | Get essay answers for review |

### Audit & Feedback
| Method | Endpoint | Description |
|--------|----------|-------------|
| GET | `/api/admin/user-roles/audit-log` | View audit logs (role changes, exam status) |
| POST | `/api/feedback` | Submit feedback as a student |
| GET | `/api/feedback` | View all feedback (admin) |

---

## CSV Exam Format

Upload exams via CSV with the following columns.

### MCQ-only exam (image column is optional — leave it empty if not needed)

```csv
subject,durationMinutes,text,options,correctAnswer,image,questionType
General Knowledge Quiz,20,What is the capital of France?,A|London;B|Berlin;C|Paris;D|Madrid,C,,MCQ
General Knowledge Quiz,20,Which planet is known as the Red Planet?,A|Venus;B|Mars;C|Jupiter;D|Saturn,B,,MCQ
General Knowledge Quiz,20,What is the largest ocean on Earth?,A|Atlantic;B|Indian;C|Arctic;D|Pacific,D,,MCQ
```

To attach an image to a question, upload it via the admin panel (Upload Images) and put its filename in the `image` column, e.g. `diagram-1.png`. The image then appears inline with the question during the exam.

### Complete MCQ + Essay exam (essay module enabled)

```csv
subject,durationMinutes,text,options,correctAnswer,image,questionType,referenceAnswer,essayModuleEnabled,essayMaxScore
Introduction to Biology,60,Which organelle is known as the powerhouse of the cell?,A|Nucleus;B|Mitochondria;C|Ribosome;D|Golgi apparatus,B,,MCQ,,,
Introduction to Biology,60,What is photosynthesis? Explain the inputs and outputs and its importance to life.,,,,ESSAY,"Photosynthesis is the process by which green plants convert light energy into chemical energy. Inputs: carbon dioxide, water and sunlight. Outputs: glucose and oxygen. Importance: it is the primary source of organic matter and atmospheric oxygen for nearly all life on Earth.",true,40
Introduction to Biology,60,What molecule carries genetic information?,A|ATP;B|DNA;C|Glucose;D|Cholesterol,B,,MCQ,,,
Introduction to Biology,60,Describe one way human activities affect the carbon cycle.,,,,ESSAY,"Human activities such as burning fossil fuels, deforestation and industrial agriculture release large amounts of stored carbon into the atmosphere as CO2, while deforestation reduces the number of trees that absorb CO2. The combined effect increases atmospheric greenhouse gas concentrations, enhancing the greenhouse effect and global warming.",true,40
```

Notes for mixed exams:
- Set `essayModuleEnabled=true` and `essayMaxScore` on at least one row (they define exam-level settings).
- Essay rows leave `options` and `correctAnswer` empty and provide a `referenceAnswer` used for grading.
- Ready-to-upload examples live in [`samples/`](samples/): `mcq-only-sample.csv` and `mcq-and-essay-sample.csv`.

### Option Formats

**New format (recommended):** `A|Option text;B|Option text` — stored as JSON object `{"A": "Option text", ...}`

**Old format (backward compatible):** `A: Option text; B: Option text` — stored as array

### Column Descriptions

| Column | Required | Description |
|--------|----------|-------------|
| subject | Yes | Exam title |
| durationMinutes | Yes | Duration in minutes |
| text | Yes | Question text |
| options | MCQ only | Options separated by semicolons |
| correctAnswer | MCQ only | Letter of the correct option (A, B, C, D, E) |
| questionType | No | `MCQ` or `ESSAY` (defaults to MCQ) |
| referenceAnswer | Essay only | Model answer for LLM grading |
| essayModuleEnabled | No | `true`/`false` — enable essay section for this exam |
| essayMaxScore | Conditional | Max score allocated to essays (only if essayModuleEnabled=true) |

---

## Project Structure

```
cbt-V2/
├── server/                    # Backend API
│   ├── app.js                # Express application entry point
│   ├── controller/           # Request handlers for all endpoints
│   │   ├── examController.js
│   │   ├── examResultController.js
│   │   ├── examInProgressController.js
│   │   ├── userController.js
│   │   ├── adminSettingsController.js
│   │   ├── essayController.js
│   │   ├── passportUploadController.js
│   │   ├── feedbackController.js
│   │   ├── userRoleController.js
│   │   ├── manualQuestionController.js
│   │   └── examStatusController.js
│   ├── routes/               # Express route definitions
│   ├── services/             # Business logic services
│   │   ├── sseService.js     # Server-Sent Events broadcast service
│   │   └── llmGrader.js      # Multi-provider LLM grading engine
│   ├── helpers/              # Utilities (auth, prisma client, logger)
│   ├── prisma/schema.prisma  # Database schema definition
│   └── fileStorage/          # Uploaded images and passport photos
├── ui/                       # React frontend
│   ├── src/
│   │   ├── pages/            # Main page components
│   │   │   ├── Admin.jsx     # Admin dashboard (18 management sections)
│   │   │   ├── ExamPage.jsx  # Student exam interface
│   │   │   ├── ExamResult.jsx# Score display with breakdown
│   │   │   ├── SelectExam.jsx# Student exam selection
│   │   │   └── CheckResult.jsx# Public result lookup
│   │   ├── components/       # Reusable UI components
│   │   │   ├── Login.jsx
│   │   │   ├── RegistrationComponent.jsx
│   │   │   ├── ExamInProgressComponent.jsx
│   │   │   ├── EssayGradingReview.jsx
│   │   │   └── ... (20+ more)
│   │   └── utils/            # Axios instance, auth context
│   └── dist/                 # Production build output
├── IMPLEMENTATION_PLAN.md    # Full phased implementation roadmap
├── TODO_DEPLOYMENT.md        # Deployment checklist and status
└── README.md                 # This file
```

---

## Scaling & Performance Notes

- **Connection Pooling**: Explicitly configured with `maxPoolSize=50`, `minPoolSize=10` to support ~40 concurrent users without cold-start latency.
- **Hybrid Architecture**: Client-side localStorage caching reduces database writes by approximately 80% compared to per-click server saves.
- **PM2 Cluster Mode**: Running with `-i max` spawns one process per CPU core, ideal for an 8-core machine handling 100 concurrent students.
- **SSE vs Polling**: Replaced client-side polling with Server-Sent Events for admin monitoring, reducing unnecessary API calls significantly.

---

## License

ISC
