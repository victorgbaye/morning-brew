# Morning Brief

Personalized AI-powered morning news podcast app. Built for the ElevenLabs x Firecrawl hackathon.

## What it does
- User sets their interests (people, companies, trends, careers, topics)
- Every morning (or on demand), the app:
  1. Searches the web via **Firecrawl Search API** for each interest
  2. Synthesizes results into a podcast script via **Claude (claude-3-5-sonnet)**
  3. Converts the script to audio via **ElevenLabs TTS**
  4. Stores the MP3 in **AWS S3**
- User plays the podcast and reads curated articles with sources/links
- User can start a **voice conversation** with an **ElevenAgents** agent that has today's news as context, to ask follow-up questions

## Monorepo structure
```
morning-brief/
├── backend/     Go API
├── mobile/      Expo (React Native — iOS + Android)
└── web/         Next.js 14 (SSR, Tailwind)
```

## Tech stack
| Layer       | Technology |
|-------------|-----------|
| Backend     | Go, Chi router, pgx (PostgreSQL) |
| Mobile      | Expo + Expo Router v3, TypeScript |
| Web         | Next.js 14 App Router, Tailwind CSS |
| Database    | PostgreSQL |
| Auth        | JWT + Google OAuth |
| Audio store | AWS S3 |
| Search      | Firecrawl Search API |
| Script gen  | Anthropic Claude (claude-3-5-sonnet-latest) |
| Voice/TTS   | ElevenLabs TTS (eleven_turbo_v2_5) + ElevenAgents |

## Key backend services
- `internal/services/firecrawl/` — SearchMultiple: searches each interest, returns articles
- `internal/services/claude/` — GeneratePodcastScript: takes search results, returns title + script (~600-750 words, 4-5 min)
- `internal/services/elevenlabs/` — TextToSpeech + GetAgentToken (passes news context as dynamic_variable)
- `internal/services/s3/` — UploadAudio: uploads MP3, returns public URL
- `internal/services/scheduler/` — Per-minute cron, fires GeneratePodcast for users whose delivery_time matches current time in their timezone

## API routes
```
POST /auth/register
POST /auth/login
GET  /auth/google
GET  /auth/google/callback

GET  /me
PUT  /me/settings          { delivery_time, timezone, name }

GET  /interests
POST /interests             { name, type }
DELETE /interests/:id

GET  /podcasts/today
GET  /podcasts              (history, last 20)
POST /podcasts/generate     (on-demand, async — poll today for status)
GET  /podcasts/:id/articles
GET  /podcasts/agent-token  (returns ElevenAgents signed_url with news context)
```

## Database schema
- `users` — id, email, name, avatar_url, google_id, password_hash, delivery_time (TIME), timezone, created_at
- `interests` — id, user_id, name, type (person|company|trend|career|topic)
- `podcasts` — id, user_id, title, script, audio_url, duration_s, status (pending|generating|ready|failed), generated_at
- `articles` — id, podcast_id, interest_id, title, url, source, snippet, published_at

## ElevenAgents setup
- Use a **Blank Agent** (not Personal Assistant or Business Agent)
- System prompt uses `{{news_context}}` dynamic variable — today's podcast script injected per session
- Agent ID goes in `ELEVENLABS_AGENT_ID` env var
- Agent purpose: voice Q&A companion for follow-up questions about today's news

## Running locally
```bash
# Backend
cd backend && cp .env.example .env  # fill in keys
make migrate                         # run migrations against PostgreSQL
make run                             # starts on :8080

# Web
cd web && cp .env.example .env.local
npm install && npm run dev           # starts on :3000

# Mobile
cd mobile && cp .env.example .env
npm install && npx expo start
```

## Design
- Dark theme: background `#0f0f0f`, cards `#1a1a1a`, accent orange `#f97316`
- Consistent across web and mobile
