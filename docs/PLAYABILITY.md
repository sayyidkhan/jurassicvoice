# HUD and control refinement

The interface follows established action-game patterns: clear objectives at the edge, a quiet center for the character, immediate action feedback, and player-adjustable controls.

Reference patterns came from Rockstar’s [GTA V settings guide](https://www.rockstargames.com/newswire/article/51974aa3a724o2/rockstar-game-tips-tailoring-your-settings-and-controls-in), [Horizon Forbidden West’s HUD and accessibility options](https://blog.playstation.com/2022/02/10/accessibility-features-in-horizon-forbidden-west/), and [God of War Ragnarök’s camera and movement assists](https://www.playstation.com/en-us/games/god-of-war-ragnarok/accessibility/). These inform interaction choices; no game assets or interface files were copied.

## Implemented

- Camera-relative WASD, arrows, and analog touch joystick. Diagonal speed is normalized and analog movement is preserved.
- Orbit with right mouse drag, touch drag, or IJKL. Sensitivity, street/wide views, and zoom are adjustable.
- Hold/toggle sprint with stamina, directional dodge, and visible cooldowns.
- Held melee attacks with a short input buffer. Nearby visible enemies receive facing assistance; buildings block melee line of sight.
- Hit markers, hostile health, brief camera response, damage vignette, and optional synthesized sound effects. Reduced motion removes camera shake, FOV pulses, and animated interface effects.
- Compact compass, local radar, health/stamina/hunger, pursuit tier, abilities, pack roster, contextual interaction prompt, and a tactical map with clickable waypoints.
- Voice movement defaults to a bounded three-second action; the field guide offers two or five seconds. Manual input immediately cancels the voice movement. X and spoken “stop” stop movement.
- Pause clears held input; hidden tabs also close voice input. Pausing, viewing the map, or reading the guide freezes the simulation.
- Sensitivity, sprint mode, sound, reduced motion, HUD detail, and voice movement duration persist locally.

## Verification

64 automated tests cover survival progression, voice lifecycle, input math, stamina, dodging, melee line of sight, model structure, static assets, secret isolation, and story audio cleanup/fallback. Desktop browser checks verified raids, camera orbit, sprint, dodge, saved preferences, pause/guide navigation, map waypoints, and the prologue. A 390 × 844 viewport was checked for layout, joystick movement, touch raid, and dodge.

Physical microphone capture still needs an end-to-end check on the user’s device. Earlier live Realtime tests passed four text commands and two synthetic spoken commands; these do not validate the device microphone. Gamepad support and a full remapping interface are not implemented.

The animated prologue was checked for native video playback, natural-speed narration and independently muted background music, frozen audio/video while paused, advancing chapters while paused, and responsive controls at 390 × 844. The HTTP tests cover GIF/MP4 content types and valid/invalid byte-range responses.

The final-scene roar was verified in the browser after the last narration line. Its audio and music pause together, the final scene remains visible with a roar caption, and the complete rendered preview lasts 19.66 seconds. Unit tests cover cue ordering, one-time playback, mute, pause/resume, missing audio, replay and stale callbacks after skip.
