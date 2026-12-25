# Ophelia

A real-time 3D version of John Everett Millais's *Ophelia* (1851–52), built with
Three.js and WebGPU, with a WebGL 2 fallback. The camera rests exactly at the
framing of the painting, so the painting can blend into the scene.

```
npm install
npm run dev
npm run build
npx vite build --mode single   # one self-contained HTML file
```

Useful parameters: `?webgl` forces WebGL 2, `?direct` skips the intro, `?panel`
opens the control panel.

- `src/painting.ts` holds the estimated camera and turns painting pixels into world positions.
- `src/scene/` builds the banks, the river, the flowers and Ophelia.
- `C` leaves the painter's viewpoint for a free camera and `Esc` comes back; the panel's *Structure* folder shows the wireframe and hides parts of the set.
- `src/ui/intro.ts` holds the opening, with the timings of *Storm over the Black Sea*.
- `tools/` sculpts the head and the hands from points measured on the painting.

Music: Thomas Tallis, *Spem in alium*, sung by the Oxford Camerata under Jeremy Summerly.
The recording is not in the repository; the experience looks for it at
`public/music/spem-in-alium.mp3` and stays silent without it. The point where it enters is
`ENTRY` in `src/ui/sound.ts`.

Reference image: Google Art Project, public domain. Typeface: Asap, SIL Open Font License.
