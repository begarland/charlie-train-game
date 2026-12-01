# Charlie's Word Train

A touch-screen word game. A train's cars spell a word; tap the car that needs
a new letter and trace the letter to swap it (CAT → HAT → BAT …).

Everything is in `index.html` — no build step. Open it in a browser, or serve
the folder (`python3 -m http.server`) and visit it from an iPad.

- Word chains: the `TRAINS` list near the top of the script.
- Letter shapes: the `LETTERS` table (strokes in a 100 × 120 box, in writing order).
