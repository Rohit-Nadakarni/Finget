# Finget - build contract

Finget is a life-first retirement planner for Indians. Instead of "how much to retire?", it asks "what will your life look like?",
turns that into a rupee model, and shows a roadmap the user can edit. Plain static site: HTML + CSS + ES modules, **no build step, no npm deps**.
Run: `npm start` -> http://localhost:5173 (`PORT=5175 node server.mjs` for another port). Tests: `npm test` (node:test).

## Product rules (from the founder)
- Visual roadmap ("life map") with life expenses aligned to it.
- The user can just *talk* (voice button) or type free text; we turn it into events. Sample texts provided.
- Swipe cards for life events: **right = this will happen, left = not for me**.
- The model predicts the life; **everything is editable** by the user.
- Reasonable, India-realistic assumptions, shown and editable.
- **Never collect info with zero/low bearing on the financial model.** No name, email, city, gender. Only fields in `DEFAULT_PROFILE`.
- Tone: calm, plain English, no jargon, no product selling. We are a planner, not a fund distributor.

## Files and owners (do NOT edit files you do not own)
| File | Owner |
|---|---|
| `js/defaults.js`, `js/store.js`, `js/format.js`, `server.mjs`, `index.html`, `js/app.js`, `css/base.css` | lead (read-only for you; ask in your report if you need a change) |
| `js/model.js`, `test/model.test.mjs` | **engine** agent |
| `js/intake.js`, `js/ui/intakePanel.js`, `css/intake.css`, `test/intake.test.mjs` | **intake** agent |
| `js/ui/lifeMap.js`, `js/ui/eventEditor.js`, `css/lifemap.css` | **lifemap** agent |
| `js/ui/swipeDeck.js`, `js/ui/assumptionsPanel.js`, `css/swipe.css`, `css/assumptions.css` | **swipe** agent |

## Data model (see js/defaults.js - read it first)
```
state = { profile, assumptions, events: Event[], ui }
profile      = { age, retireAge, lifeExpectancy, monthlyExpense, currentSavings, monthlySaving, retirementExpenseRatio, retirementIncomeMonthly }
assumptions  = { inflation, healthInflation, educationInflation, preReturn, postReturn, withdrawalRate, savingsStepUp }   // percents as plain numbers (6 = 6%)
Event        = { id, type, label, age, oneTime, monthlyDelta, years, inflationClass, inflates, pauseSavingsYears, enabled, source, note }
```
All Event money is in **today's rupees**. `oneTime` is paid in the year the user is `age`, inflated from today to that year
by the event's `inflationClass` rate (`general|health|education` -> `inflation|healthInflation|educationInflation`).
`monthlyDelta` is an extra monthly cost starting at `age`, lasting `years` (null = until life expectancy; 0 = none). It is inflated like
`oneTime` unless `inflates === false` (fixed nominal amount, e.g. a home-loan EMI: it does NOT grow with inflation).
`pauseSavingsYears` = the user stops investing for that many years starting at `age` (sabbatical, starting a business).
Events with `enabled:false` are ignored by the model. Events occurring after `lifeExpectancy` are ignored.

