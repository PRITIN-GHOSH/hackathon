# RescueEcho — Hear the Danger Behind the Words

## Start on Windows x64

Extract the whole ZIP and double-click **Start RescueEcho.cmd**. A local browser tab opens on an available port. Keep the console open while using the app and close it to stop the server.

Select **Explore the worked brief offline** to inspect an English practice report, review its evidence, and export the brief. The example uses fixed fictional material. For new reports and follow-ups, set GEMINI_API_KEY in the environment or copy .env.example to .env and enter your own key before starting. The app asks for consent before sending report content to Gemini.

## Development

With Node.js 24 and npm installed, run `npm ci`, `npm test`, `npm run lint` and `npm run build`. Start the development server with `npm run dev`. The live API checks run with `node qa/randomized-qa.ts` against port 3000 or QA_BASE_URL.


RescueEcho is a universal, open-ended, multimodal emergency intelligence platform that transforms unpredictable, messy real-world communication (text, multiple voice clips, photographs/screenshots, short video clips, and optional location) into structured, evidence-grounded, and safety-verified actionable briefs—exposing potentially dangerous discrepancies between expressed reassurance and physical circumstances.

## System Architecture

- **Frontend (`src/`)**: React + TypeScript + Tailwind CSS dashboard featuring a unified multimodal intake workspace, 3-level reset architecture (per-item, section-level, confirmed Reset All + Clear Results), Simulation Mode, EN/HI bilingual UI, Low-Bandwidth toggle, Interactive Evidence Explorer, Interactive SVG Evidence Intelligence Graph, Next Best Question follow-up flow, Reassurance–Risk Gap comparison, and exportable/printable Rescue Briefs.
- **Backend (`server.ts`, `src/server/`)**: Stateless Express server executing native TypeScript (`node server.ts` on Node 22+ / `tsx server.ts` in dev) that enforces the Universal Input Integrity Gate, validates media headers and SHA-256 duplicates, calls Gemini server-side (`gemini-4-hydrogen` with automatic `gemini-3.1-flash-lite` fallback on `429`/5xx), and exposes `/api/health`, `/api/analyze`, and lightweight `/api/followup` (reusing verified context without retransmitting media).
- **Shared Core (`src/shared/`)**: Deterministic 6-stage verification pipeline (`verification.ts`), Evidence Intelligence Graph builder (`graph.ts`), strict schema validation (`schema.ts`), conservative source-backed action rules, and localized brief formatting (`brief.ts`, `i18n.ts`).

## Key Capabilities & Innovations

1. **Multimodal Intake & Smart Resets**: Supports text (up to 6,000 chars), multiple voice/audio clips (`MediaRecorder` + upload up to 3x 8 MB / 180s), multiple photos/screenshots (up to 3x 4 MB, drag-and-drop + mobile camera capture), short videos (up to 2x 12 MB / 60s MP4/WebM/MOV), and optional GPS/manual location—with per-item removal, section-level clears, Clear Results (preserving inputs), Reset All confirmation modal, request cancellation (`AbortController`), and stale-results invalidation warnings.
2. **Universal Input Integrity Gate**: Screens text repetition/spam, container magic bytes, size/duration caps, SHA-256 duplicates, and metadata presence locally alongside single-pass Gemini contextual screening across 4 independent status fields (`technicalValidity`, `contextualRelevance`, `provenance`, `processingDecision`). Missing EXIF metadata, AI-drafted text, and assistive speech are never automatically flagged as fake.
3. **Reassurance–Risk Gap (RRG)**: Compares minimizing phrases across text, transcripts, or readable media against verified physical danger while still operating normally when reassurance is absent.
4. **Interactive Evidence Intelligence Graph**: Interactive SVG diagram (zoom, pan, fit-to-view, keyboard node inspection, accessible list/table fallback) linking sources, excerpts, observations, contradictions, uncertainties, and human review decisions in real time.
5. **Next Best Question**: Surfaces the single highest-value unresolved question and updates verified findings via `/api/followup` (Answer / Unknown / Skip) without delaying 112 guidance or re-uploading unchanged media.

## Security, Privacy & Limitations

- **Zero Persistence & Zero Logging**: Raw user messages, audio recordings, videos, transcripts, images, and GPS coordinates are never stored in databases, cookies, `localStorage`, or server logs.
- **Server-Side AI Execution**: Calls `@google/genai` strictly via `process.env.GEMINI_API_KEY`; API keys are never sent to the browser.
- **Operational Limitations**: Software checks structural schema, text/transcript matching, media headers, and timestamp bounds only. RescueEcho never independently verifies real-world truth, diagnoses medical conditions, computes deception probabilities, guarantees safety, or dispatches responders automatically.

## Emergency Notice (India)

In an actual emergency, contact **112** (Emergency Response Support System — Ministry of Home Affairs, Government of India) or local emergency services immediately without waiting for AI analysis.

