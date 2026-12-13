# Sound Syntax

An interactive dashboard that explores how sound can shape architecture. It was made for the **Sound Sponge** studio project at IAAC (Introductory Studio, MAA01 2026-27): a cluster of modular "pods" that absorb, filter, mask or embrace the noise of a city block in Barcelona.

Everything runs in the browser. There is no build step and no backend: plain HTML and JavaScript, [Three.js](https://threejs.org/) (r128) for 3D and the Web Audio API for sound.

**Live version:** https://claude.ai/artifact/XdTiaLHJhqMLw1STJMgDZ4

## What is in it

| Section | Page | What it does |
|---|---|---|
| Experiment | Live grid | The nine receivers of the 3 × 3 test grid, live from the Arduino (or a clearly marked simulation), with history and CSV export |
| Experiment | Findings | A chart builder (pick one measurement, one receiver, what goes across, optional lines, filters; save and edit charts) and visual views: Every saved surface test drawn as a glowing 3D trace with smoke (phase portrait, frequency sweep, down the corridor or spectrum rings; one per test or all overlaid), as a sheet or one big view to turn; points of interest (tone results labelled automatically, your own points with notes), filters, look controls and PNG export (black, white or transparent, up to 4×) |
| Builder | Voronoi builder | Voronoi cells as a steel pole frame. Grow new cells off faces, poke faces, add poles, drag joints, skin faces (fabric or a tested façade), remove poles and joints, mirror, jitter and save shapes; shows pole lengths, angles, face sides and cell volumes. A Network mode places units on the real Poblenou plot with a void between them |

Interface sounds (twist, fill, page changes) are synthesised in the browser and can be switched off with the **Sound** button in the header.

## Run locally

You need Python (or any static file server) and an internet connection, because Three.js is loaded from a CDN. Opening the HTML by double-click does not work. Serve the folder instead:

```bash
python3 serve.py   # or: python -m http.server 8765 (no speaker volume control, data stays in the browser only)
```

Then open http://127.0.0.1:8765/sound-sponge-lab-v03.html

## Project layout

```
sound-sponge-lab-v03.html   main page: layout, styling, navigation (SECTIONS and ORDER)
cover.js                    cover page
arduino-link.js             Web Serial link to pod_pair_test.ino ("Grid test")
test-db.js                  local IndexedDB of finished tests (copied to the database by serve.py)
store.js                    keeps saved data in serve.py's SQLite database (sound-syntax.db, not in git) as well as the browser
grid-serial.js              Web Serial link to grid_monitor.ino (JSON lines) + simulator
grid-data.js                live grid state: smoothing, baseline, clipping, history, CSV
grid-page.js                "Live grid" page: the 3 x 3 receivers in their real positions
findings-page.js            "Findings" page: saved surface tests as traces, PNG export
shape-page.js               "Voronoi builder" page: editable 3D Voronoi cells as a steel pole frame with skins
shape-examples.js           five example units for the Voronoi builder
cluster-sound.js            Voronoi builder > Cluster > Sound: sound particles traced through the cluster (worker), mist, mics, level map, listening
site-geometry.js            the site model (from "clean site model.3dm"): block ground, streets, rail, train, existing buildings
sfx.js                      interface sounds and the Sound button
recorder.js                 screen recorder
audio-train.mp3             field recording, train (not used since the Proposal pages were removed)
audio-birds.mp3             field recording, birds (not used since the Proposal pages were removed)
```

### How pages work

Each page registers itself on a global `PAGES` object with `{view, drag, show, hide, tick, api}`. To add a page, create a `your-page.js`, add a `<script>` tag to the HTML, and add it to `SECTIONS` and `ORDER`.

## About the sound

The Proposal pages (How it works, The pod, Aggregation, The plot, Inside the pods) were removed on 9 Dec 2026; they are still in the git history. The train and birds recordings are kept for later use.

## Contributing

1. Pull the latest changes before you start.
2. Work on a branch, for example `git checkout -b my-change`.
3. Test locally, then open a pull request.

## License

[MIT](LICENSE). The code is open source. Field recordings and the site data are part of the studio project: please credit the authors if you reuse them.

## Authors

Guilherme Calixte Barbiero and [talbertherndon](https://github.com/talbertherndon), IAAC.
