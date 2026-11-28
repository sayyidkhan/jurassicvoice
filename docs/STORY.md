# Raptor Zero

**They erased his life. Never his memory.**

The Lazarus program recovered a raptor fossil and reconstructed it beneath Isla Metro. The researchers called their subject R–00: Raptor Zero. To them, resurrection was the beginning of a repeatable military asset. To him, it was the beginning of captivity.

They injured him, altered his DNA, rebuilt damaged tissue, and repeated the experiments. A neural reset was supposed to make every trial his first. It never worked. He retained every experience: the pain, the researchers’ voices, the rhythm of the doors, the order in which the restraints opened. Each experiment taught him more about his captors.

Eventually, routine became carelessness. A researcher left one restraint unsecured. Zero waited until the team was inside. The researchers did not survive the breakout. He emerged into Isla Metro carrying the memory of everything they had done.

Freedom was not enough. The city’s military sites held other resurrected dinosaurs. He knew what waited for them. He would take food from the streets, turn stolen DNA into strength, break the cages, and build a pack. Police would become soldiers. Soldiers would become an army. Humanity would resist losing its world.

Zero had no intention of returning to a cage. His escape was the first act of a new extinction—or a new beginning, depending on which side of the fence you stood.

## Opening narration

The runtime source is `dist/story-data.js`. These are the four recorded chapters:

1. **Resurrection — They brought him back.** “Once a fossil. Lazarus brought him back.”
2. **Memory — He remembered everything.** “They tortured him. He remembered every experiment.”
3. **Containment — One mistake was enough.** “One loose restraint. The researchers died. Zero escaped.”
4. **Reclamation — Their world. Again.** “Now he’ll free the other dinosaurs. And take their world back.”

## Connection to the playable prototype

| Game mechanic | Story purpose |
| --- | --- |
| Voice controls | A creature that learned human commands now uses that knowledge to survive. |
| Restaurant, supermarket, butcher raids | Freedom means finding food outside the lab. |
| DNA collection and evolution | Zero turns the resurrection program’s research into his own strength. |
| Military rescues and species switching | Free the other captives and expand the playable pack. |
| Escalating police and military tiers | Humans respond to a containment failure becoming an uprising. |
| Survival score | How long can the revolt last before the city overwhelms it? |

The lab escape is presented in the opening cinematic. The playable run begins outside in the city. The campaign culminates in disabling three military relays, destroying the Lazarus core, and surviving the counterattack. Winning unlocks Endless Rampage. World conquest remains the story’s ambition beyond Isla Metro.

## Presentation

Eight scenes across four chapters, with captions and cuts synchronized to the narration clock. The concise script takes 19.66 seconds including chapter gaps, with narration and animation playing at their original speed. No tempo processing or playback-speed control is used. Scene cuts come from ElevenLabs character timestamps. The longer story above remains the narrative reference.

Narration is pre-generated with ElevenLabs `eleven_v4`, using the preset **George** storyteller voice. This is a creative choice for a prerecorded thriller performance; Inworld remains available in local configuration for future voice work. No actor’s voice was cloned. The runtime makes no narration API requests and never receives either provider key. Source durations, playback rate, voice ID and scripts are recorded in `dist/assets/story/narration.json`.

Each scene has a genuine 48-frame, 4-second looping GIF under `dist/assets/story/loops`. Motion includes rising tank bubbles, drifting dust, lab scans, memory lighting, rain, alarm glow and embers, with subtle camera movement. These are animated illustrations, not newly generated character-animation footage. The game plays matching 960 × 540 MP4 loops because they are smaller and support reliable pause/resume. **Scene GIF** downloads the literal GIF for the current shot. Reduced motion displays the original stills.

Pause freezes narration and video. Switching chapters while paused remains paused. Skip, return to title, and completion release all active media. Unavailable video falls back to its poster; unavailable narration uses timed captions at the selected speed.

- `npm run story:build -- --replace`: regenerate paid ElevenLabs narration using the ignored local key.
- `npm run story:loops`: rebuild all GIFs and MP4s offline with ffmpeg.
- `npm run story:preview`: produce `docs/previews/raptor-zero-storyboard.gif` and `docs/previews/raptor-zero-intro.mp4`, at natural speed, including the licensed music bed.

Original image prompts: `art/storyboard-prompts.md`. No new source artwork was generated in this animation pass.

Music: “Darkness is Coming” by Kevin MacLeod, CC BY 4.0. The score is mixed quietly below the voice, fades in/out, follows pauses and chapter skips, and has its own mute control. See [MUSIC.md](MUSIC.md) for full attribution, source and edits.

The final scene holds for a 2.1-second raptor roar after the last spoken line. This original ElevenLabs sound effect shares the narration playback lifecycle, so pause, mute, skip and cleanup work for the roar too. It cannot overlap the narration. The score drops to 35% of its usual bed level during the roar. The full intro lasts 19.66 seconds. `npm run story:roar -- --replace` regenerates the sound effect (paid API); its prompt/provenance is in `dist/assets/story/roar.json`.
