# Raptor Zero · Resonance

Original 14-second concept animatic. In-game playback uses three separate clips exported by `export-steps.py`: Pip starts the hunt, then evolves into Echo Raptor, Rexcaldera and Vox Aegis as each milestone is reached.

| Time | Beat |
| --- | --- |
| 0–1.3 | Pip and the cracked egg; the two-note call. |
| 1.3–3.7 | Echo Raptor identified as the current form. |
| 3.7–8.5 | Echo crouches, basalt rises through its feathers, the forefeet strike, Rexcaldera is revealed. |
| 8.5–14 | The mantle splits; a shield catch precedes the Vox Aegis reveal. |

Checked the stage labels, cut into the foreclaw impact, and final reveal at desktop and phone scale. The brief partial title at 11.67s is the intentional name reveal. HyperFrames check passed with one track-density advisory. The original sound bed and impacts are authored in `make-plates.py`; review their balance in playback.

Run `npm run dev` in this directory for the editable preview. The included motion clips are ready to play. To rebake the painted poses from the PNGs, run `python3 make-plates.py` with Pillow and FFmpeg installed.

## Current in-game cutscenes

The timeline above is the original concept reel. The three shipped MP4s use **one eight-view turnaround per form** from `turnarounds/`. The camera circles the source character, retreats as the silhouette changes shape, and tracks the chest as it pushes in. The reveal settles into the same drawing, stance, scale and stage palette used to open the next clip. The dashboard skips and reduced-motion stills use the same milestone mechanics. Preview the actual releases under `dist/assets/evolution/`.

Rebuild offline with Python 3, `numpy`, `opencv-python-headless`, `Pillow` and `ffmpeg`: `python3 art/evolution-film/export-steps.py`. Optionally pass one slug (`echo-raptor`, `rexcaldera`, `vox-aegis`). Reduced-motion posters come from the same finished shots.

The production Vox design is a crested teal guardian with an ammonite mantle; the current painting is `assets/vox.png`. Its model sheet is `turnarounds/vox.png`.

Each eight-second clip uses a stereo four-bar orchestral arrangement from `score/`. The rising D–A–D call unites the cues: flute and harp for Echo, horns and drums for Rexcaldera, and trumpet, supporting horns and choir for Vox. A short rest precedes the reveal chord on beat 12 (6.0s). The lossless masters are baked in; rebuilding the films does not need a synth. To re-orchestrate, edit `score.swift` and run `python3 bake-score.py` on macOS with Swift, CoreAudio and FFmpeg. Only the finished mixes are distributed.
