# Jurassic Whisperer

**A voice-controlled 3D dinosaur survival game for the browser.**

Play as Raptor Zero, a resurrected dinosaur who escapes into the coastal city of Isla Metro. Raid food stores, collect DNA to evolve, rescue a triceratops and a T. rex, then take down the program that brought you back. Play with OpenAI Realtime voice commands, keyboard and mouse, or touch.

[![Raptor Zero in Isla Metro after the first food raid, with the DNA objective, radar, and ability HUD visible](docs/screenshots/isla-metro-raid.jpg)](docs/screenshots/isla-metro-raid.jpg)

[See the gameplay gallery](#gameplay-screenshots)

## Video demo

[![Watch the Jurassic Whisperer demo on YouTube](https://i.ytimg.com/vi/1wOR8OlkKj4/hqdefault.jpg)](https://www.youtube.com/watch?v=1wOR8OlkKj4)

[Watch on YouTube](https://www.youtube.com/watch?v=1wOR8OlkKj4)

## Hackathon submission

> Jurassic Whisperer explores how natural speech can serve as a control surface for an action game. Say “go right,” “dodge,” “raid,” or “switch to T. rex.” OpenAI Realtime turns speech into structured game commands, and the browser checks each command against the same rules used by keyboard and touch. In a six-stage survival campaign, players guide an escaped raptor through a destructible 3D city, rescue two playable dinosaurs, and survive a final counterattack to unlock Endless Rampage.

| Submission field | Entry |
| --- | --- |
| Team name | **Jurassic Whisperer** (proposed) |
| Team member | Sayyid Iskandar Khan |
| Public repository | [sayyidkhan/jurassicvoice](https://github.com/sayyidkhan/jurassicvoice) |
| Suggested track fit | Realtime voice or AI gaming, subject to the event’s official track names |

## Run locally

Use **Node.js 22 or newer**, npm, and a WebGL-capable browser. Chrome is a good starting point, especially when trying microphone controls.

```sh
git clone https://github.com/sayyidkhan/jurassicvoice.git
cd jurassicvoice
npm ci
npm run dev
```

Open [localhost:4173](http://localhost:4173), wait for the dinosaur models to load, then select **Begin the Breakout**. The first run plays a skippable prologue before entering the city. On later runs, select **Enter the City**. Keyboard and touch play work immediately. The entire campaign, including the prologue, works without an API key or microphone.

`npm run dev` bundles the Three.js renderer with esbuild, then starts the Node.js server. Reload the browser after changing frontend files. Use `npm run build` again before refreshing when you edit `src/renderer3d.js`. To use a different port, start with `PORT=4174 npm run dev` and open the matching localhost URL.

### Enable OpenAI Realtime voice

1. Copy the environment template with `cp .env.example .env`.
2. Add your OpenAI API key to the ignored root `.env` file. The template defaults `OPENAI_REALTIME_MODEL` to `gpt-realtime-2.1-mini`. Your OpenAI project needs access to the configured model.
3. Restart `npm run dev`. On the title menu, select **Enable Menu Voice** (or press **V**) and grant microphone permission. You can also enable voice inside the city.
4. Once the menu says **Listening**, say “show objectives,” “go back,” or “start game.” Inside the city, try “go right,” then “stop.” Try “roar,” or say “raid” beside an available food store.

You can also choose **Browser speech** in the **Field Guide** (`?`). This engine uses the browser’s speech recognition service, may process speech online, and does not require an OpenAI key. Both voice modes require microphone permission and browser support. OpenAI Realtime uses WebRTC. Localhost works for development, and a hosted version needs HTTPS for microphone access.

### If the app won’t start

| Symptom | What to check |
| --- | --- |
| The terminal says the port is in use | Choose a free port with `PORT=4174 npm run dev`. |
| The loading screen reports a 3D error | Enable browser hardware acceleration, try Chrome, and make sure you are viewing the game over HTTP through the local server. |
| The raptor fails to load | Refresh and check that `dist/assets/models/raptor.glb` is present. Keep `dist/assets/` alongside the browser app. |
| OpenAI voice says it is unconfigured | Confirm `OPENAI_API_KEY` is set in the root `.env`, restart the server, and open the game through `npm run dev`. |
| The microphone fails to connect | Check mic permissions and available input devices. If the API rejects the session, check project access, billing, and usage limits. You can resume using keyboard or touch. |

## How to play

Follow the gold objective waypoint. Press **M** to open the tactical map and place or clear a custom waypoint. Green markers indicate available food, purple markers indicate DNA, and the map labels the rescue sites and military objectives.

| Stage | Objective |
| --- | --- |
| 1. Survive | Approach a restaurant, supermarket, or butcher and press **E** or say “raid.” Food restores hunger and health. Stores replenish after 25 seconds. |
| 2. Evolve | Start as **Pip**. Raid your first food store to grow into **Echo Raptor**, collect three DNA vials to become **Rexcaldera**, then free both captives to unlock **Vox Aegis**. Each milestone has its own skippable artwork animation; gameplay resumes afterward. Spare DNA still buys stat upgrades with **Q** or “evolve.” |
| 3. Liberate | Defeat each holding site’s guards, break its cage, then interact to free the captive. Switch between the raptor, triceratops, and T. rex as they unlock. |
| 4. Retaliate | After both rescues, clear the guards and destroy the power unit at each of the three military relays. |
| 5. Lazarus | Reach headquarters, defeat its guards, and destroy the exposed Lazarus core. |
| 6. Reclaim | Stay alive through three military waves in a 90-second counterattack. The victory screen lets you continue into **Endless Rampage** with your pack, upgrades, and score. |

Threat rises with time and score, bringing police, infantry, and elite military units into the city. Sprint drains stamina, dodge costs 24 stamina, and melee assistance respects building cover. The browser saves your personal best, settings, whether you have seen the prologue, and the Endless Rampage unlock. Species and evolutions are earned during each new run.

### Roar and berserk

Say **“roar”**, press **R**, or use the roar button. Every successful roar frightens nearby enemies and grants **1.5× bite damage for 8 seconds**. Roaring has a 1-second cooldown. Three successful roars fill the rage meter and trigger a **2-second face close-up**, glowing fierce eyes, and a bulkier body. Combat, hunger, and campaign timers freeze during the transformation.

Berserk grants **10× normal bite damage for 10 gameplay seconds**, including species and evolution bonuses. Further roars cannot extend it. Afterward, a **30-second recovery** prevents building rage; roars still grant their normal bite boost. The HUD shows charges, the active multiplier, and remaining time. Pausing freezes these timers. Reduced motion keeps the transformation effects and title without the camera zoom.

### Controls

| Action | Keyboard and mouse | Voice examples |
| --- | --- | --- |
| Move | WASD or arrows | “Go forward,” “go right,” “go north” |
| Stop | X | “Stop” |
| Sprint / walk | Shift, with a hold or toggle setting | “Run forward,” “walk right,” “slow down” |
| Dodge | F, optionally with a movement direction | “Dodge,” “evade” |
| Attack | Left mouse or Space, hold to repeat | “Bite” once; “keep biting” to repeat while steering; “stop biting” to release |
| Interact | E near food or an opened cage | “Eat,” “raid,” “rescue” |
| Roar / evolve | R / Q | “Roar,” “evolve” |
| Switch species | 1 / 2 / 3 after rescue | “Raptor,” “triceratops,” “T. rex” |
| Look / zoom | Right-drag or IJKL / scroll. C switches street and wide views. | — |
| Tactical map / field guide | M / ? | — |
| Toggle microphone | V | — |
| Pause / resume | Escape | “Pause,” “resume” |

Phone and tablet players use an analog movement joystick, drag to look, and dedicated touch actions. Voice steers a virtual joystick relative to the camera. For hands-free play, choose **Field Guide → Movement per command → Until stopped**. Say “forward”, then “forward right” to ease into a diagonal. Say “creep” for a light stick (40% walking speed), “walk” for full speed, or “sprint” to run. The pace carries through turns. Say “stop” or press **X** to halt; the movement keys and touch joystick can take over immediately. Timed movement is also available: three seconds by default, or two or five seconds in the Field Guide.

The title screen moves from late afternoon through dusk into night and back over 80 seconds. Streetlamps and shop windows brighten as daylight fades. Starting a run keeps the lighting you see on the menu. Reduced motion uses a fixed dusk scene.

### Quick voice tutorial

A spoken guide introduces the practice cards. You can skip or replay it. Enable the microphone and wait for **Listening** before saying the highlighted phrase. The tutorial also lets you switch to **Browser speech** or click the gold card to practise without a mic. Starting a new hunt counts down from 3 before the city starts moving.

During play, Browser speech shows its partial transcript and can start steering on short phrases like “left”, “go forward”, or “stop” before the transcript is final. These previews last at most 0.6 seconds; the confirmed command sets the movement duration you chose. Attacks, rescues, and menu actions always wait for confirmation. With Realtime, the voice dock shows **Hearing you** during speech and **Processing** while waiting for a command.

Before each new run, an interactive modal suggests “Go forward,” “Stop,” and “Attack.” Each recognized phrase turns its card green, adds a checkmark, and advances the next suggestion. More commands are available in an expandable section. The simulation stays paused while you read or try commands. Enable the microphone there if needed, say “go forward” then “stop” to check recognition safely, and select **Start the hunt** or say “start game” when ready. **Play with keyboard / touch** continues without a microphone. Reopen it through **Pause → Voice Quick Start**. During play, command chips beside the microphone suggest movement, stopping, and a nearby action such as eating or rescuing. Spoken commands briefly highlight their matching chip; unavailable actions receive an amber indicator. Keyboard actions do not count as recognized speech.

### Cat commentary

The cat coach has nine animated reactions for practice, raids, and major campaign moments. Preview all nine under **Field Guide → Cat GIF gallery**. Its voice lines ship as MP3s and play while the microphone is off. Use **Pause → Reduced motion** for stills, or turn off the in-game cards and clips in **Pause → Cat commentary**. See the [cat GIF credits](dist/assets/cat/credits.txt) for the original clips and their licenses.

### Voice from the menu

When a supported voice command selects a visible button, its rainbow border confirms the selection. Menu buttons glow briefly before the screen changes.

Enable the microphone once with **Enable Menu Voice** or **V**. Say “start game,” “watch the story,” “show objectives,” “help,” “go back,” or “stop listening.” The menu shows connection status and command feedback. Choose Browser speech in the Field Guide if preferred. Voice stays connected when entering the city; during narrated story playback it disconnects to prevent feedback and reconnects afterward if it was enabled. Hiding the tab cancels reconnection. Menu start commands cannot restart an active run.

The product is named **Jurassic Whisperer**. The repository and checkout folder remain `jurassicvoice`. Existing local settings, scores, story progress, and campaign unlocks are copied into the renamed save keys.

### The Raptor Zero prologue

The Lazarus program rebuilt a fossil into a living raptor. Its memory resets failed. Zero remembered every experiment and escaped when a restraint was left unlocked. The in-game cinematic introduces his escape, and the playable campaign begins on the streets of Isla Metro.

The prologue tells the backstory in **19.66 seconds at natural speaking speed**, across eight animated scenes and four chapters. ElevenLabs George narrates a concise script, accompanied by a quiet Creative Commons music bed. A raptor roar follows the final line while the last scene holds; the music dips for the roar. Pause, narration mute, music mute, next chapter, skip and return to title remain available. Each scene has a downloadable animated GIF. **The Origin / Raptor Zero** replays it from the menu. Captions have a timed fallback when audio is unavailable; reduced motion displays the original artwork. All playback assets are bundled locally. [Story and script](docs/STORY.md) · [Music credit and licence](docs/MUSIC.md)

## Gameplay screenshots

Select any screenshot to view it at full size.

| Tactical map | Berserk transformation |
| --- | --- |
| [![Isla Metro tactical map showing the current objective, DNA, food, and rescue markers](docs/screenshots/isla-metro-tactical-map.jpg)](docs/screenshots/isla-metro-tactical-map.jpg) | [![In-game close-up of Raptor Zero with glowing eyes and the Berserk damage bonus](docs/screenshots/berserk-cinematic-qa.png)](docs/screenshots/berserk-cinematic-qa.png) |
| Plan a route to food, DNA, and military sites, or set a custom waypoint. | Three successful roars trigger a close-up and a temporary bite damage boost. |

| Voice practice | Raptor Zero prologue |
| --- | --- |
| [![Voice Quick Start with practice cards for Go forward, Stop, and Attack](docs/screenshots/jurassic-whisperer-voice-tutorial.png)](docs/screenshots/jurassic-whisperer-voice-tutorial.png) | [![The Memory chapter shows Raptor Zero in the Lazarus lab with subtitles and playback controls](docs/screenshots/story-natural-speed-music.png)](docs/screenshots/story-natural-speed-music.png) |
| Try movement and attack commands before starting the run. | The narrated opening explains how Raptor Zero got to Isla Metro. |

| Mobile touch controls | Mobile campaign tracker |
| --- | --- |
| [![Isla Metro gameplay on a phone with a movement joystick and touch action buttons](docs/screenshots/isla-metro-touch-controls.jpg)](docs/screenshots/isla-metro-touch-controls.jpg) | [![Phone layout of the campaign checklist with the first food raid complete and five stages remaining](docs/screenshots/campaign-mobile.png)](docs/screenshots/campaign-mobile.png) |
| Use the joystick to move and tap to sprint, dodge, bite, or raid. | See all six stages and track the next objective from the checklist. |

## Architecture

The browser owns the simulation, visuals, input, and run state. The Node.js server serves the app and handles optional OpenAI session setup. A database, account system, and Blender are unnecessary for play.

```mermaid
flowchart LR
    K["Keyboard / mouse / touch"] --> G["Game loop and input · game.js"]
    B["Browser speech recognition"] --> G
    G --> C["Rules and campaign · core.js / campaign.js"]
    C --> R["Three.js renderer · renderer3d.js"]
    C --> H["HUD, tactical map, and audio"]
    G --> L["Browser local storage"]
    M["Microphone and WebRTC · realtime.js"] <-->|"Audio and tool events"| O["OpenAI Realtime"]
    M <-->|"SDP offer and answer"| S["Node session relay · server.js"]
    S <-->|"Authenticated session setup"| O
    M --> V["Command validation · commands.js"]
    V --> G
```

### Game runtime

- **Simulation and progression** live in `dist/core.js` and `dist/campaign.js`. The rules use a seeded city, explicit time steps, and shared actions for movement, collision, combat, food, evolution, rescues, and victory. The campaign module derives the active objective and checklist from run state.
- **Browser orchestration** lives in `dist/game.js`. It reads input, updates the simulation on animation frames, then feeds state to the HUD, tactical map, effects, and renderer. `dist/controls.js` handles camera-relative movement, joystick math, and input state. `dist/audio.js` synthesizes gameplay feedback.
- **Rendering** lives in `src/renderer3d.js`. Three.js draws the procedural city, cameras, lights, destructible buildings, and articulated dinosaur models. esbuild generates `dist/renderer3d.js`. The remaining browser modules in `dist/` are maintained directly and served as JavaScript modules.
- **Story playback** lives in `dist/story.js` and `dist/story-data.js`. The audio clock or fallback timer drives captions, image cuts, and the transition into the game.

### How voice reaches the game

1. The client checks `GET /api/voice-config`, which returns configuration availability and the model name. It then requests microphone permission and creates a WebRTC SDP offer.
2. The client sends the offer to the same-origin `POST /api/realtime/session`. `server.js` validates the request and forwards it to OpenAI with the server-side API key and the tool configuration from `realtime-session.js`. The server returns OpenAI’s SDP answer.
3. Once connected, microphone audio goes directly to OpenAI over WebRTC. The model returns `control_dinosaur` tool calls over the data channel.
4. `dist/realtime.js` deduplicates tool calls and `dist/commands.js` validates actions, directions, and species. `dist/game.js` routes accepted commands through normal game rules and returns the result to the model. The model can request a rescue, for example, while the game still requires the player to be in range and the cage to be cleared.

Browser speech takes a separate path through `dist/voice.js` and local transcript parsing before reaching the same game actions. Voice starts only when the player enables it. Disconnection, disabling voice, tab hiding, and run completion clear active voice input. Realtime cleanup stops microphone tracks and closes the data channel and peer connection.

### Repository map

| Path | Contents |
| --- | --- |
| [dist/](dist/) | Browser entry point, UI, simulation, voice adapters, generated renderer, and runtime assets |
| [src/renderer3d.js](src/renderer3d.js) | Editable Three.js renderer |
| [server.js](server.js) and [realtime-session.js](realtime-session.js) | Node HTTP server, Realtime session relay, model instructions, and tool schema |
| [art/blender/](art/blender/) and [scripts/](scripts/) | Editable Blender scene, asset-generation scripts, and Realtime smoke test |
| [tests/](tests/) | Node tests for rules, campaign, controls, assets, prologue, voice, and HTTP |
| [docs/](docs/) and [AGENTS.md](AGENTS.md) | Story, art credits, input design, and contributor guidance |

## Build, deploy, and verify

| Command | What it does |
| --- | --- |
| `npm run dev` | Builds the renderer and starts the local server on `127.0.0.1:4173` by default. |
| `npm run build` | Regenerates `dist/renderer3d.js`. |
| `npm test` | Runs the offline Node test suite. WebRTC and upstream API behavior are exercised using test doubles. |
| `npm run test:realtime` | Runs an opt-in live model smoke test for four text commands with the configured key. The optional `-- --audio go-east.wav stop.wav` arguments exercise spoken commands with mono 24 kHz PCM16 WAV input. Live tests incur API usage. |

The public [Jurassic Whisperer Site](https://jurassic-voice.promptalchemistlabs.chatgpt.site/) is built with `npm run build:site`. A Cloudflare Worker serves signed-in OpenAI Realtime sessions using a server-side key. D1 limits session starts to one every 15 seconds and eight per account per UTC day, with a shared limit of 40 per day. Visitors can use keyboard, touch, or Browser speech without signing in. The local Node server remains on loopback.

[robots.txt](dist/robots.txt) and [llm.txt](dist/llm.txt) are served at `/robots.txt` and `/llm.txt` by both the static output and local server. The crawler rules exclude `/api/`, and the LLM overview points to the repository and implementation.

The automated suite covers seeded progression, both rescues, campaign objectives and victory, control math, voice and microphone lifecycle with mocked browser events, secret isolation, and static asset responses. For a browser smoke check, start a run, raid the nearby store, test the map and pause menu, and retry with a touch viewport. To verify physical microphone capture, enable voice on the target device and try “go right” followed by “stop.”

## Art and credits

- The raptor, triceratops, and T. rex are original Blender models exported as bundled GLB assets. The city is built from procedural Three.js geometry. Asphalt and concrete PBR textures come from Poly Haven under CC0. [Asset sources and credits](docs/ART.md)
- The prologue uses original generated artwork rendered into GIF loops, with smaller MP4 equivalents for controllable game playback. Bundled narration uses ElevenLabs `eleven_v4` and the preset George voice. To regenerate narration after changing the script, use `npm run story:build -- --replace` with ffmpeg and `ELEVENLABS_API_KEY` in the ignored root `.env`. This replaces the generated audio and incurs API usage. `npm run story:loops` rebuilds the GIF/MP4 loops offline; `npm run story:preview` builds the narrated MP4 and GIF previews under `docs/previews`. [Storyboard prompts](art/storyboard-prompts.md) · [Narration metadata](dist/assets/story/narration.json)
- The HUD, input design, and accessibility settings are documented separately. [Playability notes](docs/PLAYABILITY.md)

### Rebuild the dinosaur models

Open [the Blender scene](art/blender/jurassic-dinosaurs.blend) to edit the models. To regenerate the procedural assets through the project’s Blender MCP bridge on macOS, install Blender and the pinned MCP tool, then use two terminals from the repository root.

```sh
brew install --cask blender
uv tool install mcp-for-blender==2.3.3
```

1. Run `npm run blender` in the first terminal to start Blender with the project’s loopback bridge on port 9876.
2. Run `npm run art:build` in the second terminal to execute the modeling script and export GLB files under `dist/assets/models/`. Use `npm run art:tools` to list the MCP tools.
