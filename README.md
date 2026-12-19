# DhanPath — Your Life Plan

This is the source export of the conversation-first DhanPath prototype (published version dated 19 December 2026, source revision bf29948974285f687d0743e1107729a6ee041694).

## Run locally

1. Extract the ZIP.
2. Open the extracted `DhanPath-source` folder.
3. Open `dist/index.html` in your browser, or start a local server:

   ```sh
   python3 -m http.server 8000 --directory dist
   ```

   Open http://localhost:8000 in a browser. This build uses plain HTML, CSS and JavaScript; no package installation or compilation is required.

For voice input, use a compatible browser on localhost or HTTPS and allow microphone access. Speech recognition depends on the browser's speech service and may process audio externally. If it is unavailable, use typing or the device keyboard's dictation function.

## Source structure

- `dist/index.html` — entry page.
- `dist/style.css` — responsive styling, with mobile story, swipe and timeline layouts.
- `dist/story.js` — story interpretation, voice interaction, milestone review, editable timeline and projected expense chart.
- `dist/app.js` — financial planning engine, goal funding, risk discussion, investment/loan records, protection, tax and annual checklist.
- `dist/locations.js` — Indian state/UT and selected city options.

## Design and limitations

- This is the working frontend prototype, not a production advisory platform.
- Story interpretation uses a local, rule-based parser, not a connected AI model. The suggested milestones and financial assumptions are editable, not predictions.
- Type or speak a story, review milestones, then connect the timeline to the full financial plan. Sample stories and a complete example are included.
- User plan data is stored locally in the browser when saved. There is no authentication, bank integration, cloud database or staffed adviser service.
- The product does not generate regulated investment or insurance recommendations. It supports recording externally received professional advice.
- Financial calculations are illustrative; city-specific verified cost data is not integrated.
- Physical-phone microphone and swipe behaviour still require device testing.

## Deployment

The `dist` folder can be served by any standard static website host. The export intentionally omits the hosted project's identity, Git metadata and credentials. For a production implementation add a secure backend, model integration, privacy controls, verified datasets, professional review workflows and comprehensive testing.

## Optional AI mode

Run `node server.mjs` (Node 18+) instead of a static server. Put `OPENROUTER_API_KEY=...` (and optionally `OPENROUTER_MODEL=...`) in a `.env` file next to `server.mjs`; `.env` is git-ignored and the key never reaches the browser. Without it the app falls back to the built-in rule-based reader. See `AI_INSTRUCTIONS.md` for the guardrails the model prompt follows.

## Accounts, tracking and admin

`.env` also takes `GOOGLE_CLIENT_ID` (Google sign-in) and `ADMIN_EMAIL` (who may open `/admin.html`). Signed-in users get their plan saved on the server under `data/` (git-ignored) and can delete it from the account menu. Usage analytics are anonymous page/step counts only, with an opt-out in the footer. Google requires `http://localhost:8000` under "Authorized JavaScript origins" for the client ID; it does not accept plain IP addresses.
