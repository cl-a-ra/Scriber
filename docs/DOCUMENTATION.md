# Scriber: Project Documentation

Live app: <https://scriber-theta.vercel.app> | Repository: [cl-a-ra/Scriber](https://github.com/cl-a-ra/Scriber)
Design details: [SDD.md](SDD.md)

## 1. What Scriber is

Scriber is an installable web app (PWA) for writing, designing and keeping words that matter: quotes, manifestation writing, daily affirmations and a mood-based quote chat. It is built with React, TypeScript and Vite on the front end, a small Express API, Firebase (Google sign-in and Firestore) for accounts and sync, and Google Gemini for optional AI-written text.

Guiding ideas:

- **Works without an account and without AI.** Guests keep everything on their device. Curated and reviewed quotes and the offline writer need no network or key.
- **AI is optional and server-side.** The Gemini key lives only in server environment variables.
- **Safety first for personal words.** Text that signals self-harm gets a caring message, never a quote.

## 2. Features by tab

The bottom/top navigation has six tabs (`src/components/Navbar.tsx`): Studio, Explore, Manifest, Mood, Saved, Profile.

| Tab | What it does |
| --- | --- |
| **Studio** | Write a quote on any topic, pick a category and aesthetic ("vibe"), generate it with AI or edit the text yourself. Three steps: **Write**, **Design** (font, background, colours) and **Share** (save to your collection, copy, export an image card, share to X, WhatsApp or Pinterest, or use the device's native share). A crisis screen runs on the topic box before anything is sent (see section 3). |
| **Explore** | Two views. **Discover**: curated and community inspiration, including a six-hour trending theme. **Daily affirmations**: an affirmation of the day and a bank of affirmations. |
| **Manifest** | Guided manifestation writing: an intention, a feeling and a practical action, a focus (Personal growth, Love & connection, Career & creativity, Abundance, Well-being, Adventure) and a method (free write, future self, gratitude, or the 3-6-9 ritual). Writing can be generated with AI, kept as a draft, saved as an entry, styled and exported. |
| **Mood** | A chat that asks how you feel (10 moods), then whether you want comfort, a push or perspective, and shows a reviewed quote from the Scriber collection. You can adjust it (Softer, Stronger, Shorter, Another), save it, and optionally have words written for what you said: instantly by the built-in writer, or by AI. Saving and skipping teach a small private learning profile. |
| **Saved** | Quotes you bookmarked or saved to your personal collection. |
| **Profile** | Google sign-in/sign-out, display name, bio and photo, theme colour, font, dark mode, the neobrutalist style switch, daily notification preference, sync status with **Sync now / retry**, and a confirmed import of guest data into your account. |

## 3. How quotes are produced

1. **Closed, reviewed quotes** (`src/lib/closedQuotes.ts`). A fixed library of hand-reviewed quotes, each tagged with moods, an intent (comfort, push, perspective), a length and optional everyday topics. `moodMatch.ts` ranks them by the chosen mood and intent, avoids ones already seen, and nudges ranking using the learning profile.
2. **Offline composer** (`src/lib/quoteComposer.ts`, templates in `composerTemplates.ts`). The Mood chat's "Write one for me" mirrors a few of the person's own words in a warm opening, then adds a closing line chosen from the closed quotes. No model and no network.
3. **Gemini via the API.**
   - `POST /api/open-quote`: a short quote for the Mood chat ("Try an AI-written one"). If the call fails the built-in quote stays on screen.
   - `POST /api/generate-quote`: Studio quotes with styling choices (font, background, accent colour, highlight words).
   - `POST /api/generate-manifestation`: Manifest writing and three reflection prompts. For the 3-6-9 method the server formats the 3/6/9 repetition ritual itself.
   Every AI response is validated against a strict contract (`src/lib/aiContracts.ts`) on the server and again in the browser. An invalid response becomes an error; the server never invents replacement content.

### Crisis safety behaviour

Implemented in `src/lib/safety.ts` and applied at several layers:

- A pattern check (`detectCrisis`) recognises wording about suicide or self-harm.
- The reply is a fixed, caring message (`CRISIS_MESSAGE`) that encourages reaching a trusted person or a local professional. **It deliberately contains no phone numbers**, because numbers change and a wrong one is worse than none.
- **No quote is produced**, there is no Save button on the message, and **nothing is saved or fed to the learning profile.**
- Where it applies:
  - Studio topic box: `screenFirstBox` runs before any request; no network call is made.
  - `POST /api/generate-quote`: also checks server-side and answers HTTP 422 `CRISIS_CARE` without calling the model.
  - `POST /api/open-quote`: answers `{ "text": CRISIS_MESSAGE }` without calling the model.
  - Mood chat: the built-in writer (`composeWithTone`) returns the care message, and the AI button routes crisis text to it.
- The Manifest AI guide is covered on the server: crisis wording in intention, feeling or action returns 422 `CRISIS_CARE` before any model call. The person's own writing box is not sent anywhere and is not screened.

## 4. Data storage

**On the device (localStorage).** Keys are scoped per account (`scopedStorageKey`), so guest data and each account's cache stay separate. Examples: `scriber_local_quotes_v1`, `scriber_saved_ids_v1`, `scriber_liked_ids_v1`, `scriber_feedbacks_v1`, `scriber_user_prefs_v1`, `scriber_manifestation_box_v1`, `scriber_mood_profile_v1`, `scriber_mood_kept_v1`. Signing out hides account data but keeps its offline cache on that device. Changing the app's origin does not migrate device-only writing.

**In the cloud (Firebase).** Google is the only sign-in provider. Signed-in data is stored in Firestore (the named database in `firebase.json`) under `users/{uid}`. Writes made offline go into an account-scoped queue (`src/lib/cloudSync.ts`) and retry on reconnect or focus; the Profile tab shows status and offers **Sync now / retry**. Guest data is separate; the Profile import copies only guest saved quotes, manifestations and an empty account draft.

**Firestore rules** (`firestore.rules`) in summary:

| Path | Access |
| --- | --- |
| `users/{uid}` | Owner only; `list` denied. Profile and preferences are validated (lengths, theme/font allow-lists, photo must be a small base64 JPEG/PNG/WebP data URL up to 200000 characters). |
| `users/{uid}/quotes/{id}` | Owner read/delete; owner create/update with validated quote shape (text 1-1000 characters). |
| `users/{uid}/saved_quotes/{id}` | Owner only, same quote validation. |
| `users/{uid}/manifestation_drafts/current` | Owner only; the document id must be `current`. |
| `users/{uid}/manifestations/{id}` | Owner only; validated draft fields plus `id`, `createdAt`, `fulfilled`. |
| `users/{uid}/mood_profile/current` | Owner only; `list` denied. Must contain exactly `moods` (max 10 entries), `intents` (max 3), `quotes` (max 300) and `updatedAt`. Aggregated counts only, never the person's words. |
| `public_quotes/{id}` | Anyone can read. Signed-in users can create valid quotes; the author can update/delete; anyone signed in may change only `likesCount` by exactly +1 or -1. |
| `public_quotes/{id}/feedbacks/{id}` | Anyone can read; signed-in users create feedback as themselves; authors update/delete their own. |

Rules are tested against the Firebase emulator (`src/firebase/rules.test.ts`).

## 5. Setup

Requirements: Node.js 22 or newer.

```bash
cp .env.example .env     # PowerShell: Copy-Item .env.example .env
npm install
npm run dev              # http://localhost:3010
```

Do not overwrite an existing `.env`. Development startup fails if port 3010 is busy. On Windows PowerShell use `npm.cmd` if script execution is restricted.

| Command | Purpose |
| --- | --- |
| `npm run dev` | Vite dev server with the API mounted (port 3010). |
| `npm test` | Node test runner over `src/server/*.test.ts` and `src/lib/*.test.ts`. |
| `npm run lint` | TypeScript type check (`tsc --noEmit`). |
| `npm run build` | `vite build` (to `dist/`) plus the server bundle `build/server.js`. |
| `npm start` | Run the production server (`node build/server.js`) serving `dist/` and `/api`. |
| `npm run test:firebase` | Auth and Firestore emulators plus the rules tests (needs Java 21+). |
| `npm run emulators` | Start the emulators for manual testing. |
| `npm run export:finetune` | Export training data (see `docs/own-model-finetune.md`). |
| `npm run docs:quotes`, `npm run docs:composer` | Regenerate the review documents for closed quotes and composer templates. |

## 6. Environment variables

Never commit `.env` and never put the key in a `VITE_` variable (those are exposed to browsers).

| Variable | Purpose |
| --- | --- |
| `GEMINI_API_KEY` | Server-only Gemini credential. Without it the AI routes answer 503 `AI_NOT_CONFIGURED`; everything else still works. |
| `GEMINI_MODEL` | Gemini model name. If unset the server uses `gemini-3.8-flash`. The server never switches models silently. |
| `PORT` | Production server port (default `3010`, must be 1-65535). Ignored on Vercel. |
| `HOST` | Bind address (default `0.0.0.0`). |
| `TRUST_PROXY_HOPS` | Integer 0-5, the number of trusted reverse-proxy hops. `0` locally, `1` on Vercel. Any other value makes the server refuse to start. |
| `APP_URL` | Hosting URL used for self-referential links. |
| `VITE_USE_FIREBASE_EMULATORS` | `true` uses local emulators. Honoured only in development. |

Firebase client configuration is in `firebase-applet-config.json`.

## 7. API reference

All routes are mounted under `/api` by `createApiApp()` (`src/server/app.ts`; routes in `src/server/apiRouter.ts`). Responses are sent with `Cache-Control: no-store`. JSON bodies are limited to 32 kb. Errors have the shape `{ "error": "<message>", "code": "<CODE>" }`.

| Method | Path | Body | Success | Errors | Rate limit |
| --- | --- | --- | --- | --- | --- |
| GET | `/api/health` | none | 200 `{ status: "ok", service: "scriber-api", aiConfigured: boolean }` | none | none |
| POST | `/api/generate-quote` | JSON: `userInput` (1-1000 chars, required), `category` (default `self-worth`), `aestheticStyle` (default `earthy-minimal`), `authorName` (optional, max 100). Unknown fields are rejected. | 200 generated quote: `text`, `authorName`, `category`, `visualStyle`, `fontFamily`, `backgroundStyle`, `accentColor`, `highlightWords`, `vibeBadge`, `stylingNotes` | 400 `INVALID_REQUEST`, 415 `UNSUPPORTED_MEDIA_TYPE`, 422 `CRISIS_CARE` (message is the care text), 429 `RATE_LIMITED` / `AI_QUOTA_EXCEEDED`, 502, 503, 504 (see below) | 10 per 10 min per IP, counter shared with `/api/generate-manifestation` |
| POST | `/api/generate-manifestation` | JSON: `intention` (max 180), `feeling` (max 180), `action` (max 240), `focus`, `method` (all required; `focus` and `method` from fixed lists) | 200 `{ text, reflectionPrompts: [3 strings] }` | as above, including 422 `CRISIS_CARE` when intention, feeling or action contains crisis wording | shared with `/api/generate-quote` |
| POST | `/api/open-quote` | JSON: `text` (1-600 chars, required), `mood`, `intent`, `tone` (`softer`, `stronger`, `shorter`, `default`), all optional | 200 `{ text }` (6-60 words). For crisis wording: 200 `{ text: <care message> }` with no model call. | 400, 415, 429 `RATE_LIMITED`, 502, 503, 504 | 10 per 10 min per IP, its own counter |
| GET | `/api/trending-themes` | none | 200 the current six-hour trending theme | none | none |
| GET | `/api/affirmation-of-the-day` | none | 200 one affirmation from the bank, chosen by day of the month | none | none |
| any | other `/api/*` | | | 404 `NOT_FOUND` | none |

Error codes produced by the shared handler and the Gemini service:

| Status | Code | Meaning |
| --- | --- | --- |
| 400 | `INVALID_REQUEST`, `INVALID_JSON` | Body failed validation / is not valid JSON. |
| 413 | `PAYLOAD_TOO_LARGE` | Body over 32 kb. |
| 415 | `UNSUPPORTED_MEDIA_TYPE` | Request was not `application/json`. |
| 422 | `CRISIS_CARE` | Quote topic signalled self-harm. |
| 429 | `RATE_LIMITED`, `AI_QUOTA_EXCEEDED` | Too many requests from this IP / provider quota reached. |
| 502 | `AI_EMPTY_RESPONSE`, `AI_INVALID_RESPONSE`, `AI_UNAVAILABLE` | Provider returned nothing, an unreadable or out-of-contract answer, or failed. |
| 503 | `AI_NOT_CONFIGURED`, `AI_MODEL_UNAVAILABLE`, `AI_BUSY`, `AI_CONFIGURATION_ERROR` | No key, wrong model name, provider busy, key rejected. |
| 504 | `AI_TIMEOUT` | Provider call exceeded 45 seconds. |
| 500 | `INTERNAL_ERROR` | Unexpected failure; details are logged, not returned. |

The browser client (`src/lib/aiClient.ts`) aborts a request after 60 seconds, refuses to call while offline, and shows the server's `error` message when there is one.

## 8. Testing

- `npm test` runs about 150 unit and API tests with the Node test runner and `tsx`. The API tests use an injected fake AI service, so no key or network is needed. They cover validation, rate limiting, error mapping, proxy-hop counting and the open-quote and crisis paths. Library tests cover closed quotes (every row is checked against the rules in `closedQuotes.ts`), mood matching, the composer, topics, safety, neobrutalist palettes, cloud sync queues and profile storage.
- `npm run lint` type-checks the whole project.
- `npm run test:firebase` checks Firestore rules against the emulator (Java 21+).
- Before saying a change works, run `npm run lint` and `npm test`.

## 9. Deployment on Vercel

Production: <https://scriber-theta.vercel.app>.

- `vercel.json` sets the Vite framework preset, `dist` as the output directory, and the build command `vite build && esbuild serverless/handler.ts --bundle --platform=node --format=esm --packages=external --outfile=api/index.js`.
- `serverless/handler.ts` exports `createApiApp()`; esbuild bundles it to `api/index.js`, which Vercel runs as a single function.
- Rewrites send `/api/*` to that function and every other path (except `assets/`) to `/index.html`, so the single-page app handles routing.
- Environment variables (set in Vercel, never in git): `GEMINI_API_KEY`, `GEMINI_MODEL` (the project uses `gemini-3.1-flash-lite`), and `TRUST_PROXY_HOPS=1`.
- A `git push` to `main` deploys automatically once the Vercel GitHub app has access to the repository; otherwise deploy manually with `npx vercel deploy --prod`.
- Add the hosted domain in Firebase Authentication > Settings > Authorized domains, or Google sign-in will fail there.
- After a deploy, check `/api/health`, Google sign-in and an AI generation.
- Caveat: the rate limiter keeps counts in memory, so on Vercel the limit is per serverless instance and only approximate.

The same API app also runs locally and on a plain Node host through `server.ts` (`npm run build`, `npm start`), which additionally serves `dist/`.

## 10. Troubleshooting

| Symptom | Likely cause and fix |
| --- | --- |
| AI buttons answer "AI generation is not configured yet" (503) | `GEMINI_API_KEY` is missing on the server. Set it in `.env` locally or in Vercel, then restart/redeploy. |
| "The configured AI model is unavailable for this account" | `GEMINI_MODEL` names a model the account cannot use. Change it. |
| "Too many generation requests" (429) | Rate limit hit: wait up to 10 minutes. |
| Server exits with "TRUST_PROXY_HOPS must be an integer between 0 and 5." | Fix the variable; use `0` locally and `1` on Vercel. |
| Dev server will not start | Port 3010 is busy; free it or stop the other process. |
| Google sign-in fails or the popup closes | The domain is not in Firebase authorized domains, pop-ups are blocked, or storage is blocked. Use Chrome or Edge and allow pop-ups. |
| Changes do not sync | Open Profile and use **Sync now / retry**. Pending writes stay queued on the device. If the device is out of storage, free space and retry before closing the page. |
| Old app version after a deploy | The PWA caches assets. Reload twice or clear site data. |
| Firestore permission errors after changing data shapes | Deploy the updated rules together with the client: `npm exec -- firebase deploy --only firestore:rules --project natural-land-slxdt` (needs an authorized account). |
