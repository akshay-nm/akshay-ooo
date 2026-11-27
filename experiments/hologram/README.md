# Hologram avatar (experiment)

A particle hologram of a face: MediaPipe's 478-point face mesh fitted to a photo, the skull and ears built from that face's proportions, a short wig, and a stock human body (three.js's Xbot) scaled to the head and dressed in an overshirt and tee.

Not used on the site. It's kept here as a reference for the particle and hologram look.

Run it: put `front.jpg` (a front-facing photo) and `front-mask.png` (its person mask) next to `hologram.html`, then serve this folder, e.g. `python3 -m http.server 8765`. The photos are gitignored on purpose because this repo is public.

- `hologram.html`: the avatar
- `anime.html`: an earlier stroke-drawn version
- `landmarks.html`: fits the 478-point mesh to `front.jpg` in the browser
- `head-tools/`: an abandoned attempt to carve a head from several photos
