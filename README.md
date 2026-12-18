# Scholarly academic workspace

A React + TypeScript implementation of the Sem-3 DTL Figma project. Vite provides a fast development server and production build; plain CSS keeps the original design tokens explicit, and locally installed Inter fonts avoid a runtime font service.

## Run locally

Node.js **22.18+** is required for the native TypeScript loading and SQLite API. From this project folder:

```powershell
npm install
npm run dev
```

`npm run dev` starts both the React frontend at http://127.0.0.1:5173 and the local API at http://127.0.0.1:3001. SQLite is created automatically at `data/scholarly.sqlite` and is excluded from Git. No cloud account, database installation, or API keys are required.

To run them in separate terminals, use `npm run dev:api` and `npm run dev:web`.

```powershell
npm run build
npm run dev:api
```

In another terminal, preview the production frontend:

```powershell
npm run preview
```

The build runs TypeScript validation before producing `dist/`. The API must remain running for the preview. Both development (5173) and preview (4173) origins are allowed; see [backend documentation](server/README.md) for API details.

## Implemented

- Login and signup pages, session verification, protected workspaces, and sign-out using Better Auth. Passwords are hashed; sessions use HttpOnly cookies and expire after 24 hours. Login/signup requests are rate limited.
- Student and teacher dashboard layouts, desktop navigation, mobile menu, and page search.
- Student deadlines with board/list views, filters, calendar, status changes, drag and drop, and personal deadline creation/editing/deletion.
- Teacher deadlines manager with personal teaching tasks, saved assignment drafts, entire-class or selected-student recipients, published-assignment filters and editing, calendar, and reference planning suggestions. Published assignments appear in the student demo only when Alex Johnson (CS2401) is included.
- A deterministic sample planner ordered by due date. The AI design is represented without claiming a live AI integration.
- Question-paper archive, locked/released states, teacher PDF uploads, and student PDF view/download for actual uploaded documents.
- Personal question scoring and topic analysis.
- SQLite-backed student marks, attendance, CSV reports, teacher attendance recording, score entry/publication, and class overview with calculated aggregates and search/filter/sort.
- A supplementary profile form and help page.

12 Figma screen references have been retrieved, including the personal-deadline dialog. The three follow-up prototype links have been applied: Student Deadlines, Teacher Deadlines Manager, and Student Question Papers. **Teacher · Student marks entry** now has a functional editor using existing app components. Its exact visual match remains pending because Figma's tool limit blocks detailed design retrieval.

## Demo data and storage

The reference semester is February 2026, matching the design. It is intentionally not the current live semester.

Student personal deadlines, per-student assignment progress, teacher assignments and recipients, personal teaching tasks, assignment drafts, attendance sessions, and assessment scores are stored in SQLite. The API validates writes, enforces ownership and role permissions, and rejects stale revisions with HTTP 409. Separate browser sessions see the same saved records after a reload or Refresh data.

Email/password authentication now replaces demo identity switching. The API binds to loopback. Public signup creates an isolated student workspace with no existing academic records. Connecting an existing student or teacher identity requires an email-bound, single-use invitation issued from the local administrator CLI. Eight reference student identities are seeded; the 42-student assignment counts remain Figma reference values. Email verification and password-reset delivery are not configured yet.

Open `#Login` or `#Signup` to use the new pages. There are no default account passwords. To connect a teacher account to the existing Maya Chen records, run:

```powershell
npm run auth:invite -- --email your-email@college.edu --user MC
```

Enter that email and the generated code on the signup page. Codes expire after 24 hours. `--user CS2401` connects the existing Alex student records instead. The CLI requires access to the database; never expose it as a public API. It refuses identities that already have an account.

Authentication tables are added automatically without resetting deadlines or marks. Development creates a persistent random signing secret in SQLite. Production requires `BETTER_AUTH_SECRET` (32+ random characters) and `BETTER_AUTH_URL` (the HTTPS frontend origin); keep those values out of source control. No bearer token is saved in browser storage. The former demo session endpoint is disabled by default and is enabled only by the isolated legacy integration-test fixture.

The database starts with sample records. Existing `scholarly:*` browser records are preserved and are **not automatically imported or deleted**, including earlier browser attendance records. New study-material and question-paper uploads use the authenticated API and database storage. Older browser-only PDF uploads, profile preferences, and question-review records remain in browser storage and are not automatically migrated.

