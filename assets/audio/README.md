# Magic Box Audio Tracks (Optional Custom Files)

By default, the **Magic Box** plays 4 original portfolio-inspired soundscapes generated live with the Web Audio API (zero external dependencies, works offline).

If you want to replace any mood with your own `.mp3` or `.ogg` instrumental track:

1. Place your audio files in this folder (`assets/audio/`), for example:
   - `quiet-pages.mp3` (Coffee & Pages)
   - `chess-midnight.mp3` (64 Squares)
   - `prana-bansuri.mp3` (Prana & Bansuri)
   - `quiet-waters.mp3` (Quiet Waters)

2. Update `assets/audio/tracks.json` with the filenames:
   ```json
   {
     "quiet-pages": "quiet-pages.mp3",
     "chess-midnight": "chess-midnight.mp3",
     "prana-bansuri": "prana-bansuri.mp3",
     "quiet-waters": "quiet-waters.mp3"
   }
   ```

Any mood left as `null` (or whose file fails to load) automatically plays the built-in Web Audio composition.
