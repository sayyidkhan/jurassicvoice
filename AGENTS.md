# Working on Jurassic Whisperer

Jurassic Whisperer is a single-player Three.js browser game. It runs a campaign and endless survival mode locally in the browser. A loopback Node.js server serves game assets and optionally starts OpenAI Realtime voice sessions. The [README](README.md) covers setup, controls, architecture, and how to win.

## Local workflow

- Use Node.js 22 or newer. Run `npm ci`, then `npm run dev` from the repository root and open `http://localhost:4173`.
- Run `npm test` before handing off changes. These tests use Node's built-in runner and mocked voice transports. Keyboard and touch are available for manual smoke checks without credentials.
- Run `npm run build` after changing `src/renderer3d.js` or its dependencies. It regenerates `dist/renderer3d.js`. Refresh the browser to pick up the new bundle.
- Live Realtime smoke tests and narration generation use a paid API. Run them only when the task calls for live verification or refreshed narration. The shipped GLB, images, and MP3 files support normal play without asset-generation tools.

## Where changes belong

| Area | Files and ownership |
| --- | --- |
| Game rules | `dist/core.js` owns seeded state, movement and collision, combat, food, DNA, rescues, and win/loss behavior. `dist/campaign.js` owns milestones, site availability, and objective text. Keep this layer independent of the DOM and network. |
| Browser orchestration | `dist/game.js` integrates actions, simulation updates, HUD, map, camera, audio, and session state. `dist/controls.js` supplies shared input normalization. `dist/index.html` and `dist/style.css` own responsive layout and accessibility controls. |
| Rendering | Edit `src/renderer3d.js` and rebuild the bundle. Keep gameplay decisions in the simulation. Original Blender source lives in `art/blender/`. |
| Voice | `dist/voice.js` handles browser speech. `dist/realtime.js` owns WebRTC and microphone lifecycle. `dist/commands.js` validates model actions, and `realtime-session.js` defines the tool schema and model instructions. Update the schema, normalization, and game action together when changing a command. |
| Prologue | `dist/story-data.js` defines chapters, captions, and image cuts. `dist/story.js` handles playback, fallback timing, and cleanup. Keep bundled media consistent with these manifests. |
| HTTP and assets | `server.js` has an explicit public asset allowlist. Register new browser modules or asset paths there as needed so local play matches the static `dist/` output. `dist/robots.txt` and `dist/llm.txt` are public, with plain-text routes on the Node server. |

`dist/` contains directly maintained application source and runtime assets. `dist/renderer3d.js` is the generated bundle. Preserve this layout when editing or reviewing changes.

## Behavior to preserve

- Keyboard, touch, Browser speech, and Realtime should share gameplay rules and respect the same prerequisites, range checks, and cooldowns. Manual movement overrides timed voice movement.
- Keep microphone access opt-in. Release browser capture and WebRTC resources on disconnect, mode changes, completed runs, and hidden tabs. Stop pending voice movement when the session closes.
- Keep `OPENAI_API_KEY` in the server environment or an ignored root `.env`. Never serve environment files or place credentials under `dist/`. The local Realtime relay checks the host, request origin, content type, and offer size.
- Keep new gameplay tests deterministic by supplying a seed and advancing time explicitly. Add or update targeted cases under `tests/` for rule changes, voice lifecycle changes, and newly exposed HTTP behavior.
- Update the README when startup, controls, dependencies, or deployment behavior changes. Keep the public `llm.txt` accurate when major features or entry points change.
