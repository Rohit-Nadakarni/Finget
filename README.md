# Finget

A life-first retirement planner for India. Instead of "how much do I need to retire?", Finget asks
**"what will your life look like?"**, turns that into a rupee model, and gives you a roadmap you can edit.

## What it does
- **Five numbers to start** - age, stop-working age, monthly spending, savings, monthly investing. No name/email/phone.
- **Just talk** - describe your life by voice (Web Speech API, English/Hindi) or text. We extract events and numbers.
- **Swipe your life events** - right = this will happen, left = not for me (wedding, child, home, parents' care, ...).
- **Life map** - one age axis: events roadmap, spending in today's rupees, and your corpus, aligned. Drag the retirement handle or any event.
- **Everything editable** - events, profile and every assumption (inflation 6%, medical 10%, return 8%, withdrawal 3.5%, ...).
- India-realistic defaults, rupee formatting in lakh/crore, EMIs that don't inflate, medical and education inflation tracked separately.

## Run locally
```
npm start        # http://localhost:5173  (PORT=8080 npm start to change the port)
npm test         # engine and intake tests
```
No dependencies, no build step: plain HTML, CSS and ES modules. Your plan is stored in your browser's localStorage only.

## Layout
```
index.html         app shell
js/app.js          steps, basics form, summary, profile editor
js/store.js        observable state + actions
js/model.js        projection engine (pure)
js/intake.js       text/voice -> events parser (pure)
js/ui/*            life map, event editor, swipe deck, assumptions, intake panel
docs/SPEC.md       the build contract between modules
```
Finget is a planning tool, not investment advice.
