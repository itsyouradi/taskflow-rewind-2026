import { taskFetch as fetch } from './browser.js';
const STATUSES = ['todo', 'doing', 'done'];
const LABELS = { todo: 'To do', doing: 'In progress', done: 'Done' };
// BUG F12 (starter 3)
// const state = { tasks: [], query: '' };
// FIX F12  Keep track of the latest search.
const state = { tasks: [], query: '', shownQuery: null, loading: false };
const busy = new Set();
let loadVersion = 0;
const $ = (sel) => document.querySelector(sel);

async function api(path, options = {}) {
  const res = await fetch(path, {
    ...options,
    // F39, F41, starter 9
    // headers: { 'Content-Type': 'application/json' },
    headers: { 'Content-Type': 'application/json', ...options.headers },
    body: options.body && JSON.stringify(options.body),
  });
  // F29, starter 12–15
  // if (res.status === 204) return null;
  // const data = await res.json().catch(() => ({}));
  // if (!res.ok) throw new Error(data.error || `Request failed (${res.status})`);
  // return data;
  if (res.status === 204 && options.method === 'DELETE') return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) {
    const error = new Error(data?.error || 'Request failed');
    error.status = res.status;
    throw error;
  }
  const valid = t => Number.isSafeInteger(t?.id) && typeof t.title === 'string' &&
    STATUSES.includes(t.status) && ['low', 'normal', 'high'].includes(t.priority) &&
    (t.assignee == null || typeof t.assignee === 'string') && (t.due == null || typeof t.due === 'string');
  if (options.method === 'POST' || options.method === 'PATCH') {
    if (!valid(data?.task)) throw new Error('Invalid task returned. Please retry.');
  } else if (!Array.isArray(data?.tasks) || !data.tasks.every(valid)) {
    throw new Error('Invalid board data.');
  }
  return data;
}

function toast(text) {
  const node = document.createElement('div');
  node.className = 'toast';
  node.textContent = text;
  $('#toasts').append(node);
  setTimeout(() => node.remove(), 2500);
}

// BUG F01 (starter 26)
// const form = $('#task-form');
// FIX F01  The form ID in index.html is taskForm.
const form = $('#taskForm');
// F39  Only reuse the key for an unchanged submission after a failure.
let pendingCreate;
function createKey() {
  return Array.from(crypto.getRandomValues(new Uint8Array(16)), n => n.toString(16).padStart(2, '0')).join('');
}

const submitButton = form.querySelector('button[type=submit]');
form.addEventListener('submit', async (event) => {
  event.preventDefault();
  // BUG F19 (starter 29)
  // const data = Object.fromEntries(new FormData(form).entries());
  // FIX F19  Ignore a second submit while the first request is pending.
  if (submitButton.disabled) return;
  const submitted = new FormData(form);
  const data = Object.fromEntries(submitted);
  submitButton.disabled = true;
  if (!data.due) data.due = null;
  try {
    // F39, starter 32
    // const { task } = await api('/api/tasks', { method: 'POST', body: data });
    const details = JSON.stringify(data);
    if (pendingCreate?.details !== details) pendingCreate = { details, key: createKey() };
    const { task } = await api('/api/tasks', {
      method: 'POST', body: data, headers: { 'Idempotency-Key': pendingCreate.key },
    });
    pendingCreate = null;
    // BUG F16 (starter 33–36)
    // state.tasks.push(task);
    // form.reset();
    // $('#form-msg').textContent = '';
    // render();
    // FIX F16  A newly added task might not match the active search.
    if (state.query || state.loading || state.shownQuery !== '') {
      load();
    } else {
      if (!state.tasks.some(t => t.id === task.id)) state.tasks.push(task);
      renderKeepingFocus();
    }
    // BUG F20 (starter 34)
    // form.reset();
    // FIX F20  Keep any changes typed while the request was in flight.
    const current = new FormData(form);
    if ([...submitted].every(([name, value]) => current.get(name) === value)) {
      form.reset();
    }
    $('#form-msg').textContent = '';
    toast(`Added "${task.title}"`);
  } catch (err) {
    $('#form-msg').textContent = err.message;
  } finally {
    submitButton.disabled = false;
  }
});

// F25  Enable inputs only once the submit handler can prevent native navigation.
form.querySelector('fieldset').disabled = false;

function isOverdue(task) {
  if (!task.due || task.status === 'done') return false;
  // BUG F11 (starter 45)
  // const today = new Date().toISOString().slice(0, 10);
  // FIX F11  UTC can still be on yesterday’s date after midnight in India.
  const now = new Date();
  const pad = n => String(n).padStart(2, '0');
  const today = `${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}`;
  return task.due < today;
}

// F34, starter 56 used color and weight as the only warning.
// ${task.due ? `<span class="${isOverdue(task) ? 'overdue' : ''}">Due ${task.due}</span>` : ''}
function showDue(node, task) {
  const late = isOverdue(task);
  node.className = late ? 'due overdue' : 'due';
  node.textContent = (late ? 'Overdue · ' : 'Due ') + task.due;
}

