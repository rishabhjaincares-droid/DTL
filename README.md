# Scholarly academic workspace

A React + TypeScript implementation of the Sem-3 DTL Figma project. Vite provides a fast development server and production build; plain CSS keeps the original design tokens explicit, and locally installed Inter fonts avoid a runtime font service.

## Run locally

Node.js 20.19+ or 22.12+ is required. From this project folder:

```powershell
npm install
npm run dev
```

Open the local URL printed in the terminal (normally http://127.0.0.1:5173).

```powershell
npm run build
npm run preview
```

The build runs TypeScript validation before producing `dist/`.

## Implemented

- Student and teacher dashboard layouts, desktop navigation, mobile menu, and page search.
- Student deadlines with board/list views, filters, calendar, status changes, drag and drop, and personal deadline creation/editing/deletion.
- Teacher deadlines manager with personal teaching tasks, saved assignment drafts, entire-class or selected-student recipients, published-assignment filters and editing, calendar, and reference planning suggestions. Published assignments appear in the student demo only when Alex Johnson (CS2401) is included.
- A deterministic sample planner ordered by due date. The AI design is represented without claiming a live AI integration.
- Question-paper archive, locked/released states, teacher PDF uploads, and student PDF view/download for actual uploaded documents.
- Personal question scoring and topic analysis.
- Student marks, attendance, CSV reports, teacher demo attendance recording, and class overview with search/filter/sort.
- A supplementary profile form and help page.

12 Figma screen references have been retrieved, including the personal-deadline dialog. The three follow-up prototype links have been applied: Student Deadlines, Teacher Deadlines Manager, and Student Question Papers. **Teacher · Student marks entry** is the only original screen still pending detailed design retrieval; it is not one of the three follow-up links.

## Demo data and storage

The reference semester is February 2026, matching the design. It is intentionally not the current live semester.

There is no server, login, database, or real separation between user accounts. The role selector switches demo views. Metadata is saved in `localStorage` under `scholarly:*`; uploaded PDFs are saved in the browser's IndexedDB database `scholarly-files`. Other devices and browser profiles cannot access these records. Student marks and semester attendance totals remain sample data, independent of the teacher's local attendance draft. Only eight sample roster students are provided.

Source PDFs were not supplied by Figma. The archive and initial test-paper records therefore explain that no document is attached when viewed/downloaded. Upload a real PDF from the teacher view to exercise document storage and access. Uploaded files must be PDFs, have a PDF header, and be at most 20 MB. This local validation is not a substitute for server-side validation in a deployed product.

## Project structure

```text
src/App.tsx          Shared shell, routing and dashboards
src/Deadlines.tsx    Board, calendar and personal-deadline dialog
src/TeacherDeadlines.tsx Teacher tasks and common class assignments
src/Papers.tsx       Library, review, PDF storage and teacher uploads
src/Records.tsx      Marks, attendance and class overview
src/ui.tsx           Shared components and persisted state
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
2. Add authentication with enforced student/teacher roles.
3. Connect shared persistence for classes, deadlines, marks and attendance.
4. Store PDFs on a server with authorization checks for locked papers.
5. Connect real planning/analysis services if desired, and replace all sample semester values with calculated data.

## Verification

The production build and TypeScript checks pass. Browser checks confirmed deadline creation surviving reload, paper release propagating between demo roles, question-score totals updating, attendance surviving reload, no broken dashboard images, and mobile dashboard/deadline pages fitting a 390-pixel viewport. These checks are for the local demo; no backend integration is present or implied.

Follow-up checks confirmed teacher task and assignment-draft persistence, selected-student recipient filtering, class-wide updates reappearing on the student board, active-assignment filtering, student board/list/subject filters, and correct paper-review statistics after subject filtering. All three follow-up screens fit a 390-pixel viewport without page-level horizontal overflow and load their local images successfully.

## Design source

[Sem-3 DTL Project in Figma](https://www.figma.com/design/tHyvilBwYvfFDv2bXl1vhZ/Sem-3-DTL-Project?node-id=0-1)

Original Figma assets are already downloaded. `scripts/download-assets.ps1` records the download process; temporary source URLs may expire, but the application only uses local asset paths.
