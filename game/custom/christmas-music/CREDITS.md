# Christmas music (#305)

Spawn Music and Dispenser Music items 4050-4051. The sound files are not in
git (the repo bans .mp3). They ship on FastDL from the GitHub release
`content-20261222-christmas-music` (`content.zip`, with a copy of this file at
its root), uploaded by `.github/workflows/fastdl-content.yml`.

The tune is Jingle Bells (James Lord Pierpont, 1857), which is in the public
domain. The arrangement and the sound are titan.tf's own: the website's
Christmas music (`apps/web/src/components/seasonal/music/christmas.ts`,
celesta, electric piano, pad, bass and sleigh bells, all synthesized), with no
recording or sample behind it.

| File | Item | Format | Length | Bytes | sha256 |
| --- | --- | --- | --- | --- | --- |
| `sound/Titan2.1/Content/Items/78/xmas_jingle_bells.mp3` | Spawn Music: Jingle Bells (Titan Christmas) | stereo 44.1 kHz, 112 kbps | 77.14 s | 1081050 | 94ecf7aa6307a887bbaadc79598c8c41741763a4a285a8973eb7c5b99d442509 |
| `sound/Titan2.1/Content/Items/22/xmas_jingle_bells.mp3` | Dispenser Music: Jingle Bells (Titan Christmas) | mono 44.1 kHz, 64 kbps | 77.14 s | 617742 | 813b8119f7c20e0ebd91e158e6f1721f8b6bf5e136a99660b839545c9d24490b |

## How it was made

The site's `christmas()` piece, pinned to Jingle Bells, ran against an offline
copy of `kit.ts`: the same instruments, envelopes, filters (WebAudio biquad
formulas), panners, ping-pong echo (0.42 s) and room (a 2.6 s decaying noise
impulse, normalized as a ConvolverNode does). It played the carol's 36 bars
(2 lead-in, 32 tune, 2 ending) at 112 bpm, and the tails that ring past the
last bar were folded onto the start, so the 77.14 s file loops without a seam.
The item functions say `xmas_jingle_bells,77.14`, the loop length.

Levels: the spawn file is about -16 LUFS with a -3.5 dBFS peak, as it plays
straight to the player; the dispenser file is mono, about -14 LUFS with a
-1 dBFS peak (limiter), near the other dispenser themes. Both have no tags.

## How they reach players

- FastDL: the release above. `fastdl-sync` never replaces a file, so a changed
  sound needs a new name.
- Servers: `titan-effects/voice.sp` (`g_FastDlSounds`) adds each file to the
  downloads table, so clients fetch them from FastDL. The plugin auto-update
  carries the change.
- Site: the item page play button loads the same files through
  `/item-sounds/<78|22>/xmas_jingle_bells.mp3`.
- Shop: the API ensure job (`music-items.ts`) adds each item once its file
  answers on FastDL.

## Adding more

Another carol or a seasonal track (#162): render it the same way under a new
name, ship it in a new `content-*` release, add it to `g_FastDlSounds` and add
its items to `music-items.ts`.
