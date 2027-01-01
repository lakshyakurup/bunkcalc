# BunkCalc

**Academic Telemetry & Attendance Intelligence** — zero-backend, local-first.

Every student does the mental math: *“If I skip Friday, do I drop below 75%?”*  
BunkCalc turns that into a full monochrome dashboard.

## Stack

- Next.js 15 (App Router) + TypeScript + Tailwind
- Strict monochrome design system (obsidian / zinc / off-white)
- Pure attendance engine with weightage, aggregation & safety index
- Zero required environment variables · Vercel-ready

## Features

- **Executive KPI row** — overall %, safe bunks, at-risk count, projected average
- **Subject comparison SVG chart** with dashed target threshold
- **Full CRUD** subjects + Lecture/Lab weight multiplier
- **+1 Attended / +1 Bunked** + Undo stack
- **What-if trajectory simulator**
- **⌘K command palette** (switch subject, quick actions, export, share)
- **Shareable URL-hash snapshots** (no backend)
- Schema-versioned localStorage + JSON export/import
- `/api/health` + strict CSP / security headers

## Math

```ts
current = (A / T) * 100
safeSkips = floor(A / p - T)          // when ≥ target
need     = ceil((p*T - A) / (1 - p))  // when < target
weight multiplies both A and T for lab/practical credit
```

## Local

```bash
npm install
npm run dev
npm test
npm run typecheck
npm run build
```

## Deploy

Import `lakshyakurup/bunkcalc` into Vercel → Next.js preset → Deploy.  
Zero env vars required.

## License

MIT © 2027 Lakshya Kurup