Academic views calculate from the eight seeded students. Dr. Maya Chen can edit Data Structures and Database Systems. Attendance begins with historical counts through 15 February 2026; new sessions must be dated 16 February 2026 or later. Re-saving the same subject/date/session corrects its record without adding another class. A sample session saved during browser verification has six present and two absent students.

Each subject has Test 1, Test 2, and Course assessments worth 50 marks each. Students see only published scores; blank means ungraded and zero is a valid score. Unpublishing removes that assessment from student totals. Grades, attendance recommendations, and dashboards calculate from saved values. SGPA is a demo estimate; institution-specific grading rules are not configured. Existing databases receive the academic schema and seed once without resetting deadline records.

Failed backend edits retain a recovery copy under `scholarly:unsaved-backend:Student` or `scholarly:unsaved-backend:Teacher`. The status banner reports errors and offers retry/reload; it does not silently fall back to browser-only writes.

Source PDFs were not supplied by Figma. The archive and initial test-paper records therefore explain that no document is attached when viewed/downloaded. Upload a real PDF from the teacher view to exercise document storage and access. Uploaded files must be PDFs, have a PDF header, and be at most 20 MB. The server authorizes paper and material downloads by role and class access. A deployed service still needs durable shared storage, backup, and operational validation.

## Project structure

```text
src/App.tsx          Shared shell, routing and dashboards
src/Deadlines.tsx    Board, calendar and personal-deadline dialog
src/TeacherDeadlines.tsx Teacher tasks and common class assignments
src/Papers.tsx       Library, review, PDF storage and teacher uploads
src/Records.tsx      Marks, attendance and class overview
src/ui.tsx           Shared components and persisted state
src/backend.ts      API workspace loading, queued saves and conflict handling
src/teacher-data.ts  Shared teacher types and reference seed data
src/academic-data.ts Shared academic types and grading helpers
src/Auth.tsx         Login, signup and authenticated application boundary
src/auth.css         Responsive authentication page styles
server/auth.mjs      Better Auth configuration, schema migration and invitations
server/academics.mjs Academic schema, permissions and calculated projections
server/             HTTP API, validation, SQLite persistence and integration tests
src/data.ts          Typed sample data
src/styles.css      Design tokens and desktop styles
src/responsive.css  Tablet and mobile styles
src/remaining.css   Follow-up deadline and paper screen styles
src/assets.json     Local runtime asset paths only
public/assets/      Original downloaded Figma assets
design/             Retrieved Figma references and download provenance
```

## Next implementation phase

1. Retrieve the remaining teacher marks-entry screen design.
2. Configure email verification and password-reset delivery, plus account administration.
3. Add roster administration and institution-specific assessment and grading policies; replace remaining assignment reference counts.
4. Store PDFs on a server with authorization checks for locked papers.
5. Connect real planning/analysis services if desired, and replace all sample semester values with calculated data.

## Verification

Run `npm run test:api` for the API integration tests, and `npm run build` for TypeScript and production bundling. The tests cover persistence across server restarts, personal data isolation, read-only shared details, recipient filtering, input validation, transactions, role permissions, and stale-write rejection. Browser checks also confirmed a UI-created goal in SQLite and in a separate browser session, targeted teacher updates reaching only the intended student, and draft persistence after reload.

All 24 API tests pass, including signup, password hashing, cookie sessions, logout revocation, session persistence/expiry, invitation restrictions, rate limiting, attendance corrections, publication visibility, academic permissions, transactional rollback, and persistence after restart. Browser checks confirmed signup, a personalized protected workspace, session persistence after reload, and sign-out returning to login. Earlier checks confirmed attendance history and teacher score edits reaching student totals. TypeScript and production bundling pass.

Follow-up checks confirmed teacher task and assignment-draft persistence, selected-student recipient filtering, class-wide updates reappearing on the student board, active-assignment filtering, student board/list/subject filters, and correct paper-review statistics after subject filtering. All three follow-up screens fit a 390-pixel viewport without page-level horizontal overflow and load their local images successfully.

## Design source

[Sem-3 DTL Project in Figma](https://www.figma.com/design/tHyvilBwYvfFDv2bXl1vhZ/Sem-3-DTL-Project?node-id=0-1)

Original Figma assets are already downloaded. `scripts/download-assets.ps1` records the download process; temporary source URLs may expire, but the application only uses local asset paths.
