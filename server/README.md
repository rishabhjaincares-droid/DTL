# Local academic workspace backend

The backend uses Node's HTTP API, Better Auth for password authentication and sessions, and the configured SQLite or PostgreSQL adapter. It serves the React app through Vite's `/api` proxy and persists workspace, academic, course, study-material, question-paper, planner, and quiz data.

## Start

```powershell
npm run dev
```

Or start the API alone with `npm run dev:api`. The API binds to `127.0.0.1:3001`. `API_PORT` can change the API port, but the Vite proxy must then be updated to match. `SCHOLARLY_DB_PATH` can select another SQLite file; by default the file is `data/scholarly.sqlite` in the project root.

The schema and sample records are initialized on first launch. Restarting does not reset the database. Keep the SQLite file and any adjacent `-wal`/`-shm` files together when copying an active database; stopping the API before backing it up is simplest. Do not commit database files or demo session tokens.

## API

| Method | Route | Purpose |
| --- | --- | --- |
| GET | `/api/health` | Database readiness, revision, and authentication mode |
| POST | `/api/auth/sign-up/email` | Create a student account or accept an identity invitation |
| POST | `/api/auth/sign-in/email` | Authenticate and set a session cookie |
| GET | `/api/auth/get-session` | Verify the signed session |
| POST | `/api/auth/sign-out` | Revoke the session and clear its cookie |
| GET | `/api/workspace` | Return the authenticated identity's permitted workspace |
| PATCH | `/api/workspace` | Validate and atomically save changes at the supplied revision |

Write requests require `Content-Type: application/json` and an allowed `Origin`. Loopback frontend origins on development port 5173 and preview port 4173 are allowed (`127.0.0.1` or `localhost`). Workspace requests require a valid Better Auth session cookie. Cookies are HttpOnly and SameSite=Lax; HTTPS production cookies are Secure. Sessions last 24 hours and are checked server-side. No auth tokens are stored in localStorage. Password hashing, cookie signatures, and authentication rate limiting are handled by Better Auth. The server supplies the socket IP for rate-limit buckets, overriding client-supplied IP headers.

Signup accepts `name`, `email`, `password` (12–128 characters), and optional `invitationCode`. Public signup always creates an isolated Student identity with no shared class access. Client role/workspace claims do not grant privileges. Teacher signup requires an administrator-issued, email-bound invitation to an existing teacher identity. Generate one with `npm run auth:invite -- --email teacher@college.edu --user MC`, or use `--user CS2401` for the seeded student. Codes expire in 24 hours, are stored hashed, and cannot link an identity more than once. There are no seeded passwords. Email verification and password-reset delivery remain unconfigured.

Authentication schema migration runs before serving requests. A persistent development signing secret is generated in the database. Production requires a 32+ character `BETTER_AUTH_SECRET` and HTTPS `BETTER_AUTH_URL`; the latter determines the allowed frontend origin. `SCHOLARLY_DB_PATH` also applies to the invitation CLI. The old bearer-session endpoint and bearer credentials are disabled in the normal server. Only the legacy integration fixture explicitly enables them via `createApp({allowDemo:true})`.

`GET /api/workspace` returns `user`, `revision`, `deadlines`, `assignments`, `tasks`, `draft`, `academics`, `attendanceSessions`, and `assessments`. Students receive their personal deadlines, visible shared deadlines, their own progress, and only their own academic projection with published scores. Teacher-only lists are empty for students. Teachers receive their own published assignments, personal tasks, draft, editable assessments, attendance sessions, and class academic aggregates.

Example PATCH payload:

```json
{
  "revision": 4,
  "changes": {
    "tasks": [
      { "id": "lesson-plan", "title": "Prepare examples", "notes": "BFS and DFS", "category": "Lesson planning", "date": "2026-11-06", "time": "09:00", "done": false }
    ]
  }
}
```

Each named list replaces that identity's list, so send the complete list, including unchanged items. Omitted resource names are untouched. Students may change `deadlines`: their own personal records can be created, edited, or removed; shared assignment details must remain unchanged, while the student's progress status may change. Teachers may change `assignments`, `tasks`, and `draft`. Assignment writes also update the recipient index in the same transaction, so student reads immediately reflect the new targeting. Teacher assignments are closed rather than removed by this initial API. Submission counts are server-owned reference data.

Unknown recipients, duplicate IDs, invalid dates, and unauthorized resource changes are rejected. Every accepted transaction increments the workspace revision. A stale revision returns `409`; reload the latest workspace before resubmitting. The current revision is deliberately global, so even a different user's change can require a refresh. Later versions can use per-record revisions if this becomes too restrictive.

### Academic resources

Teachers may also change `attendanceSessions` and `assessments`, supplying their complete current list. Existing records must remain present. Students cannot write either resource. MC is assigned Data Structures and Database Systems; writes to other subjects are rejected. The current academic roster contains eight seeded students, distinct from the 42-student assignment reference counts.

An attendance session contains `id`, `subject`, `date`, `slot`, and `records` (every roster student ID mapped to a boolean). Slots are the three values in `src/academic-data.ts`. Canonical IDs use `attendance-{subject index}-{YYYY-MM-DD}-{slot index}`. Dates must be real calendar dates on or after `2026-02-16`, following the historical baseline. Re-saving the same subject/date/slot replaces attendance entries without increasing the number of classes. Totals combine the baseline with recorded sessions.

An assessment contains immutable `id`, `subject`, and `kind`, plus `published` and `scores` (every roster student mapped to a finite number from 0 through 50, or `null`). Kinds are Test 1, Test 2, and Course. Blank scores remain ungraded; zero counts as earned zero. Students see only published scores. Unpublishing removes the assessment from student totals. Completed subjects require all three scores; credits and estimated SGPA use completed subjects. Grade thresholds are demonstration rules, not an institution-approved policy.

`academics` is a read-only projection calculated by the server. Academic schema initialization and seed migration are additive and run once, preserving existing deadlines. Academic changes participate in the same revision check and transaction as other resources; a validation failure rolls back every resource in that request.

The API does not push live updates. Use Refresh data or reload to fetch the latest records.

## Production frontend preview

Vite preview normally uses port 4173, which is already allowed by the API. Start the API with `npm run dev:api`, then run this in a separate terminal:

```powershell
npm run preview
```

Only one frontend server can occupy that port at a time. HTTPS, email delivery, authorization for uploaded files, and deployment configuration need to be completed before public institutional use.

## Verification

```powershell
npm run test:api
npm run build
```

The 24 tests run against isolated in-memory or temporary databases, not the application's data file. They exercise signup, hashed passwords, cookie attributes, login/logout, session expiry and restart persistence, invitations, role escalation rejection, rate limits, authorization, multi-resource rollback, targeted assignments, personal CRUD, concurrency, attendance corrections, and score publication.

## Next backend slices

Email verification/reset delivery, roster management, institution-specific grading, notifications, and durable deployment storage remain to be implemented or configured. Browser-only records from the earlier prototype are kept intact; no automatic import has been performed. New material and paper files, release state, and question reviews are stored through the server API; legacy browser-only records are not migrated automatically.

Runtime references: [Node SQLite API](https://nodejs.org/api/sqlite.html) and [native TypeScript loading](https://nodejs.org/api/typescript.html).
