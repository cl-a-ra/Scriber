# Scriber: Software Design Document

Companion to [DOCUMENTATION.md](DOCUMENTATION.md) (setup, API reference, deployment).

## 1. Purpose and scope

Scriber lets people write and design quotes, write guided manifestations, read affirmations and get mood-matched quotes. This document describes how the system is built: components, modules, data, key flows, security, error handling, testing, limits and future work.

In scope: the React single-page app, the Express API, the Gemini integration, Firebase Auth/Firestore usage, local storage and the Vercel deployment. Out of scope: the offline model-training material (`finetune_colab.py`, `docs/own-model-*`), which supports research only. The on-device model runtime was removed and no model is shipped.

Design goals: works offline and as a guest; AI optional and never trusted blindly; the AI key never reaches the browser; personal words are treated with care.

## 2. Architecture overview

```mermaid
flowchart LR
  subgraph Browser
    SPA["React SPA + PWA<br/>src/App.tsx, components, lib"]
    LS[("localStorage<br/>scoped per account")]
  end
  subgraph Host["Vercel function or Node server"]
    FACT["createApiApp()<br/>src/server/app.ts"]
    ROUTER["apiRouter.ts<br/>rate limit, validation, crisis screen"]
    GS["geminiService.ts"]
  end
  GEM["Google Gemini"]
  FA["Firebase Auth<br/>(Google sign-in)"]
  FS[("Cloud Firestore<br/>firestore.rules")]

  SPA -- "fetch /api/*" --> FACT
  FACT --> ROUTER --> GS -- "JSON schema calls" --> GEM
  SPA <--> LS
  SPA -- "sign in" --> FA
  SPA -- "sync queue (cloudSync)" --> FS
  H1["server.ts (local / npm start)"] --> FACT
  H2["serverless/handler.ts -> api/index.js (Vercel)"] --> FACT
```

- **Single-page app**: React 19 function components, Vite build, PWA with cached assets. Heavy tabs, sheets and the Firebase client are loaded lazily.
- **API app factory** `createApiApp()` builds one Express app. Two thin hosts use it: `server.ts` (adds static serving of `dist/` and an SPA fallback; used by `npm run dev`-style local runs and `npm start`) and `serverless/handler.ts` (exports the app as the Vercel function). Vite's dev server also mounts it via `vite.config.ts`.
- **Firebase** is used only from the browser: Google sign-in and Firestore. The server never touches Firestore.
- **Gemini** is called only from the server with a key from environment variables.

## 3. Module breakdown

### 3.1 `src/server`

| File | Responsibility |
| --- | --- |
| `app.ts` | App factory: disables `x-powered-by`, parses and validates `TRUST_PROXY_HOPS` (0-5), sets `Cache-Control: no-store` on `/api`, JSON parser limited to 32 kb, mounts the router, JSON 404 for unknown `/api/*`, central error handler. |
| `apiRouter.ts` | Routes `health`, `generate-quote`, `generate-manifestation`, `open-quote`, `trending-themes`, `affirmation-of-the-day`; two rate limiters; content-type check; parse via contracts; crisis screen; maps `ContractError` to 400. |
| `geminiService.ts` | `createAIService()`: prompts, response JSON schemas, the Gemini call (45 s timeout, `temperature` 0.85), mapping provider failures to `ApiError`, re-validation of model output, 3-6-9 formatting. Injectable `generate` function for tests. |
| `apiError.ts` | `ApiError(status, code, message)`. |
| `*.test.ts` | API and open-quote tests with a fake AI service. |

### 3.2 `src/lib` (grouped)

| Group | Files | Role |
| --- | --- | --- |
| Contracts and AI client | `aiContracts.ts`, `aiClient.ts` | Shared request/response parsers (used on server and client), allow-lists for fonts, backgrounds and categories, `build369Practice`; browser `fetch` wrapper with 60 s abort and offline check. |
| Mood chat engine | `closedQuotes.ts`, `closedQuoteTopics.ts`, `quoteTopics.ts`, `moodMatch.ts`, `quoteComposer.ts`, `composerTemplates.ts`, `moodStore.ts`, `safety.ts`, `neoStyles.ts` | Reviewed quote library and topic tags; keyword mood and topic detection; ranking, adjustment and learning profile; offline composer; persistence and cloud profile sync; crisis detection; neobrutalist palette. |
| Quote and manifestation data | `quoteStore.ts`, `manifestationStore.ts`, `preferences.ts`, `profileStore.ts`, `cycleThemes.ts` | Scoped localStorage persistence, preferences parsing, local profile and photo preparation, curated quotes, six-hour themes and the affirmation bank. |
| Cloud | `firebase.ts`, `firebaseClient.ts`, `firebaseEnvironment.ts`, `firebaseCloud.ts`, `cloudContracts.ts`, `cloudSync.ts` | Lazy Firebase initialisation (emulator switch in dev), Firestore adapter, mutation validation, offline-first sync queue with retry and revision tracking. |
| Presentation | `themeStyles.ts`, `canvasExporter.ts`, `assets.ts`, `greeting.ts` | Theme and font configuration, quote-to-image export, bundled artwork, greeting text. |
| Training support (not shipped) | `finetuneExport.ts`, `finetuneSituations.ts` | Pure functions that turn reviewed quotes into training data for `scripts/export-finetune-jsonl.ts`. |