// F24  A tab can stay open for days. Update dates without replacing focused buttons.
let midnightTimer;
function scheduleWarnings() {
  clearTimeout(midnightTimer);
  const now = new Date();
  const midnight = new Date(now.getTime());
  midnight.setHours(24, 0, 0, 0);
  midnightTimer = setTimeout(refreshWarnings, midnight - now);
}

function refreshWarnings() {
  for (const task of state.tasks) {
    const due = $('[data-id="' + task.id + '"] .due');
    if (due) showDue(due, task);
  }
  scheduleWarnings();
}
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) refreshWarnings();
});
scheduleWarnings();

// BUG F09 (starter 49–64)
// function cardHtml(task) {
//   const index = STATUSES.indexOf(task.status);
//   return `
//     <li class="card priority-${task.priority}" data-id="${task.id}">
//       <p class="title">${task.title}</p>
//       <p class="meta">
//         <span>${task.assignee || 'Unassigned'}</span>
//         ${task.due ? `<span class="${isOverdue(task) ? 'overdue' : ''}">Due ${task.due}</span>` : ''}
//       </p>
//       <div class="actions">
//         <button type="button" data-action="back" aria-label="Move back" ${index === 0 ? 'disabled' : ''}>&larr;</button>
//         <button type="button" data-action="forward" aria-label="Move forward" ${index === STATUSES.length - 1 ? 'disabled' : ''}>&rarr;</button>
//         <button type="button" data-action="delete" class="danger" aria-label="Delete task">Delete</button>
//       </div>
//     </li>`;
// }
// FIX F09  Treat titles and names as text, even if they contain tags.
function card(task) {
  const item = document.createElement('li');
  item.className = 'card priority-' + task.priority;
  item.dataset.id = task.id;
  item.innerHTML = `
    <p class="title"></p>
    <p class="meta"><span></span><span class="priority"></span></p>
    <div class="actions">
      <button type="button" data-action="back" aria-label="Move back">&larr;</button>
      <button type="button" data-action="forward" aria-label="Move forward">&rarr;</button>
      <button type="button" data-action="delete" class="danger" aria-label="Delete task">Delete</button>
    </div>`;
  item.querySelector('.title').textContent = task.title;
  item.querySelector('.meta span').textContent = task.assignee || 'Unassigned';
  // F15  Show the priority even when two cards have the same color.
  item.querySelector('.priority').textContent = task.priority;
  if (task.due) {
    const due = document.createElement('span');
    showDue(due, task);
    item.querySelector('.meta').append(due);
  }
  const index = STATUSES.indexOf(task.status);
  for (const button of item.querySelectorAll('button')) {
    button.setAttribute('aria-label', button.getAttribute('aria-label') + ' — ' + task.title);
  }
  item.querySelector('[data-action=back]').disabled = index === 0;
  item.querySelector('[data-action=forward]').disabled = index === STATUSES.length - 1;
  if (busy.has(task.id)) item.querySelectorAll('button').forEach(button => button.disabled = true);
  return item;
}

// F27  Restore focus on the same action or the nearest remaining card.
function renderKeepingFocus() {
  const active = document.activeElement;
  const old = active?.closest('.card');
  const column = old?.closest('.column');
  const index = old ? [...old.parentNode.children].indexOf(old) : -1;
  render();
  if (!column) return;
  const rows = column.querySelectorAll('.card');
  const target = $('[data-id="' + old.dataset.id + '"]') || rows[Math.min(index, rows.length - 1)];
  const action = target?.querySelector('[data-action="' + active.dataset.action + '"]:enabled');
  const heading = column.querySelector('h2');
  heading.tabIndex = -1;
  (action || target?.querySelector('button:enabled') || heading).focus();
}

