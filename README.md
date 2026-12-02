# Sound Syntax

Interactive dashboard for the IAAC Sound Sponge studio project (Three.js, Web Audio). Plain HTML and JavaScript, no build step.

## Run locally
Serve the folder over http (opening the HTML directly will not load the 3D library):

    python -m http.server 8765

Then open http://127.0.0.1:8765/sound-sponge-lab-v03.html (needs an internet connection for the 3D library).

## Files
- sound-sponge-lab-v03.html: main page, layout, navigation
- prototype-page.js: prototype simulation (pods, wall fill, cube-style twist)
- plot-page.js, site-geometry.js: the plot
- inside-page.js: Inside the pods (dotted surroundings and sound)
- sfx.js: interface sounds
- audio-*.mp3: field recordings
