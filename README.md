# Mahgoub Marketing Agents

AI marketing operating system: one shared Brand Brain, agents that read it and write back through a versioned, approved write path, and no fabricated data.

Stack: Next.js (App Router, static export) · TypeScript · Tailwind v4 · Supabase (auth, Postgres, RLS) · Cloudflare Pages.

## Status

Phase 0 (foundation) and Phase 1 (Brand Brain) in progress.

## Local development

```bash
npm install
cp .env.example .env.local   # fill Supabase URL + anon key
npm run dev
```

## Schema

See `MIGRATIONS.md`. Apply with the Supabase CLI (`supabase db push`) or by running the migration file against the project's Postgres connection.

## Rules that are code, not promises

- Tagged claims: `FACT` / `INFERENCE` / `ASSUMPTION` / `MISSING` on every Brand Brain field, with source and confidence.
- `FACT` without a named source is rejected before write (`lib/brand-brain/rules.ts`).
- History is append-only; every write creates a new version with a diff and a reason.
- Tag promotion to `FACT` requires a human approval row.
- COD calculator is pure code with unit tests (`lib/cod.ts`).

## Environment (created 2026-12-22)

Supabase project `ngxfuixevxvzkibikhub` (Europe), under the account on `mahgobmost+mma@gmail.com`.
Keys live in `.env.local` (git-ignored) and in the Cloudflare Pages build environment, never in the repo.
