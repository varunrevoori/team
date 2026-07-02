# TeamFlow

A unified platform for software engineering teams to plan, execute, and investigate work. Supports multi-project Kanban/Calendar/List views, task dependency tracking, Root Cause Analysis with mandatory review workflows, in-app + email notifications, visual analytics, and CSV export.

---

## Tech Stack

| Layer | Technology |
|---|---|
| Backend | Node.js · Express · TypeScript |
| Database | SQLite via Prisma ORM |
| Auth | JWT (jsonwebtoken) + bcryptjs |
| File uploads | Multer (local disk) |
| Email | Nodemailer + Ethereal (test SMTP) |
| Frontend | React 18 · TypeScript · Vite |
| Styling | Tailwind CSS v3 (dark mode via class) |
| Data fetching | TanStack Query v5 |
| Drag-and-drop | @hello-pangea/dnd |
| Calendar | react-big-calendar |
| Charts | Recharts |

---

## Quick Start

### Prerequisites
- Node.js 18+
- npm 9+

### 1. Backend

```bash
cd backend
npm install
npx prisma migrate dev --name init
npx ts-node prisma/seed.ts
npm run dev
```

Server starts on **http://localhost:4000**

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

App opens on **http://localhost:5173**

---

## Environment Variables

### backend/.env (created automatically, override as needed)

| Variable | Default | Description |
|---|---|---|
| `DATABASE_URL` | `file:./dev.db` | SQLite file path |
| `JWT_SECRET` | `teamflow-super-secret-key-change-in-production` | JWT signing secret — **change in production** |
| `PORT` | `4000` | API server port |
| `NODE_ENV` | `development` | Environment |

### frontend (no .env needed — Vite proxy forwards /api to :4000)

---

## Demo Accounts (seeded)

| Email | Password | Role in sample project |
|---|---|---|
| alice@teamflow.dev | password123 | Owner |
| bob@teamflow.dev | password123 | Admin |
| carol@teamflow.dev | password123 | Member |

---

## Features Implemented

### Project Management
- Create and manage multiple projects with member roles (OWNER, ADMIN, MEMBER)
- Invite and remove team members per project

### Task Lifecycle
- Full CRUD with status (TODO → IN_PROGRESS → IN_REVIEW → DONE, BLOCKED)
- Enforced status transitions — invalid moves return HTTP 422
- Priority levels: LOW, MEDIUM, HIGH, CRITICAL
- Assignee, due date, parent-task (sub-task) support
- Task dependency relations (BLOCKS / BLOCKED BY)
- File attachments (up to 10 MB per file, served from `/uploads/`)
- Inline comments with `@mention` support

### Visualisation
- **Kanban board** — drag-and-drop cards across status columns
- **Calendar view** — tasks plotted by due date using react-big-calendar
- **List view** — sortable/filterable table with inline status change
- View preference persisted per project in localStorage

### Root Cause Analysis (RCA)
- Create RCAs with severity levels (LOW → CRITICAL)
- Four structured sections: Timeline, Contributing Factors, Corrective Actions, Preventive Measures
- Assign one or more reviewers before submitting
- Status lifecycle: DRAFT → UNDER_REVIEW → CLOSED
- RCA auto-closes only when **all** assigned reviewers have submitted a decision (APPROVED or REJECTED)
- A single rejection keeps the RCA open for re-investigation
- Comments and attachments on RCAs

### Notifications
- In-app bell with unread badge, polling every 30 seconds
- Duplicate suppression via unique `dedupeKey` constraint
- Email delivery via Nodemailer; preview URL logged to console (Ethereal test account)
- Per-user email opt-out toggle

### Analytics & Reporting
- Completion rate, task-by-status pie, team workload bar chart, velocity line chart, RCA severity distribution
- CSV export scoped to active list view filters

### UX
- Light / dark theme toggle, stored in localStorage and user profile
- Responsive layout (desktop, tablet, mobile)
- Activity log written on every significant mutation

---

## API Overview

```
POST   /api/auth/register
POST   /api/auth/login
GET    /api/auth/me

GET    /api/projects
POST   /api/projects
GET    /api/projects/:id
PUT    /api/projects/:id
DELETE /api/projects/:id
GET    /api/projects/:id/members
POST   /api/projects/:id/members
DELETE /api/projects/:id/members/:uid
GET    /api/projects/:id/analytics

GET    /api/tasks/project/:projectId   ?status= &assigneeId= &priority= &search=
POST   /api/tasks/project/:projectId
GET    /api/tasks/:id
PUT    /api/tasks/:id
DELETE /api/tasks/:id
POST   /api/tasks/:id/comments
GET    /api/tasks/:id/comments
POST   /api/tasks/:id/attachments
GET    /api/tasks/:id/attachments
GET    /api/tasks/attachments/:id/download
DELETE /api/tasks/attachments/:id
POST   /api/tasks/:id/relations
DELETE /api/tasks/:id/relations/:rid

GET    /api/rca/project/:projectId
POST   /api/rca/project/:projectId
GET    /api/rca/:id
PUT    /api/rca/:id
DELETE /api/rca/:id
POST   /api/rca/:id/submit
POST   /api/rca/:id/reviewers
DELETE /api/rca/:id/reviewers/:uid
GET    /api/rca/:id/reviews
POST   /api/rca/:id/reviews
POST   /api/rca/:id/comments
POST   /api/rca/:id/attachments

GET    /api/notifications
PUT    /api/notifications/:id/read
PUT    /api/notifications/read-all

GET    /api/reports/project/:id/export/tasks   ?status= &priority= &search=
```

---

## Database Schema

Entities (all in `backend/prisma/schema.prisma`):

- **User** — auth, theme preference, email opt-out
- **Project / ProjectMember** — multi-role membership
- **Task / TaskRelation** — work items with enforced status transitions and dependency graph
- **Comment / Attachment** — polymorphic across tasks and RCAs
- **RCA / RCASection / RCAReviewer / Review** — incident investigation lifecycle
- **Notification** — deduped delivery record (unique `dedupeKey`)
- **ActivityLog** — append-only audit trail

---

## Assumptions

1. A single SQLite file is sufficient for demo and evaluation purposes. Switching to PostgreSQL requires only changing `DATABASE_URL` in `.env` and updating the Prisma `provider`.
2. File uploads are stored on local disk under `backend/uploads/`. In production these would go to object storage (S3/GCS).
3. Email is delivered via Ethereal test SMTP. The preview URL is printed to the server console — no real emails are sent.
4. Theme preference is stored in both localStorage (immediate) and the user profile (cross-device sync on next login).
5. The calendar view shows tasks by due date; tasks without a due date do not appear on the calendar.

---

## Known Limitations

- In-app notifications have a 30-second polling delay; no WebSocket push.
- Email failures are logged but not retried — they surface silently to the console.
- Uploaded files are accepted without content inspection beyond MIME type and size.
- Dashboard charts query live data on every page load; very large projects (10,000+ tasks) may experience slower loads.
- The calendar view can appear crowded when many tasks share the same due date.
- Theme preference is browser-bound unless you log out and back in on a second device.
- The activity log is append-only and has no UI viewer in this release (readable via `npx prisma studio`).
