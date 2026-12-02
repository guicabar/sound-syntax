# Sound Syntax: instructions for Claude

Repo: https://github.com/guicabar/sound-syntax (public, MIT). Plain HTML and JavaScript, no build step. Read README.md for the file layout.

## Keep in sync (important)
- Before starting any work, run `git fetch` and `git pull --rebase` to get the other collaborators' changes.
- After every change, commit with a clear message and push to `main` (`git push origin main`).
- Never force-push. If a pull conflicts, resolve it carefully or tell the user.

## Working on the code
- Run locally with `python -m http.server 8765` in this folder and open `sound-sponge-lab-v03.html`. Opening the file directly does not load the 3D library.
- Pages register on the global `PAGES` object with `{view, drag, show, hide, tick, api}`. New pages go in `SECTIONS` and `ORDER` in the HTML.
- Three.js is r128. Do not upgrade it without checking the custom `makeView` and shaders.
- The train and birds mp3s are real recordings. Other sounds are generated stand-ins and are labelled that way in the UI. Keep that label honest.
- Test the page in a browser after changes and check the console for errors.

## Published copy
The page is also published as a claude.ai artifact: https://claude.ai/artifact/XdTiaLHJhqMLw1STJMgDZ4. Git does not update it. After pushing page changes, republish the HTML and the changed .js files to it, if you have access.