### 3.3 `src/components`

`Navbar` (six tabs), `QuoteStudio`, `QuoteCard`, `ManifestationBox`, `MoodChat`, `ProfileTab`, `DailyAffirmationModal`, `SixHourTrendingBanner`, `ThemeCustomizerModal`, `FeedbackModal`, `WelcomeCard`, `PwaInstallBanner`, and `BottomSheet` (sheet/responsive dialog primitive). `src/App.tsx` owns the active tab, auth state, local stores and the cloud sync lifecycle; ProfileTab and others are lazy-loaded.

## 4. Data model

Types live in `src/types`.

- `quote.ts`: `QuoteItem` (id, userId, authorName, text, category, visual style, font, background, accent colour, likes, timestamps), `QuoteFeedback`, `SixHourTrendingTheme`, unions for `QuoteCategory`, `FontChoice`, `ThemeColorPreset`, `BackgroundStyle`, `AestheticStyle`, and `SanctuaryTab` (`studio | explore | favorites | affirmations | manifest | mood | profile`; Saved is `favorites`, Daily affirmations is a view under Explore).
- `manifestation.ts`: `WritingMethod` (`freewrite`, `future-self`, `gratitude`, `369`), `ManifestationFocus`, `ManifestationGuideRequest`, `GeneratedManifestationGuide`, `ManifestationDraft`, `ManifestationEntry` (draft plus id, createdAt, fulfilled), `ManifestationState`.
- `moodChat.ts`: `MOODS` (10), `INTENTS` (comfort, push, perspective), `QUOTE_LENGTHS`, `ClosedQuote` (status draft/reviewed/approved), `MoodSignal`, `MoodProfile` (`moods`, `intents`, `quotes` counts and `updatedAt`), `OpenQuoteRequest`, `OpenQuoteResult`.

Storage mapping:

| Data | Device | Cloud |
| --- | --- | --- |
| Profile, preferences | scoped localStorage | `users/{uid}` |
| Generated/own quotes | `scriber_local_quotes_v1` | `users/{uid}/quotes` |
| Saved collection | `scriber_saved_ids_v1` | `users/{uid}/saved_quotes` |
| Manifestation draft and entries | `scriber_manifestation_box_v1` | `manifestation_drafts/current`, `manifestations` |
| Mood learning profile | `scriber_mood_profile_v1` | `users/{uid}/mood_profile/current` (written directly by `moodStore.ts`, outside the sync queue) |
| Kept mood words | `scriber_mood_kept_v1` | not synced |
| Public quotes and feedback | none | `public_quotes`, `public_quotes/{id}/feedbacks` |

## 5. Key flows

### 5.1 Open quote with crisis screening (Mood chat)

```mermaid
sequenceDiagram
  actor U as Person
  participant M as MoodChat
  participant C as aiClient
  participant A as /api/open-quote
  participant S as safety.ts
  participant G as Gemini
  U->>M: "Try an AI-written one"
  M->>S: detectCrisis(words)
  alt crisis wording
    M->>M: show built-in writer result (care message, no Save)
  else no crisis
    M->>C: generateOpenQuote
    C->>A: POST {text, mood, intent, tone}
    A->>A: rate limit, JSON + schema validation
    A->>S: detectCrisis(text)
    alt crisis wording (server check)
      A-->>C: 200 {text: CRISIS_MESSAGE}
      C-->>M: care message shown, nothing saved
    else safe
      A->>G: generateContent (JSON schema)
      G-->>A: {text}
      A->>A: parseOpenQuoteResult (6-60 words)
      A-->>C: 200 {text}
      C-->>M: AI quote card (Save / adjust)
    end
  end
  Note over M: On error the existing built-in quote stays on screen
```

### 5.2 First-box generate with `screenFirstBox` (Studio)

```mermaid
sequenceDiagram
  actor U as Person
  participant Q as QuoteStudio
  participant S as screenFirstBox
  participant C as aiClient
  participant A as /api/generate-quote
  participant G as Gemini
  U->>Q: Generate
  Q->>S: screenFirstBox(topic)
  alt care message returned
    S-->>Q: CRISIS_MESSAGE
    Q-->>U: care message, no network call, nothing saved
  else null
    Q->>C: onGenerateAI(topic, category, vibe)
    C->>A: POST /api/generate-quote
    A->>A: rate limit, parseQuoteRequest
    A->>A: detectCrisis(userInput) else 422 CRISIS_CARE
    A->>G: generateContent
    G-->>A: quote JSON
    A->>A: parseGeneratedQuote, category must match, author bound to request
    A-->>C: 200 quote
    C->>C: parseGeneratedQuote again
    C-->>Q: styled quote in canvas
  end
```

### 5.3 Sign-in and sync

