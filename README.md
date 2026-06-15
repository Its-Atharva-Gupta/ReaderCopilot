# StudyNest

StudyNest is a school-focused study platform with a Django API and a Vite + React client. Students sign in with Firebase, complete invite-only registration in Django, browse notes by class/subject/chapter, upload handwritten note images, discuss notes with votes and threaded comments, open bundled textbooks in a reader, and use an OpenRouter-backed copilot while reading.

## Current Stack

| Concern | Current choice |
| --- | --- |
| Frontend | Vite 5 + React 18 + TypeScript + Tailwind |
| Backend | Django 4.2 + Django REST Framework |
| Database | PostgreSQL for the intended local workflow |
| Local fallback DB | SQLite if Postgres env is not configured |
| Auth | Firebase Auth in the client, Firebase ID token verification in Django |
| Client state | Zustand |
| Note image storage | Django local media storage in development |
| Note PDF generation | Pillow image-to-PDF + ReportLab text export |
| OCR | OpenRouter vision call from the backend |
| Teacher verification heuristic | OpenCV red-pen detection |
| Charts | Recharts |

## Repo Layout

```text
.
├── backend/          Django project, API apps, media, local venv
├── frontend/         React app, reader UI, dashboard, upload flow
├── boot-dev.sh       Local Postgres + backend + frontend orchestrator
├── AGENTS.md         Repo-specific working guidance
└── README.md
```

## What The Codebase Currently Does

- Firebase login plus Django registration gated by invite codes
- `AppUser` records mapped from Firebase users
- Notes organized by class, subject, and chapter
- Multi-image note uploads through Django `/api/notes/upload/`
- Automatic note PDF generation from uploaded note images
- OCR transcription for note images through OpenRouter
- Teacher-verification heuristic using red-pen detection
- Chapter locking once a teacher-verified note exists for that chapter
- Likes/dislikes with toggle and switch behavior
- Nested threaded comments with edit/delete and `@mention` support
- Leaderboard rankings for top uploaders and top liked contributors
- Analytics dashboard backed by note views, copilot queries, content coverage, and engagement metrics
- Textbook/document reader with bundled Class 8 books plus ad hoc uploaded PDFs, images, and text files
- Reader copilot that answers from current page context

## Active Frontend Routes

- `/login`
- `/register`
- `/`
- `/books`
- `/books/:bookId`
- `/feed`
- `/handwritten-notes`
- `/forum`
- `/notes/:id`
- `/upload`
- `/leaderboard`
- `/dashboard`

All routes except `/login` and `/register` are protected by Firebase auth plus successful Django registration.

## Active API Surface

### Users

- `POST /api/users/register/`
- `GET /api/users/me/`
- `GET /api/users/mentionable/?q=...`

### Notes

- `GET /api/notes/taxonomy/`
- `POST /api/notes/upload/`
- `POST /api/notes/copilot-query/`
- `GET /api/notes/`
- `POST /api/notes/`
- `GET /api/notes/<id>/`
- `POST /api/notes/<id>/ocr/`
- `POST /api/notes/<id>/pdf/`

### Social

- `POST /api/social/notes/<id>/vote/`
- `GET /api/social/notes/<id>/comments/`
- `POST /api/social/notes/<id>/comments/`
- `POST /api/social/notes/<note_id>/comments/<comment_id>/replies/`
- `PATCH /api/social/comments/<comment_id>/`
- `DELETE /api/social/comments/<comment_id>/`

### Analytics

- `GET /api/leaderboard/`
- `GET /api/analytics/dashboard/?months=6`

## Local Environment

### `backend/.env`

Typical values:

```env
DJANGO_SECRET_KEY=dev-only-secret-key
DJANGO_DEBUG=True
DATABASE_URL=postgresql://atharva@127.0.0.1:5433/studynest
FIREBASE_PROJECT_ID=your_firebase_project_id
ENABLE_RED_PEN_CHECK=False
```

Notes:

- `DATABASE_URL` is the main setting used by `backend/backend/settings.py`.
- If neither `DATABASE_URL` nor `DB_*` vars are set, Django falls back to `backend/db.sqlite3`.
- Firebase token verification depends on `FIREBASE_PROJECT_ID`.

### `frontend/.env`

```env
VITE_API_BASE_URL=http://127.0.0.1:8000
VITE_FIREBASE_API_KEY=
VITE_FIREBASE_AUTH_DOMAIN=
VITE_FIREBASE_PROJECT_ID=
VITE_FIREBASE_STORAGE_BUCKET=
VITE_FIREBASE_MESSAGING_SENDER_ID=
VITE_FIREBASE_APP_ID=
VITE_OPENROUTER_API_KEY=
```

Notes:

- `VITE_API_BASE_URL` should point at the Django server.
- The reader copilot uses `VITE_OPENROUTER_API_KEY`.
- Backend OCR also looks for an OpenRouter key and can read it from backend env, frontend env, or a root `.env`.

## Running Locally

### Recommended

```bash
./boot-dev.sh
```

This script:

- stops previous backend, frontend, and repo-local Postgres processes
- initializes `.postgres-data/` if needed
- starts PostgreSQL 16 on `127.0.0.1:5433`
- creates the `studynest` database if missing
- runs Django migrations
- runs `python manage.py seed_taxonomy`
- starts Django on `127.0.0.1:8000`
- starts Vite on `127.0.0.1:5173`
- writes logs to `.run/`

### Manual startup

Backend:

```bash
cd backend
venv/bin/python manage.py migrate
venv/bin/python manage.py runserver 127.0.0.1:8000 --noreload
```

Frontend:

```bash
cd frontend
npm install
npm run dev -- --host 127.0.0.1 --port 5173
```

## Seed Data And Utility Commands

Create starter taxonomy:

```bash
cd backend
venv/bin/python manage.py seed_taxonomy
```

Backfill missing PDFs for older notes:

```bash
cd backend
venv/bin/python manage.py backfill_note_pdfs
```

Create an invite code manually:

```bash
cd backend
venv/bin/python manage.py shell -c "from users.models import InviteCode; InviteCode.objects.get_or_create(code='ALPHA123')"
```

## Important Implementation Notes

- The active handwritten-note upload path uses Django local media storage, not Firebase Storage.
- A Firebase Storage helper still exists in `frontend/src/lib/firebase.ts`, but the implemented upload page uses `frontend/src/lib/api.ts` and `/api/notes/upload/`.
- `GET /api/notes/<id>/` records a note view for analytics.
- `POST /api/notes/copilot-query/` records reader copilot usage.
- Dashboard access is authenticated, but the current backend code does not restrict it to staff users.
- In Django `DEBUG`, Firebase verification has a development fallback that decodes an unverified token payload if normal verification is unavailable. Do not rely on that behavior in production.

## Testing Priorities

The existing backend tests cover:

- invite-code registration
- authenticated `/me`
- mentionable users search
- note list/create behavior
- teacher-verified chapter lock behavior
- OCR and local media upload responses
- vote toggling
- nested comments, edits, deletes, and mentions
- leaderboard responses
- note-view and copilot analytics recording
- analytics dashboard response shape

Run them with:

```bash
cd backend
venv/bin/python manage.py test
```

## Cleanup Notes

Keep generated and runtime artifacts out of version control:

- `.run/`
- `.postgres-data/`
- `backend/media/`
- `backend/db.sqlite3`
- `__pycache__/`
- frontend build output
- `*.tsbuildinfo`
