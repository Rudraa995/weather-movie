# Weather App

One-page interactive weather dashboard. Next.js (App Router) frontend + FastAPI backend, powered by OpenWeatherMap.

## Project structure

```
backend/   FastAPI service
frontend/  Next.js app
```

## Setup

### 1. Backend

```bash
cd backend
cp .env.example .env
# edit .env and set OPENWEATHER_API_KEY
pip install -r requirements.txt
uvicorn main:app --reload
```

Backend runs on http://localhost:8000

### 2. Frontend

```bash
cd frontend
npm install
npm run dev
```

Frontend runs on http://localhost:3000

Set `NEXT_PUBLIC_API_URL` in `frontend/.env.local` if backend is not on localhost:8000.

## Notes

- API key stays on backend; never exposed to frontend.
- Geolocation is requested on page load; denied permission falls back to Ahmedabad.

## Movie Search (TMDB + NeonDB + Groq AI)

### Setup
1. Create `.env.local` in `frontend/` with:
   - `TMDB_ACCESS_TOKEN=...`
   - `DATABASE_URL=...` (Neon pooled connection string)
   - `GROQ_API_KEY=...`
   - `GROQ_MODEL=openai/gpt-oss-120b`
2. Run the SQL migration in `frontend/db/migrations/001_init.sql` (or `db/migrations/001_init.sql`) in the Neon SQL Editor.
3. Anonymous user id is generated in the browser (localStorage) and sent as `X-User-Id`.

### Run
- Backend: `cd backend && pip install -r requirements.txt && uvicorn main:app --reload`
- Frontend: `cd frontend && npm install && npm run dev`

### Test
- Open http://localhost:3000/movies
- Search "inception", add/remove favorites, check My Favorites
- AI tab: recommendations and chat
- Incognito: new anonymous user; refresh keeps same id
