# Backstory music

**“Darkness is Coming” — Kevin MacLeod (incompetech.com)**

Licensed under **Creative Commons Attribution 4.0 International (CC BY 4.0)**.

- Track and attribution: https://incompetech.com/music/royalty-free/index.html?Search=Search&isrc=USUAN1100584
- Original MP3: https://incompetech.com/music/royalty-free/mp3-royaltyfree/Darkness%20is%20Coming.mp3
- Licence: https://creativecommons.org/licenses/by/4.0/
- ISRC: USUAN1100584
- Licence verified on the artist's track listing on 2026-11-28.

## Adaptation and playback

The game bundles the first 19.66 seconds as `dist/assets/story/darkness-is-coming.mp3`, normalized to -20 LUFS. Runtime playback uses 24% volume, an 0.8-second fade in and a 1.2-second fade out, beneath the narration. During the closing roar, the score ducks to 35% of that level. The narrated preview applies the same mix and fades. No music tempo change was made. The MP3 and preview MP4 carry attribution metadata.

The story footer visibly credits the title and artist, links the source and CC BY 4.0 licence, and notes the excerpt/fades. This use does not imply the artist's endorsement. Retain those credits and this file when redistributing the game or its soundtrack excerpt. When sharing the standalone preview, include the credit below with it.

> Music: “Darkness is Coming” by Kevin MacLeod (incompetech.com), licensed under CC BY 4.0: https://creativecommons.org/licenses/by/4.0/ . Adapted: excerpt, level adjustment and fades. Source: https://incompetech.com/music/royalty-free/index.html?isrc=USUAN1100584

To rebuild after a narration change, obtain the original MP3 from the artist's link, then run `node scripts/build-story-music.mjs /path/to/source.mp3`, followed by `npm run story:preview`. Runtime playback needs no network requests to the artist or voice provider.

The ending raptor roar is a separately generated ElevenLabs sound effect, not part of Kevin MacLeod’s composition; the CC BY 4.0 music credit applies to the score.
