# BunkCalc

**Zero-backend · local-first attendance & bunk-budget calculator**

Every college student does the mental math: *“If I skip tomorrow, do I drop below 75%?”*  
BunkCalc answers it instantly.

## Stack

- Next.js 15 (App Router) + TypeScript
- Tailwind CSS (strict monochrome dark)
- Pure attendance engine with epsilon guards
- Zod-ready schema validation path
- Vercel-first deployment

## Live Demo

After Vercel import: `https://bunkcalc.vercel.app` (or your project URL)

## Features

- Multi-subject workspace (add / switch)
- +1 Attended / +1 Bunked
- Exact skip / recovery math (100% target safe)
- What-if trajectory simulator
- Schema-versioned localStorage + JSON export/import with sanitization
- `/api/health` endpoint
- Strict CSP + security headers

## The Math

```ts
current = (A / T) * 100
safeSkips = floor(A / p - T)          // when current ≥ target
need     = ceil((p*T - A) / (1 - p))  // when current < target
```

Guards: `T = 0`, `A > T`, `P = 100` (no division by zero), NaN/Infinity, float epsilon.

## Local Development

```bash
npm install
npm run dev          # http://localhost:3000
npm test             # unit tests (Node test runner)
npm run typecheck
npm run build
```

## CI

Every PR / push to `main` runs:

1. `tsc --noEmit`
2. `npm test`
3. Security hygiene scan (blocks `dangerouslySetInnerHTML`, `eval`, etc.)
4. `next build`

## Manual Steps (one-time)

1. Import the repo into **Vercel** → Framework Preset: Next.js → Deploy
2. (Optional) Set custom domain
3. Old vanilla files (`index.html`, `math.js`, `test/`) can be deleted after you confirm the Next.js version is live

## Privacy

All student data stays in the browser (`localStorage`). No accounts, no analytics, no required secrets.

## License

MIT © 2027 Lakshya Kurup
