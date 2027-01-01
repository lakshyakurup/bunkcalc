# BunkCalc

**Zero-backend · local-first attendance & bunk-budget calculator**

Every college student does the mental math: *“If I skip tomorrow, do I drop below 75%?”*  
BunkCalc answers it instantly.

## Live Demo

Once GitHub Pages is enabled:  
**https://lakshyakurup.github.io/bunkcalc/**

(Go to repo → Settings → Pages → Source: Deploy from branch → `main` / root)

## Features

- Clean monochrome dark UI
- Multi-subject tabs (add / switch instantly)
- +1 Attended / +1 Bunked quick actions
- Exact “how many can I skip” or “how many must I attend” calculation
- What-if simulator (slide future attend / bunk)
- localStorage persistence + JSON export/import
- 100% client-side — nothing leaves your browser

## The Math

Let $A$ = classes attended, $T$ = total classes held, $p = \text{target}/100$

**Current attendance**  
$$\frac{A}{T} \times 100$$

**Safe skips** (when already ≥ target)  
$$S = \left\lfloor \frac{A}{p} - T \right\rfloor$$

**Classes needed straight** (when below target)  
$$N = \left\lceil \frac{pT - A}{1 - p} \right\rceil$$

Edge cases handled:
- $T = 0$
- $A > T$ (validation)
- Target = 100% (no division by zero)

## Privacy

All data lives in `localStorage`. No accounts, no analytics, no network calls.

## License

MIT
