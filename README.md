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

`npm run dev` and `npm run preview` also serve the project over HTTPS to the local network, at
the *Wi-Fi* address that they print (port 5443). WebGPU only works on secure pages, so other
computers need that address and not a plain `http` one. The certificate is made on the spot:
the browser warns about it the first time, and the visit can go on from *Advanced*. On Windows
the firewall must let Node.js through on private networks.

Useful parameters: `?webgl` forces WebGL 2, `?direct` skips the intro, `?panel`
opens the control panel, `?lang=es` and `?lang=en`
choose the language of the lines of *Hamlet*. Without them they are in Spanish for visitors with the browser in
Spanish or on the time of Spain or Spanish America, and in English for the rest (`src/ui/language.ts`).

- `src/painting.ts` holds the estimated camera and turns painting pixels into world positions.
- `src/scene/` builds the banks, the river, the flowers and Ophelia.
- `C` leaves the painter's viewpoint for a free camera and `Esc` comes back; the panel's *Structure* folder shows the wireframe and hides parts of the set.
- `src/ui/intro.ts` holds the opening, with the timings of *Storm over the Black Sea*.
- `src/ui/hand.ts` is the alphabet of the quill, and `src/ui/pen.ts` writes with it in a worker while the scene loads.
- `tools/` sculpts the head and the hands from points measured on the painting.

The picture adapts to the machine: while the painting still covers the scene, `src/quality.ts` times a few
frames and chooses how many pixels to draw, and it keeps watching afterwards. The panel's *Performance* folder
fixes a quality by hand. Leaves, stalks and hairs that no view can show are listed in `src/data/seen.json` and
left out. After changing the vegetation, the hair or the range of the camera, take that census again with
`npm run dev` running: `node tools/seen.mjs` (it needs Playwright).

Music: Thomas Tallis, *Spem in alium*, sung by the Oxford Camerata under Jeremy Summerly.
The recording is not in the repository; the experience looks for it at
`public/music/spem-in-alium.mp3` and stays silent without it. The point where it enters is
`ENTRY` in `src/ui/sound.ts`.

Every build carries `contexto.md` (from `public/`): the story of the painting, and how the experience takes
us into it, in Spanish.

Reference image: Google Art Project, public domain. Typefaces: Libre Caslon for the title and Asap for the rest,
SIL Open Font License.
