# Sound Syntax

An interactive dashboard that explores how sound can shape architecture. It was made for the **Sound Sponge** studio project at IAAC (Introductory Studio, MAA01 2026-27): a cluster of modular "pods" that absorb, filter, mask or embrace the noise of a city block in Barcelona.

Everything runs in the browser. There is no build step and no backend: plain HTML and JavaScript, [Three.js](https://threejs.org/) (r128) for 3D and the Web Audio API for sound.

**Live version:** https://claude.ai/artifact/XdTiaLHJhqMLw1STJMgDZ4

## What is in it

| Section | Page | What it does |
|---|---|---|
| Prototype | Live grid | The nine receivers of the 3 × 3 test grid, live from the Arduino (or a clearly marked simulation), with history and CSV export |
| Prototype | Simulation | Build with pods, fill a vertical wall of 9, twist layers like a Rubik's cube (drag, undo, solve) |
| Proposal | How it works, The pod, Aggregation | The pod design and how pods combine |
| Proposal | The plot | Survey readings, sound sources, ecosystem pods placed on the site |
| Proposal | Inside the pods | A dotted view from inside each pod with the sounds spatialised, so you can hear each source |

Interface sounds (twist, fill, page changes) are synthesised in the browser and can be switched off with the **Sound** button in the header.

## Run locally

You need Python (or any static file server) and an internet connection, because Three.js is loaded from a CDN. Opening the HTML by double-click does not work. Serve the folder instead:

```bash
python -m http.server 8765
```

Then open http://127.0.0.1:8765/sound-sponge-lab-v03.html

## Project layout

```
sound-sponge-lab-v03.html   main page: layout, styling, navigation (SECTIONS and ORDER)
cover.js                    cover page
prototype-page.js           prototype simulation, twist engine
prototype-geometry.js       pod geometry
site-geometry.js            the plot: buildings, streets, rail
plot-page.js                "The plot" page and shared SOUNDSCAPE data
inside-page.js              "Inside the pods" page: dots, audio graph, level model
arduino-link.js             Web Serial link to pod_pair_test.ino ("How the test works")
test-db.js                  local IndexedDB of finished tests
grid-serial.js              Web Serial link to grid_monitor.ino (JSON lines) + simulator
grid-data.js                live grid state: smoothing, baseline, clipping, history, CSV
grid-page.js                "Live grid" page: the 3 x 3 receivers in their real positions
sfx.js                      interface sounds and the Sound button
recorder.js                 screen recorder
audio-train.mp3             field recording, train
audio-birds.mp3             field recording, birds
```

### How pages work

Each page registers itself on a global `PAGES` object with `{view, drag, show, hide, tick, api}`. To add a page, create a `your-page.js`, add a `<script>` tag to the HTML, and add it to `SECTIONS` and `ORDER`.

## About the sound

The train and birds are real recordings. The other sources in "Inside the pods" (metal warehouses, logistics, street, people, leaves) and the pods' own interior sounds are generated in code as stand-ins. Drop in real recordings and load them the same way as `audio-train.mp3`. Levels are for comparing pods, not exact measurements.

## Contributing

1. Pull the latest changes before you start.
2. Work on a branch, for example `git checkout -b my-change`.
3. Test locally, then open a pull request.

## License

[MIT](LICENSE). The code is open source. Field recordings and the site data are part of the studio project: please credit the authors if you reuse them.

## Authors

Guilherme Calixte Barbiero and [talbertherndon](https://github.com/talbertherndon), IAAC.