// F35, F40–42  Keep one edit in flight per task and refresh stale views.
async function changeCard(task, next) {
  if (busy.has(task.id)) return;
  busy.add(task.id);
  // Keep keyboard focus on the button while the request is pending.
  const row = $('[data-id="' + task.id + '"]');
  row?.setAttribute('aria-busy', 'true');
  for (const button of row?.querySelectorAll('button') || []) {
    if (button === document.activeElement) button.setAttribute('aria-disabled', 'true');
    else button.disabled = true;
  }
  const version = task.version || task.createdAt;
  const headers = version ? { 'If-Match': JSON.stringify(version) } : {};
  let refresh = false;
  try {
    if (next) {
      // F41, starter 70
      // const { task: updated } = await api(`/api/tasks/${task.id}`, { method: 'PATCH', body: { status: next } });
      const { task: updated } = await api('/api/tasks/' + task.id, {
        method: 'PATCH', headers, body: { status: next },
      });
      // BUG F18 (starter 71–72)
      // Object.assign(task, updated);
      // render();
      // FIX F18  Refreshes create new objects. Compare the task IDs.
      state.tasks = state.tasks.map(t => t.id === updated.id ? updated : t);
      // F42  Do not briefly show a different owner's task under the old filter.
      if (state.shownQuery) {
        const text = s => (s || '').normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
        const query = text(state.shownQuery);
        if (!text(updated.title).includes(query) && !text(updated.assignee).includes(query)) {
          state.tasks = state.tasks.filter(t => t.id !== updated.id);
        }
      }
      toast('Moved to ' + LABELS[updated.status]);
    } else {
      // F41, starter 81
      // await api(`/api/tasks/${task.id}`, { method: 'DELETE' });
      await api('/api/tasks/' + task.id, { method: 'DELETE', headers });
      // BUG F18 (starter 82–83)
      // state.tasks = state.tasks.filter((t) => t !== task);
      // render();
      // FIX F18  Discard the matching ID even if a refresh has just finished.
      state.tasks = state.tasks.filter(t => t.id !== task.id);
      toast('Deleted "' + task.title + '"');
    }
    // F17, F42  A search may contain an old snapshot or a task that changed owners.
    refresh = state.loading || Boolean(state.query) || state.query !== state.shownQuery;
  } catch (err) {
    // F40, starter 84–85
    // } catch (err) {
    //   toast(err.message);
    if (err.status === 404) {
      state.tasks = state.tasks.filter(t => t.id !== task.id);
      refresh = state.loading;
    } else if (err.status === 412) {
      refresh = true;
    }
    toast(err.message);
  } finally {
    busy.delete(task.id);
    renderKeepingFocus();
    if (refresh) load();
  }
}

function render() {
  for (const status of STATUSES) {
    const list = document.querySelector(`[data-list="${status}"]`);
    // BUG F03 (starter 92)
    // const items = state.tasks.filter((t) => t.status = status);
    // FIX F03  The filter must compare the status without changing it.
    const items = state.tasks.filter((t) => t.status === status);
    // BUG F09 (starter 93)
    // list.innerHTML = items.map(cardHtml).join('') || '<li class="empty">Nothing here</li>';
    // FIX F09  Insert the card elements directly.
    list.replaceChildren(...items.map(card));
    if (!items.length) list.innerHTML = '<li class="empty">Nothing here</li>';
    document.querySelector(`[data-count="${status}"]`).textContent = items.length;
  }

  // BUG F06 (starter 97–107)
  //   $('#board').addEventListener('click', (event) => {
  //     const button = event.target.closest('button[data-action]');
  //     if (!button) return;
  //     const id = Number(button.closest('.card').dataset.id);
  //     const task = state.tasks.find((t) => t.id === id);
  //     if (!task) return;
  //     if (button.dataset.action === 'forward') move(task, 1);
  //     if (button.dataset.action === 'back') move(task, -1);
  //     if (button.dataset.action === 'delete') remove(task);
  //   });
  // }
  // FIX F06  Register the click handler once, outside render().
}

$('#board').addEventListener('click', (event) => {
  const button = event.target.closest('button[data-action]');
  if (!button) return;
  const id = Number(button.closest('.card').dataset.id);
  const task = state.tasks.find((t) => t.id === id);
  if (!task) return;
  // F35, starter 103–105
  // if (button.dataset.action === 'forward') move(task, 1);
  // if (button.dataset.action === 'back') move(task, -1);
  // if (button.dataset.action === 'delete') remove(task);
  if (button.dataset.action === 'delete') return changeCard(task);
  const step = button.dataset.action === 'forward' ? 1 : -1;
  const next = STATUSES[STATUSES.indexOf(task.status) + step];
  if (next) changeCard(task, next);
});

// BUG F12 (starter 109–121)
// async function load(query = '') {
//   const params = query ? `?q=${encodeURIComponent(query)}` : '';
//   const { tasks } = await api(`/api/tasks${params}`);
//   state.tasks = tasks;
//   render();
// }
//
// $('#search').addEventListener('input', (event) => {
//   state.query = event.target.value.trim();
//   load(state.query).catch((err) => toast(err.message));
// });
//
// load().catch((err) => toast(err.message));
// FIX F12  A slow response for "a" can arrive after the results for "alice".
async function load() {
  const version = ++loadVersion;
  state.loading = true;
  const params = state.query ? `?q=${encodeURIComponent(state.query)}` : '';
  try {
    const { tasks } = await api(`/api/tasks${params}`);
    if (version !== loadVersion) return;
    state.tasks = tasks;
    state.shownQuery = state.query;
    if (document.activeElement === $('#retry')) $('#search').focus();
    $('#load-error').hidden = true;
    renderKeepingFocus();
  } catch (err) {
    if (version !== loadVersion) return;
    // F28  A temporary notification would disappear before the next attempt.
    let message = 'Could not load tasks. ' + err.message;
    if (state.shownQuery !== null) {
      message += state.shownQuery ? ' Still showing results for “' + state.shownQuery + '”.' : ' Still showing the last full board.';
    }
    $('#load-error span').textContent = message;
    $('#load-error').hidden = false;
  } finally {
    if (version === loadVersion) state.loading = false;
  }
}

$('#search').addEventListener('input', (event) => {
  state.query = event.target.value.trim();
  load();
});

$('#retry').addEventListener('click', load);
load();
