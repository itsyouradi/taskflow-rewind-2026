// GitHub Pages has no Node process. Keep the actual task route handlers and
// substitute a browser transaction for each read or mutation of the JSON file.
import { seed, register } from './routes.js';

const reset = document.getElementById('reset-board');
const note = document.getElementById('storage-note');
const clone = value => JSON.parse(JSON.stringify(value));
const database = new Promise((resolve, reject) => {
  const open = indexedDB.open('itsyouradi.taskflow-rewind-2026', 1);
  open.onupgradeneeded = () => {
    open.result.createObjectStore('boards').add(seed, 'fixed');
  };
  open.onsuccess = () => resolve(open.result);
  open.onerror = () => reject(open.error);
}).catch(() => {
  note.textContent = 'Temporary board · Storage unavailable';
  return null;
});
let temporary = clone(seed);

async function board(edit) {
  const db = await database;
  if (!db) {
    const tasks = clone(temporary);
    if (!edit) return tasks;
    const result = edit(tasks);
    temporary = tasks;
    return result;
  }
  // One read-write transaction covers the entire change, including across tabs.
  return new Promise((resolve, reject) => {
    const tx = db.transaction('boards', edit ? 'readwrite' : 'readonly');
    const store = tx.objectStore('boards');
    const get = store.get('fixed');
    let result;
    tx.oncomplete = () => resolve(result);
    tx.onabort = () => reject(tx.error || new Error('Save cancelled'));
    get.onsuccess = () => {
      try {
        const tasks = get.result;
        result = edit ? edit(tasks) : tasks;
        if (edit) store.put(tasks, 'fixed');
      } catch (error) {
        reject(error);
        tx.abort();
      }
    };
  });
}

reset.disabled = false;
reset.addEventListener('click', async () => {
  if (!confirm('Replace this browser’s board with the 24 sample tasks? This will discard your edits.')) return;
  reset.disabled = true;
  try {
    await board(tasks => tasks.splice(0, tasks.length, ...clone(seed)));
    location.reload();
  } catch {
    note.textContent = 'Could not reset the board. Try again.';
    reset.disabled = false;
  }
});

// Only implement the small request/response interface the four routes use.
// The module-level fetch alias in the built app leaves window.fetch alone.
const handlers = new Map();
const router = {};
for (const method of ['get', 'post', 'patch', 'delete']) {
  router[method] = (path, handler) => handlers.set(method.toUpperCase() + ' ' + path, handler);
}
const modules = {
  express: { Router: () => router },
  crypto: { randomUUID: () => crypto.randomUUID() },
  '../db': {
    readAll: () => board(),
    mutate: board,
    isCalendarDate(value) {
      if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}$/.test(value) || value.startsWith('0000')) return false;
      const date = new Date(value + 'T00:00:00Z');
      return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
    },
  },
};
register(name => modules[name], {});

export async function taskFetch(path, options = {}) {
  const url = new URL(path, location.href);
  const route = /^\/api\/tasks(?:\/(\d+))?$/.exec(url.pathname);
  const id = route?.[1];
  const handler = route && handlers.get((options.method || 'GET') + (id ? ' /:id' : ' /'));
  if (!handler) return Response.json({ error: 'Unknown task action' }, { status: 404 });
  const headers = new Headers(options.headers);
  const req = {
    get: name => headers.get(name) ?? undefined,
    params: { id },
    query: Object.fromEntries(url.searchParams),
    body: options.body && JSON.parse(options.body),
  };
  let status = 200;
  let response;
  const res = {
    status(code) { status = code; return this; },
    json(data) { response = Response.json(data, { status }); },
    end() { response = new Response(null, { status }); },
  };
  try {
    await handler(req, res, error => { throw error; });
    return response;
  } catch (error) {
    return Response.json({
      error: error.expose ? error.message : 'Could not access the board in this browser. Try again.',
    }, { status: error.status || 500 });
  }
}
