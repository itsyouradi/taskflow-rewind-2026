# TaskFlow on GitHub Pages

[Fixed board](https://itsyouradi.github.io/taskflow-rewind-2026/) · [Original board](https://itsyouradi.github.io/taskflow-rewind-2026/original/)

The fixed demo uses the [browser app](../public/app.js), the [task routes](../src/routes/tasks.js) and the 24 tasks in [seed.json](../data/seed.json). A small [browser adapter](browser.js) calls the route handlers directly and stores the board in IndexedDB. Open tabs in the same browser profile use the same board. If storage is unavailable, edits last until the page closes or reloads. **Reset demo** asks before discarding changes.

The original demo runs the starter’s JavaScript and CSS unchanged inside a sandboxed frame. The original form selector fails at startup, which leaves all three counts at zero. The switch sits outside the frame so it still works. Neither demo runs a Node.js server. For the shared API and file storage, [run TaskFlow locally](../README.md#run-locally).

## Preview

From the root of a checkout of `main`, run the following with Node.js 18 or newer and Python 3.

```sh
node pages/build.mjs
python3 -m http.server 8080 --bind 127.0.0.1 --directory _site
```

Visit [the preview](http://127.0.0.1:8080/) and switch between versions. Try creating a task, moving it and refreshing the page. Check that the original stays empty.

## Publish updates

GitHub Pages serves the root of the `gh-pages` branch. Changes to `main` reach the demo when you rebuild and push the static files. From a fresh checkout of `main`, create a separate working directory for the deployment branch once.

```sh
git fetch origin gh-pages
git worktree add ../taskflow-pages gh-pages
```

Then rebuild, inspect the changes and publish from that directory.

```sh
git -C ../taskflow-pages pull --ff-only
node pages/build.mjs ../taskflow-pages
git -C ../taskflow-pages status --short
git -C ../taskflow-pages add -- .nojekyll app.js browser.js demo.css index.html original rewind.svg routes.js style.css
git -C ../taskflow-pages diff --cached --stat
git -C ../taskflow-pages commit -m "Refresh the TaskFlow demos"
git -C ../taskflow-pages push origin gh-pages
```