```mermaid
sequenceDiagram
  actor U as Person
  participant P as ProfileTab / App
  participant FA as Firebase Auth
  participant Q as cloudSync queue
  participant FS as Firestore
  U->>P: Sign in with Google
  P->>FA: signInWithPopup
  FA-->>P: user (uid)
  P->>P: switch to account-scoped storage keys
  P->>FS: load snapshot (profile, quotes, saved, manifestations, draft)
  P->>P: merge pending local mutations over snapshot
  U->>P: edit / save
  P->>Q: enqueue validated mutation (stored locally)
  alt online
    Q->>FS: apply mutation (rules validate)
    FS-->>Q: ok, status synced
  else offline or failure
    Q-->>P: status offline/error, mutation stays queued
    Note over Q,FS: retried on reconnect or focus, or "Sync now / retry"
  end
```

## 6. Security design

- **Secrets**: `GEMINI_API_KEY` is read from the server environment only; it is never sent to the client, logged, or placed in a `VITE_` variable. `.env` is not committed.
- **Input validation**: every route parses its body through `aiContracts.ts` (type, length, allow-listed enums, no unknown fields). Invalid requests never reach the provider.
- **Output validation**: model output is parsed again (word counts, hex colour, highlights must appear in the quote, category must match, author forced to the request) and rejected with 502 rather than patched. The browser validates the response once more.
- **Prompt handling**: system prompts tell the model to treat the input JSON as data, not instructions; the model returns JSON constrained by a response schema.
- **Rate limiting**: `express-rate-limit`, 10 requests per 10 minutes per IP; one counter for `generate-quote` plus `generate-manifestation`, a separate one for `open-quote`.
- **Body limit**: 32 kb JSON; wrong content type gets 415.
- **Proxy trust**: `TRUST_PROXY_HOPS` is parsed strictly (0-5) so the real client IP is used behind a known number of proxies and spoofed `X-Forwarded-For` prefixes are ignored (tested).
- **Errors**: client messages are fixed strings; internals are logged without request content.
- **Firestore rules**: owner-only access under `users/{uid}`, field-by-field validation, size limits, `list` denied for the profile and mood profile, public quotes only editable by their author except +/-1 likes. See DOCUMENTATION.md section 4.
- **Privacy of mood data**: the learning profile stores counts only (mood, intent, quote id), never the typed words. Typed words are used for local keyword matching and, if the person asks for it, sent to the AI route.
- **Crisis safety**: see section 7.

## 7. Safety and error handling

- **Crisis path**: `detectCrisis` (regex over self-harm wording) leads to a fixed care message with no phone numbers, no quote, no Save and no learning signal. It is applied in Studio (`screenFirstBox`), on both server routes that take free text, in the composer, and in the Mood chat AI button.
- **Server errors**: all failures are `ApiError`s with a stable `code`; provider statuses are translated (404 to `AI_MODEL_UNAVAILABLE`, 503 to `AI_BUSY`, 429 to `AI_QUOTA_EXCEEDED`, 401/403 to `AI_CONFIGURATION_ERROR`, timeouts to `AI_TIMEOUT`). Anything unknown becomes `INTERNAL_ERROR` (500). A missing key is a clear 503, never a fake success.
- **Client**: `aiClient` turns network, timeout, JSON and contract failures into readable messages. The UI keeps existing writing and, in the Mood chat, the quote already on screen.
- **Storage**: localStorage failures are caught where the data is optional; for the sync queue, a persistence failure is reported and unsaved changes remain in memory while the page stays open.

## 8. Testing strategy

- Unit tests (Node test runner via `tsx`): pure logic in `src/lib` (closed quote rules, ranking, composer, topics, safety, palettes, sync queue, profile storage, training export).
- API tests: `createApiApp` with an injected fake `AIService`, exercising validation, error mapping, rate limits, malformed and oversized bodies, 404, proxy-hop counting and the open-quote and crisis paths. No network or key needed.
- Rules tests: `src/firebase/rules.test.ts` against the Firebase emulator (`npm run test:firebase`, Java 21+).
- Type check: `npm run lint`.
- Content review: closed quotes and composer templates are reviewed by people; generated review documents live in `docs/`.
- Not automated: UI end-to-end tests, real Gemini calls, real Google sign-in.

## 9. Known limitations

- The rate limiter is in memory, so on Vercel it is per serverless instance and approximate.
- Crisis screening covers Studio, the Mood chat and every API route that sends free text to the model (`generate-quote`, `generate-manifestation`, `open-quote`). The Manifest writing box itself stays on the device and is not screened.
- The Mood chat does not follow the neobrutalist style switch; it always uses its own neobrutalist look.
- Google sign-in works only on domains authorised in Firebase Authentication, so each new hostname needs adding.
- The crisis detector is a keyword pattern; it can miss unusual phrasing and cannot understand context.
- Kept mood words are device-only and are not synced.
- AI output depends on provider availability, quota and the configured model.

## 10. Future work

- Shared rate limiting (for example a managed key-value store) for multi-instance hosting.
- Crisis screening on any new free-text input.
- Let the Mood chat follow the app's style switch.
- Sync kept mood words and the mood profile through the main sync queue.
- End-to-end browser tests for the main flows.
- If an own-model approach is revisited, ship it server-side or as an opt-in with measured quality gates; the training tooling is kept for that.
