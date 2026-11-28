# 3D art pipeline and credits

## Original models

`art/blender/build_dinosaurs.py` creates all three dinosaurs. `scripts/blender-mcp.mjs` sends that script to the community `mcp-for-blender` server using the Model Context Protocol SDK. The server invokes `execute_blender_code` in the locally running Blender addon. These assets were generated in Blender 5.3.0 through that MCP path.

- Editable scene: `art/blender/jurassic-dinosaurs.blend`.
- Runtime models: `dist/assets/models/raptor.glb`, `trike.glb`, `rex.glb`.
- Coordinates in Blender: metres, Z up, +X forward; export converts to glTF Y up.
- Skin pigment is exported as vertex colour. The renderer adds procedural scale colour and bump maps.
- Named hip, shin, arm, tail, head, and jaw pivots drive procedural walking, breathing, bites, and roars. These are articulated meshes rather than a finished skeletal animation library.

The blue-striped raptor is an original interpretation of the requested direction. No Jurassic World or GTA models or textures were extracted or redistributed.

## City textures

The following photographed PBR assets are from [Poly Haven](https://polyhaven.com), distributed under its [CC0 asset license](https://polyhaven.com/license):

| Asset | Maps bundled locally | Source |
| --- | --- | --- |
| Asphalt 02 | 1K JPEG diffuse, OpenGL normal, roughness | https://polyhaven.com/a/asphalt_02 |
| Concrete Wall 003 | 1K JPEG diffuse, OpenGL normal, roughness | https://polyhaven.com/a/concrete_wall_003 |

Downloads were verified against the MD5 checksums in Poly Haven's asset metadata. The game serves these files locally and does not request a texture CDN during play.

Buildings, palms, cars, soldiers, street markings, lamps, DNA vials, and military cages are procedural Three.js geometry. Static geometry is batched by material; buildings retain separate groups for destruction and camera obstruction handling. Existing core simulation objects remain the source of truth for collisions and interactions.

## Blender MCP dependency

The vendored project-local addon comes from [ahujasid/mcp-for-blender](https://github.com/ahujasid/mcp-for-blender), commit `7f31a4623cafac7441ba9b97e67a8787b9069ee2`. Its MIT license is included at `tools/blender/MCP-LICENSE`. The Python MCP server is pinned to version 2.3.3 in the setup instructions.

This is a community integration, separate from the Blender Foundation. `npm run blender` loads the addon for this Blender process; it does not change the user's global Codex configuration or require a Codex restart. The Node MCP client can use `BLENDER_MCP_COMMAND` to override the installed server executable.

## Current art limits

The result is a playable 3D prototype. The character anatomy and city props still use procedural forms. Production realism would need additional sculpting, UV painting, skeletal animation, detailed environmental assets, and broader performance tuning on target hardware.

## Opening cinematic

The opening uses eight original images: seven new illustrations in `dist/assets/story/shots/` plus `dist/assets/story/raptor-zero.png` for the escape. All were created with the built-in image-generation tool, with the original raptor as the identity reference. Full prompts are preserved in `art/storyboard-prompts.md`. They are cinematic illustrations, not screenshots of the real-time game renderer. The runtime animates their framing and crossfades against the audio clock. `scripts/build-story-gif.mjs` exports a silent looping preview with ffmpeg.

The four locally bundled MP3 files use ElevenLabs `eleven_v4` with the preset George voice. No actor’s voice was cloned. `scripts/build-narration.mjs` generates all chapters into temporary files, preserves speaking tempo, normalizes loudness, and records word-aligned scene timing, then replaces the assets after all API requests succeed. Provider, model, voice ID, durations and source scripts are recorded in `dist/assets/story/narration.json`. Runtime playback identifies the narration as AI-generated.

The eight original illustrations are rendered into 48-frame GIF loops and matching MP4s by `scripts/build-story-loops.mjs`. Animated light and particle effects are encoded in the assets. The game uses MP4 for smaller transfers and pause/resume; each scene offers its literal GIF as a download. These are animated still-art cinemagraphs, not fully animated dinosaur footage.

The closing raptor roar was generated with ElevenLabs `eleven_text_to_sound_v3`. Its original prompt and processing are documented in `dist/assets/story/roar.json`; `scripts/build-story-roar.mjs` reproduces the opt-in generation. It plays after the final narration without changing narration speed.
