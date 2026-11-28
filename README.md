# Jurassic Voice

A playable Three.js 3D browser survival game with OpenAI Realtime voice controls and original Blender dinosaur models. Play a blue-striped raptor in a destructible city, raid restaurants, supermarkets and butchers, collect DNA to evolve, and assault military holding sites to rescue and unlock a triceratops and T. rex during the run.

## Run locally

Run commands from this repository root (`jurassicvoice/`).

```sh
npm install
npm run dev
```

Requires Node.js 22 or newer. Open http://localhost:4173. Run `npm test` for gameplay, voice lifecycle, and server integration tests. The local server uses Node built-ins. `npm run dev` first bundles the Three.js renderer with esbuild. Rebuild after editing `src/renderer3d.js`, then refresh the browser; game rules and UI files are served directly from `dist/`.

## OpenAI Realtime configuration

The repository root contains `.env.example` and a git-ignored `.env` with:

```dotenv
OPENAI_API_KEY=
OPENAI_REALTIME_MODEL=gpt-realtime-2.1-mini
```

Add your API key to the local `.env`. Keep it server-side and outside `dist/`.
The model ID matches the [official OpenAI model documentation](https://developers.openai.com/api/docs/models/gpt-realtime-2.1-mini).

`npm run dev` loads `.env` on startup and serves the game through `server.js`. Restart it after changing the key or model. Select **Enable voice** after entering the city and grant microphone permission. Play pauses during connection and resumes when voice is ready. OpenAI Realtime is the default engine; the **?** field guide lets you select Browser speech instead.

The browser sends its WebRTC offer to `/api/realtime/session`; the server authenticates with OpenAI and returns an SDP answer. The browser's audio then travels to OpenAI over WebRTC. Validated `control_dinosaur` function calls drive the game. The API key is never sent to the browser. Disabling voice, losing the connection, ending the run, or hiding the tab stops microphone tracks and voice movement.

The server binds only to `127.0.0.1`, checks the request origin, and serves an explicit list of game assets. This is a local development server. The public [ChatGPT Site](https://jurassic-voice.promptalchemistlabs.chatgpt.site/) uses a Worker for its Realtime endpoints. Set `OPENAI_API_KEY` as a secret in Sites. Visitors can play immediately and sign in with ChatGPT to open a Realtime voice session. D1 limits session starts to one every 15 seconds and eight per account per UTC day, with a shared site limit of 40 starts per UTC day. Browser speech remains available in supported browsers.

## 3D artwork and Blender MCP

Blender 5.3 is installed locally. The game loads the committed GLB assets, so Blender does not need to run while you play.

To edit the models, open `art/blender/jurassic-dinosaurs.blend`. To rebuild them through the community Blender MCP server:

```sh
# One-time setup on another machine (macOS)
brew install --cask blender
uv tool install mcp-for-blender==2.3.3

# Terminal 1: starts Blender with the project-local MCP addon
npm run blender

# Terminal 2: sends the modelling script through an actual MCP client
npm run art:build
```

`npm run art:tools` lists the MCP server's tools. Only start one Blender bridge on port 9876. The bridge listens on loopback, and the MCP client disables telemetry. Asset generation refuses to replace a different saved Blender project or an unsaved scene containing custom objects. See [art sources and credits](docs/ART.md).

The renderer includes physically based materials, photographed road and concrete textures, sun shadows, palms, storefronts, cars, a distant skyline, animated dinosaur limbs and jaws, rescue cages, and destructible building rubble. Buildings obstructing the player become translucent. The camera button switches between street and wide views; scroll to zoom.

This is a stylized 3D prototype with a coastal city direction. GTA 6 production fidelity would require a larger environment art library, sculpted and textured characters, and a more extensive animation pipeline.

## Controls

| Action | Keyboard | Voice |
| --- | --- | --- |
| Move | WASD / arrows | go north, south, east, west |
| Stop voice movement | any movement key | stop |
| Attack / destroy | Space (hold to repeat) | attack, smash, bite |
| Raid / rescue | E near a target | eat, raid, rescue |
| Scare enemies | R | roar |
| Evolve (3 DNA) | Q | evolve |
| Switch unlocked dinosaur | 1 / 2 / 3 | raptor, triceratops, T rex |
| Pause / resume | Escape | pause, resume |

Mobile touch controls are included. Voice movement lasts up to 5 seconds per command. OpenAI voice uses the configured Realtime model; Browser speech uses the browser's SpeechRecognition API and may process speech online. Both require microphone permission and a supported browser (Chrome recommended). Keyboard and touch do not need microphone access. Hosted voice requires HTTPS; localhost also works.

Food replenishes after 25 seconds. Threat rises every 35 seconds and with score: police, US infantry, then elite US military. Military bases have permanent guards: defeat them, break the cage, then interact. Evolution increases health and damage. Personal best score is saved locally when browser storage is available; rescued dinosaurs unlock for the current run.

## Structure

- `dist/core.js`: deterministic game rules and voice command parsing.
- `dist/game.js`: input, HUD, voice integration, and game loop.
- `src/renderer3d.js`: Three.js city, cameras, lighting, model loading, animation, and visual effects; bundled into `dist/renderer3d.js`.
- `art/blender/`: editable dinosaur scene and reproducible modelling script.
- `dist/assets/models/`, `dist/assets/textures/`: local runtime GLB models and PBR texture maps.
- `scripts/blender-mcp.mjs`, `tools/blender/`: MCP client and project-local Blender bridge.
- `dist/voice.js`: browser speech lifecycle, cancellation, error handling, and transcript delivery.
- `dist/realtime.js`, `dist/commands.js`: WebRTC lifecycle, validated model commands, and tool feedback.
- `server.js`, `realtime-session.js`: local server, API key isolation, session relay, and game-specific model instructions.
- `dist/style.css`, `dist/index.html`: responsive full-screen interface.
- `tests/core.test.js`: rule and progression tests using Node's built-in test runner.
- `tests/survival.test.js`: a complete run through movement, DNA collection, evolution, destruction, both military rescues, and species switching; separate checks for all food types and enemy tiers.
- `tests/voice.test.js`: simulated browser speech events verify final transcripts reach gameplay, disabled sessions ignore late results, sessions reconnect, and permission/network errors allow retry.
- `tests/realtime.test.js`, `tests/server.test.js`: WebRTC cleanup, command validation, request validation, and secret isolation with mocked OpenAI responses.
- `scripts/smoke-realtime.mjs`: opt-in live OpenAI test. Run `npm run test:realtime` from this directory; it checks four short commands and incurs API usage. The optional `--audio <go-east.wav> <stop.wav>` mode tests two spoken commands from mono 24kHz PCM16 WAV files.

## Verification

All 28 local automated tests pass, including GLB structure checks and static model/texture serving. The complete-run simulation uses normal movement and combat rules without teleporting, removing guards, injecting DNA, or resetting cooldowns. Browser checks verified loading, food raids, pause/resume, touch controls, and voice engine selection without runtime errors. Desktop and mobile layouts were inspected. Four live text-command checks and two synthetic spoken-command checks passed against `gpt-realtime-2.1-mini` using the configured key.

Real microphone capture and WebRTC audio on the user's device still need a user check in a supported browser. Automated lifecycle tests simulate browser events; the live API smoke test checks the actual model, not the device microphone.

The raptor, triceratops, and T. rex are original procedural Blender models exported through MCP. City geometry and reptile scale detail are procedural; photographed asphalt and concrete maps are CC0 assets from Poly Haven. No movie or GTA game assets are included.
