// Build the two GitHub Pages demos from the same sources used by npm start.
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import { fileURLToPath } from 'node:url';
import { join, resolve } from 'node:path';

const root = fileURLToPath(new URL('../', import.meta.url));
const output = resolve(process.argv[2] || join(root, '_site'));
if ([root, join(root, 'original'), join(root, 'public'), join(root, 'original/public')].map(p => resolve(p)).includes(output)) {
  throw new Error('Choose a separate output directory.');
}
const read = name => readFile(join(root, name), 'utf8');
const write = (name, body) => writeFile(join(output, name), body);
await mkdir(join(output, 'original'), { recursive: true });

const repo = 'https://github.com/itsyouradi/taskflow-rewind-2026';
const logo = '<svg aria-hidden="true" width="23" height="20" viewBox="0 0 23 20" fill="currentColor"><path d="M10.5 3a1 1 0 0 0-1.6-.8l-8 7a1 1 0 0 0 0 1.6l8 7a1 1 0 0 0 1.6-.8zM22 3a1 1 0 0 0-1.6-.8l-8 7a1 1 0 0 0 0 1.6l8 7A1 1 0 0 0 22 17z"/></svg>';
function toolbar(original) {
  const base = original ? '../' : './';
  const current = ' aria-current="page"';
  return `<nav class="demo" aria-label="TaskFlow versions">
    <a class="demo-brand" href="${repo}" aria-label="Team TVA on GitHub">${logo}RE:WIND 2026 <span>Team TVA</span></a>
    <div class="versions">
      <a href="${base}original/"${original ? current : ''}>Original</a>
      <a href="${base}"${original ? '' : current}>Fixed</a>
    </div>
    <div class="demo-info">${original
      ? '<span>A startup bug leaves the original board empty.</span>'
      : '<span id="storage-note" role="status">Saved in this browser</span><button type="button" id="reset-board" disabled>Reset demo</button>'}
    </div>
  </nav>`;
}

function head(original) {
  const base = original ? '../' : './';
  return `<meta name="referrer" content="no-referrer">
  <meta http-equiv="Content-Security-Policy" content="default-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'">
  <link rel="icon" href="${base}rewind.svg" type="image/svg+xml">
  <link rel="stylesheet" href="${base}demo.css">
  <title>TaskFlow · ${original ? 'Original' : 'Fixed'} · RE:WIND 2026</title>`;
}

await write('.nojekyll', '');
await write('rewind.svg', '<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 32 32"><rect width="32" height="32" rx="7" fill="#143b31"/><g transform="translate(4 6)" color="#a4edbd">' + logo + '</g></svg>');
await write('demo.css', await read('pages/demo.css'));

// Only redirect the fixed client's task requests in the generated demo.
// Its normal HTML and the Node server keep using the HTTP API.
const fixed = (await read('public/index.html'))
  .replace(/<title>.*?<\/title>/, head(false))
  .replace('href="/style.css"', 'href="./style.css"')
  .replace('<body>', '<body>\n  ' + toolbar(false))
  .replace('<script src="/app.js">', '<script type="module" src="./app.js">');
await write('index.html', fixed);
await write('style.css', await read('public/style.css'));
await write('app.js', "import { taskFetch as fetch } from './browser.js';\n" + await read('public/app.js'));
await write('browser.js', await read('pages/browser.js'));
const seed = JSON.parse(await read('data/seed.json'));
const handlers = await read('src/routes/tasks.js');
await write('routes.js', `export const seed = ${JSON.stringify(seed)};
export function register(require, module) {
${handlers}
}
`);

// The original's full-screen click blocker stays inside its own viewport.
// A sandbox keeps the broken form from submitting task text to the host.
await write('original/index.html', `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8">
  <meta name="viewport" content="width=device-width, initial-scale=1">
  ${head(true)}
</head>
<body class="starter">
  ${toolbar(true)}
  <iframe src="./board.html" title="Original TaskFlow board with the startup bug" sandbox="allow-scripts"></iframe>
</body>
</html>
`);
await write('original/board.html', (await read('original/public/index.html'))
  .replace('href="/style.css"', 'href="./style.css"')
  .replace('src="/app.js"', 'src="./app.js"'));
for (const file of ['style.css', 'app.js']) {
  await write('original/' + file, await read('original/public/' + file));
}
