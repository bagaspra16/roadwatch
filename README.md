# ROADWATCH — Road Intelligence & Public Accountability Platform

ROADWATCH is a civic infrastructure intelligence platform that transforms anonymous citizen road-damage reports into persistent public incident records, traceable SP4N-LAPOR! government escalation packages, and independently audited repair outcomes with 30/60/90-day monitoring.

---

## Core Product Principles

- **Zero Reporter Authentication:** Citizens never register, log in, or provide personal identity information to report hazards or confirm road conditions.
- **Passwordless Report Recovery:** Every report generates a persistent `RW-YYYY-XXXXXX` Incident ID and a cryptographically secure `RWK-XXXX-XXXX-XXXX-XXXX` private access code. Only an HMAC-SHA256 hash is stored server-side.
- **AI as Analytical Assistant:** Groq Qwen Vision (`GROQ_VISION_MODEL`) classifies damage and compares before/after repair photographs using strict Zod-validated JSON schemas, explicit limitations, and human-override audit trails. AI unavailability never drops a citizen report.
- **Complements Official Channels:** ROADWATCH prepares structured SP4N-LAPOR! dossiers (`https://www.lapor.go.id/`) for independent citizen submission and tracks ticket references and confirmation screenshots.

---

## Architecture Overview

ROADWATCH is implemented as a Next.js App Router modular monolith:

- `src/lib/domain/` — Domain types and controlled status transition state machine (`lifecycle.ts`).
- `src/lib/security/` — Cryptographic token hashing, signed `HttpOnly` reporter cookies, magic-byte image upload validation, sliding-window rate limiting, and Supabase Admin Auth gating.
- `src/lib/geo/` — Coordinate validation, Haversine distance, Google Maps / OSM links, text similarity, and road authority recommendations.
- `src/lib/ai/` — Server-side Groq Vision API client (`groq-vision.ts`) with timeouts, bounded retries on transient HTTP errors, and Zod schema validation (`schemas.ts`).
- `src/lib/repositories/` — Unified persistence interface (`types.ts`) with:
  - **Production:** `supabase-repository.ts` (Supabase PostgreSQL + PostGIS spatial RPCs + private Supabase Storage bucket).
  - **Local Dev Fallback:** `local-repository.ts` (`.roadwatch-data/` filesystem store when Supabase env vars are omitted).
- `src/lib/services/incident-service.ts` — Core orchestration across reporting, duplicate detection, community confirmations, official escalation, repair verification, 30/60/90-day monitoring, and moderation.
- `supabase/migrations/` — Idempotent SQL migrations enabling PostGIS, normalized schema, RLS policies, spatial RPCs, and storage bucket constraints.
- `supabase/functions/analyze-incident/` — Standalone Supabase Edge Function for Groq Qwen Vision inference.

---

## Environment Variables

Copy `.env.example` to `.env.local` and configure:

| Variable | Required In Prod | Purpose |
| --- | --- | --- |
| `NEXT_PUBLIC_APP_URL` | Yes | Canonical base URL used in receipts and complaint packages |
| `NEXT_PUBLIC_MAP_STYLE_URL` | Optional | Optional custom MapLibre style JSON (defaults to OpenStreetMap Standard + Nominatim API with zero key required) |
| `NEXT_PUBLIC_SUPABASE_URL` | Yes | Supabase project URL |
| `NEXT_PUBLIC_SUPABASE_ANON_KEY` | Yes | Supabase public anon key (strictly constrained by RLS) |
| `SUPABASE_SERVICE_ROLE_KEY` | Yes | Server-only service role key (never exposed to browser) |
| `GROQ_API_KEY` | Yes (for AI) | Server-only Groq API key |
| `GROQ_VISION_MODEL` | Yes (for AI) | Verified Qwen vision model identifier on Groq |
| `ROADWATCH_TOKEN_PEPPER` | Yes | 32+ byte random hex secret for HMAC token hashing |
| `ROADWATCH_STORAGE_MODE` | Optional | `auto` (default), `supabase`, or `local` |
| `ROADWATCH_LOCAL_ADMIN_PASSCODE` | Local only | Optional passcode ONLY when Supabase Auth is disabled |

---

## Local Development

```bash
npm install
cp .env.example .env.local
npm run dev
```

Open `http://localhost:3000`:
- `/` — Public landing page & live registry statistics
- `/report` — Anonymous road damage reporting (camera/upload + GPS/MapLibre picker)
- `/map` — Interactive MapLibre GL hazard map with clustering & filters
- `/incidents/[incidentNumber]` — Incident detail, community validation, SP4N-LAPOR! package, repair audit, and 30/60/90-day checkpoints
- `/track` — Passwordless private report recovery via Incident ID + Private Access Code
- `/admin/login` & `/admin` — Protected administrator console

---

## Database & Supabase Setup

1. Create a Supabase project and enable **PostGIS**.
2. Apply all SQL migrations in `supabase/migrations/` in order (`202612040001` through `202612040004`) via Supabase CLI (`supabase db push`) or SQL Editor.
3. Create an administrator account in **Supabase Auth -> Users**, then register its UUID in `public.admin_users`:
   ```sql
   insert into public.admin_users (user_id, email, role)
   values ('<AUTH_USER_UUID>', 'admin@yourdomain.org', 'ADMIN');
   ```
4. *(Optional)* Deploy the Edge Function:
   ```bash
   supabase functions deploy analyze-incident
   supabase secrets set GROQ_API_KEY=... GROQ_VISION_MODEL=...
   ```

---

## Verification & Deployment (Vercel)

Run automated tests, typechecking, linting, and production build:

```bash
npm run test
npm run typecheck
npm run lint
npm run build
```

To deploy on Vercel:
1. Push repository to GitHub and import into Vercel.
2. Set all production environment variables (`NEXT_PUBLIC_SUPABASE_URL`, `NEXT_PUBLIC_SUPABASE_ANON_KEY`, `SUPABASE_SERVICE_ROLE_KEY`, `GROQ_API_KEY`, `GROQ_VISION_MODEL`, `ROADWATCH_TOKEN_PEPPER`, `NEXT_PUBLIC_APP_URL`, `ROADWATCH_STORAGE_MODE=supabase`).
3. Leave `ROADWATCH_LOCAL_ADMIN_PASSCODE` unset in production.