## Engine contract - `js/model.js`
`export function project(state) -> { rows, summary }` (pure, no DOM, never throws on odd input - clamp and add a `warnings` string instead).
One row per year of age from `profile.age` to `lifeExpectancy - 1`:
```
row = { age, t /*years from now*/, phase: 'saving'|'retired',
        livingExpense,     // nominal ₹ for the year. Saving phase: monthlyExpense*12 inflated. Retired: that * retirementExpenseRatio (inflated)
        eventOneTime,      // nominal ₹ one-offs hitting this year
        eventRecurring,    // nominal ₹ recurring event costs this year
        totalExpense,      // livingExpense + eventOneTime + eventRecurring
        contribution,      // ₹ invested this year (0 when retired or savings paused). monthlySaving*12, stepping up savingsStepUp% a year
        retirementIncome,  // nominal ₹ pension/rent (inflated), 0 before retirement
        startBalance, growth, withdrawal /* net draw after retirementIncome, >=0 */, endBalance /* never below 0 */,
        realExpense,       // totalExpense deflated to today's ₹ (for charts)
        activeEventIds: string[] }
summary = { valid, warnings: string[],
  corpusNeeded,        // ₹ nominal at retirement so retirement cash-flows (expenses+events-income) last to lifeExpectancy, discounted at postReturn
  corpusProjected,     // ₹ nominal balance at retireAge from current savings + contributions at preReturn
  gap,                 // corpusNeeded - corpusProjected (>0 = shortfall)
  onTrack,             // gap <= 0 AND balance never hits 0 before lifeExpectancy in rows
  depletionAge,        // first age the balance hits 0, or null
  requiredMonthlySaving, // today's ₹ monthly saving (stepping up savingsStepUp%/yr) that makes gap == 0 (0 if already on track)
  earliestRetireAge,   // smallest age (>= profile.age+1, <= lifeExpectancy-1) at which the plan works with everything else unchanged, or null
  withdrawalRuleCorpus,// ₹ nominal: first-year retirement expense / withdrawalRate - the rule-of-thumb cross-check
  firstYearRetirementExpense, firstYearRetirementExpenseToday, // nominal and today's ₹, annual
  yearsFunded }        // years of retirement the corpus covers (>= lifeExpectancy-retireAge means fully funded)
```
Also export helpers: `projectWith(state, profilePatch)` (cheap what-if), `inflateTo(amountToday, years, ratePct)`.
Cash-flow timing and rounding are the engine's call; document the convention at the top of model.js.
If `retireAge <= age` -> retired from year 0 (contribution 0). If `retireAge >= lifeExpectancy` -> warn, treat as never retiring.

## UI module contract
Every UI module exports `mount(rootEl, store)` where `store` is `import * as store from '../store.js'` passed in by app.js:
`store.getState() store.getProjection() store.subscribe(fn)->unsub store.setProfile(patch) store.setAssumptions(patch)
store.addEvents(list, source) store.updateEvent(id, patch) store.removeEvent(id) store.setUi(patch) store.markSwiped(type) store.reset()`
- `mount` renders into `rootEl` and re-renders on `store.subscribe` - but **don't clobber an input the user is typing in** (patch values / keep focus, or render only on `change`/pointerup).
- Return an optional `destroy()`.
- Use `el()`, `fmtINR()` etc. from `../format.js`. Use CSS variables and classes from `css/base.css` (buttons `.btn .btn-primary .btn-ghost`, `.card`, `.chip`, `.field`, `.muted`, `.row`). Prefix your own classes (`lm-`, `sw-`, `in-`, `as-`) so nothing collides.
- Mobile first (works at 375px), keyboard accessible, `prefers-reduced-motion` respected, no external network calls, no CDN/fonts/libs. Charts are hand-rolled SVG.
- Each module's CSS goes in its own css file, which `index.html` already links.
- Money is shown in Indian style via `fmtINR` (₹45 L, ₹1.2 Cr).

## Design language
Warm, calm, trustworthy - not a bank, not a casino. See `css/base.css` variables (`--bg --ink --muted --accent --accent-2 --warn --bad --card --line --radius`).
Event colour coding for the roadmap: general = `--accent`, health = `--bad`, education = `--accent-2`, savings-pause = `--warn`.

## Rules for agents
- Stay inside your files. If you find a bug in a lead file, say so in your final report instead of editing.
- Verify what you build: `node --test` for logic. For UI you may serve on your own port (`PORT=5174..5177 node server.mjs`, run in background and stop it when done) and look at it in the built-in browser. Do not leave servers running.
- Do not run git commands (the lead commits).
- Final report: what you built, exported names/signatures, anything the lead must wire or fix, known gaps. Keep it under 250 words.
