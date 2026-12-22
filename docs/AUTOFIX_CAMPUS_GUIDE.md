# AutoFix Campus — Architecture, Schema, Environment & Extension Guide

## Routes
- `/campus` — Role-switched hub (`Instructor` sidebar: Classes, Materials, Tasks, Quizzes, Students, Grades; `Student`: join class by code, offline-cached PDFs, quizzes, tasks; `Admin`: overview)
- `/campus/workshop` & `/campus/workshop/:taskId` — Full-car low-poly 3D workshop with 11 selectable systems, openable hood/doors/trunk/jack stands, 8 tools, 6 JSON state-machine tasks, step logging, and integrated bilingual RAG AI tutor
- `/campus/tutor` — Full-screen bilingual (`አማርኛ / English`) RAG AI tutor strictly scoped to enrolled class PDFs
- `/workshop` — Toyota Vitz (XP130) 1NR-FE 1.3L Healthy Car & Engine Simulation (plus 1-click switch to Full Diagnostic Lab and AutoFix Campus)

## Environment Variables (`.env`)
```env
# Server-side Gemini AI (never expose in VITE_ variables)
GEMINI_API_KEY=your_gemini_api_key

# Optional Appwrite backend (app works locally/offline via Zustand fallback if unset)
VITE_APPWRITE_ENDPOINT=https://cloud.appwrite.io/v1
VITE_APPWRITE_PROJECT_ID=your_project_id
VITE_APPWRITE_DATABASE_ID=autofix_ai
VITE_APPWRITE_COURSES_COLLECTION_ID=courses
VITE_APPWRITE_MATERIALS_COLLECTION_ID=course_materials
VITE_APPWRITE_LAB_ATTEMPTS_TABLE_ID=lab_attempts
```

## Database Schema (PostgreSQL / Supabase Reference)
```sql
create table classes (
  id uuid primary key default gen_random_uuid(),
  name text not null,
  code text unique not null,
  trade text not null default 'automotive',
  instructor_id uuid not null,
  created_at timestamptz default now()
);

create table enrollments (
  class_id uuid references classes(id) on delete cascade,
  student_id uuid not null,
  joined_at timestamptz default now(),
  primary key (class_id, student_id)
);

create table materials (
  id uuid primary key default gen_random_uuid(),
  class_id uuid references classes(id) on delete cascade,
  title text not null,
  unit text not null,
  language text not null default 'en',
  linked_task_id text,
  file_url text,
  page_count int not null default 1,
  uploaded_by uuid not null,
  created_at timestamptz default now()
);

create table material_chunks (
  id uuid primary key default gen_random_uuid(),
  material_id uuid references materials(id) on delete cascade,
  class_id uuid references classes(id) on delete cascade,
  page_number int not null,
  chunk_index int not null,
  content text not null,
  embedding double precision[] not null
);

create table quizzes (
  id uuid primary key default gen_random_uuid(),
  class_id uuid references classes(id) on delete cascade,
  material_id uuid references materials(id) on delete set null,
  title text not null,
  status text not null check (status in ('draft', 'approved')),
  created_by text not null check (created_by in ('manual', 'ai_suggested')),
  questions jsonb not null,
  created_at timestamptz default now()
);

create table practical_attempts (
  id uuid primary key default gen_random_uuid(),
  task_id text not null,
  class_id uuid references classes(id) on delete cascade,
  student_id uuid not null,
  score int not null,
  max_score int not null,
  mistakes int not null default 0,
  safety_violations int not null default 0,
  duration_sec int not null default 0,
  status text not null check (status in ('in_progress', 'submitted', 'approved', 'returned')),
  instructor_comment text,
  step_log jsonb not null default '[]'::jsonb,
  created_at timestamptz default now()
);
```

## Run Commands
```bash
npm install
npm run dev      # Express API + Vite dev server on http://localhost:3000
npm test         # Vitest unit & acceptance tests
npm run lint     # TypeScript strict check
npm run build    # Production bundle in dist/
```

## Adding a New Trade Module, Task, PDF Unit, or Language
1. **New Trade Module**: Create `/src/modules/<trade>/` with `parts.ts`, `tools.ts`, `tasks.ts`, and `index.ts` exporting a `TradeModuleManifest`, then register it in `TRADE_MODULES` inside `/src/modules/automotive/index.ts`.
2. **New Practical Task**: Append a `PracticalTaskDef` JSON object to `/src/modules/automotive/tasks.ts` with `preconditions`, `requiredTool`, `targetPart`, `isSafetyStep`, `points`, `penalty`, bilingual error messages, and hints.
3. **New PDF Unit**: In `/campus` → **Instructor** → **Materials**, upload a PDF/DOCX/TXT (or paste text notes), select the class and optional linked workshop task; pages are extracted, split into ~500-word chunks, embedded, and cached offline automatically.
4. **New Language**: Extend `CampusLanguage` in `/src/core/types.ts` and add translations in `/src/core/i18n.ts`.
