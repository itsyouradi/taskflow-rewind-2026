const { test } = require('node:test');
const assert = require('node:assert/strict');
const { readFileSync } = require('node:fs');
const path = require('node:path');
const { JSDOM } = require('jsdom');

const asset = name => readFileSync(path.join(__dirname, '../public', name), 'utf8');
const html = asset('index.html');
const js = asset('app.js');
const css = asset('style.css');
const tick = () => new Promise(resolve => setImmediate(resolve));
const task = (id, fields = {}) => ({ id, title: 'Item ' + id, status: 'todo', priority: 'normal', ...fields });
const reply = data => ({ ok: true, status: 200, json: async () => data });

function page(t) {
  const { window } = new JSDOM(html, { runScripts: 'outside-only' });
  t.after(() => window.close());
  const $ = sel => window.document.querySelector(sel);
  return { window, $ };
}

async function board(t, fetch, now, setup) {
  const { window, $ } = page(t);
  window.fetch = fetch;
  if (setup) setup(window);
  if (now) window.Date = class extends Date { constructor() { super(now); } };
  window.eval(js);
  await tick();
  function search(value) {
    $('#search').value = value;
    $('#search').dispatchEvent(new window.Event('input'));
  }
  function add(title) {
    $('input[name=title]').value = title;
    $('form').dispatchEvent(new window.Event('submit', { cancelable: true }));
  }
  return { $, window, add, search };
}

test('F01 | the real page starts and submits the form with a nullable due date', async t => {
  let body;
  const tasks = [];
  const { add, $ } = await board(t, async (_, opts) => {
    if (opts.method === 'POST') {
      body = JSON.parse(opts.body);
      tasks.push(task(1, body));
      return reply({ task: tasks[0] });
    }
    return reply({ tasks: tasks.slice() });
  });
  add('Plan the demo');
  await tick();
  assert.equal(body.title, 'Plan the demo');
  assert.equal(body.due, null);
  assert.equal($('.title').textContent, body.title);
  assert.equal($('input[name=title]').value, '');
  assert.match($('.toast').textContent, /Plan the demo/);
});

test('F03 | each task occurs in exactly one column and rendering preserves its status', async t => {
  const tasks = [task(1), task(2, { status: 'doing' }), task(3, { status: 'done' })];
  const { $ } = await board(t, async () => reply({ tasks }));
  for (const [i, status] of ['todo', 'doing', 'done'].entries()) {
    assert.equal($('[data-count=' + status + ']').textContent, '1');
    assert.equal($('[data-list=' + status + '] .card').dataset.id, String(i + 1));
    assert.equal(tasks[i].status, status);
  }
  assert.ok($('[data-list=todo] [data-action=back]').disabled);
  assert.ok($('[data-list=done] [data-action=forward]').disabled);
});

test('F09 | title and assignee keep literal angle brackets and ampersands', async t => {
  const item = task(1, { title: 'Review <b>draft</b> & copy', assignee: '<i>Sam</i>' });
  const { $ } = await board(t, async () => reply({ tasks: [item] }));
  assert.equal($('.title').textContent, item.title);
  assert.equal($('.meta span').textContent, item.assignee);
  assert.equal($('.card b, .card i'), null);
  assert.equal($('.priority').textContent, item.priority);
});

test('F06 | one delete click sends one request after repeated renders', async t => {
  let deletes = 0;
  const { $, search } = await board(t, async (_, opts) => {
    if (opts.method === 'DELETE') { deletes++; return { status: 204 }; }
    return reply({ tasks: deletes ? [] : [task(1)] });
  });
  search('Item');
  await tick();
  search('');
  await tick();
  $('[data-action=delete]').click();
  await tick();
  assert.equal(deletes, 1);
  assert.equal($('.card'), null);
});

test('F12 | a slow older search cannot overwrite a newer result', async t => {
  const requests = new Map();
  const { $, search } = await board(t, url => {
    if (!url.includes('?')) return reply({ tasks: [] });
    return new Promise(resolve => requests.set(url, resolve));
  });
  search('a');
  search('alice');
  requests.get('/api/tasks?q=alice')(reply({ tasks: [task(2, { title: 'Alice' })] }));
  await tick();
  requests.get('/api/tasks?q=a')(reply({ tasks: [task(1, { title: 'April' })] }));
  await tick();
  assert.equal($('.title').textContent, 'Alice');
});

test('F11 | local midnight changes overdue warnings only for unfinished, past tasks', async t => {
  const previousZone = process.env.TZ;
  t.after(() => {
    if (previousZone === undefined) delete process.env.TZ;
    else process.env.TZ = previousZone;
  });
  process.env.TZ = 'Asia/Kolkata';
  const now = Date.parse('2026-12-28T18:45:00Z'); // 00:15 on December 29 in India
  const tasks = [
    task(1, { due: '2026-12-28' }), task(2, { due: '2026-12-29' }),
    task(3, { due: '2026-12-28', status: 'done' }), task(4, { due: null }),
  ];
  const { $, window } = await board(t, () => reply({ tasks }), now);
  assert.ok($('[data-id="1"] .overdue'));
  assert.equal(window.document.querySelectorAll('.overdue').length, 1);
});

test('F02 | the full-screen notification container lets pointer events through', t => {
  const { window, $ } = page(t);
  const style = window.document.createElement('style');
  style.textContent = css;
  window.document.head.append(style);
  assert.equal(window.getComputedStyle($('#toasts')).pointerEvents, 'none');
});

test('F13 | the CSS switches the board from three flexible tracks to one on phones', t => {
  const { window, $ } = page(t);
  const style = window.document.createElement('style');
  style.textContent = css;
  window.document.head.append(style);
  const columns = () => window.getComputedStyle($('#board')).gridTemplateColumns;
  assert.match(columns(), /repeat\(3,|1fr.*1fr.*1fr/);
  assert.match(columns(), /fr/);
  // jsdom parses media rules but has no layout engine. Apply the matching rules for 375px.
  for (const rule of Array.from(style.sheet.cssRules)) {
    const max = rule.media?.mediaText.match(/max-width:\s*(\d+)px/);
    if (max && Number(max[1]) >= 375) {
      const mobile = window.document.createElement('style');
      mobile.textContent = Array.from(rule.cssRules, item => item.cssText).join('\n');
      window.document.head.append(mobile);
    }
  }
  assert.match(columns(), /^(1fr|minmax\(0,\s*1fr\))$/);
  assert.equal(window.getComputedStyle($('.layout')).flexDirection, 'column');
});

test('F16 | adding a non-match keeps an active search filtered until cleared', async t => {
  const tasks = [task(1, { assignee: 'Ravi' })];
  const { $, search, add } = await board(t, (url, opts) => {
    if (opts.method === 'POST') {
      const created = task(2, JSON.parse(opts.body));
      tasks.push(created);
      return reply({ task: created });
    }
    const query = new URL(url, 'http://localhost').searchParams.get('q');
    const visible = tasks.filter(t => !query || t.title.includes(query) || t.assignee === query);
    return reply({ tasks: visible });
  });
  search('Ravi');
  await tick();
  add('Unrelated');
  await tick();
  assert.equal($('[data-id="2"]'), null);
  assert.equal($('.meta span').textContent, 'Ravi');
  search('');
  await tick();
  assert.equal($('[data-id="2"] .title').textContent, 'Unrelated');
});

test('F19 | a slow save accepts one submission and keeps the next draft', async t => {
  let posts = 0;
  let finish;
  const { $, add } = await board(t, (url, options) => {
    if (options.method !== 'POST') return reply({ tasks: [] });
    posts++;
    return new Promise(resolve => { finish = resolve; });
  });

  add('First task');
  add('First task');
  assert.equal(posts, 1);
  const button = $('button[type=submit]');
  assert.ok(button.disabled);

  $('input[name=title]').value = 'Second task';
  finish(reply({ task: task(1, { title: 'First task' }) }));
  await tick();
  assert.equal($('.title').textContent, 'First task');
  assert.equal($('input[name=title]').value, 'Second task');
  assert.equal(button.disabled, false);

  add('Second task');
  finish({ ok: false, status: 400, json: async () => ({ error: 'Save failed' }) });
  await tick();
  assert.equal($('#form-msg').textContent, 'Save failed');
  assert.equal($('input[name=title]').value, 'Second task');
  assert.equal(button.disabled, false);
});

function styled(t) {
  const { window, $ } = page(t);
  const style = window.document.createElement('style');
  style.textContent = css;
  window.document.head.append(style);
  return { $, window, computed: element => window.getComputedStyle(element) };
}

test('F14 | card metadata wraps long names', t => {
  const { $, window, computed } = styled(t);
  const card = window.document.createElement('li');
  card.className = 'card';
  card.innerHTML = '<p class="meta"><span></span></p>';
  $('.cards').append(card);
  $('.meta span').textContent = 'W'.repeat(40);
  assert.equal(computed($('.meta')).flexWrap, 'wrap');
  assert.equal(computed($('.meta')).overflowWrap, 'anywhere');
});

test('F15 | all priorities have readable labels', async t => {
  const names = ['low', 'normal', 'high'];
  const tasks = names.map((priority, id) => task(id + 1, { priority }));
  const { window } = await board(t, () => reply({ tasks }));
  const labels = [...window.document.querySelectorAll('.priority')].map(n => n.textContent);
  assert.deepEqual(labels, names);
});

test('F17 | a delayed search cannot bring back a deleted task', async t => {
  let complete;
  let deleted = false;
  const { $, search } = await board(t, (url, opts) => {
    if (opts.method === 'DELETE') {
      deleted = true;
      return { status: 204 };
    }
    if (url.includes('?') && !deleted) return new Promise(resolve => { complete = resolve; });
    return reply({ tasks: deleted ? [] : [task(1)] });
  });
  search('Item');
  $('[data-action=delete]').click();
  await tick();
  complete(reply({ tasks: [task(1)] }));
  await tick();
  assert.ok(deleted);
  assert.equal($('.card'), null);
});

test('F18 | a refresh during a pending move or delete preserves the action', async t => {
  let complete;
  const { $, search } = await board(t, (url, opts) => {
    if (opts.method) return new Promise(resolve => { complete = resolve; });
    return reply({ tasks: [task(1)] });
  });
  $('[data-action=forward]').click();
  search('');
  await tick();
  complete(reply({ task: task(1, { status: 'doing' }) }));
  await tick();
  assert.ok($('[data-list=doing] .card'));
  $('[data-action=delete]').click();
  search('');
  await tick();
  complete({ status: 204 });
  await tick();
  assert.equal($('.card'), null);
});

test('F20 | a late save preserves the next title and assignee', async t => {
  let finish;
  const { $, add } = await board(t, (url, opts) => {
    if (!opts.method) return reply({ tasks: [] });
    return new Promise(resolve => { finish = resolve; });
  });
  add('First task');
  $('[name=title]').value = 'New idea';
  $('[name=assignee]').value = 'Mei';
  finish(reply({ task: task(1, { title: 'First task' }) }));
  await tick();
  assert.equal($('[name=title]').value, 'New idea');
  assert.equal($('[name=assignee]').value, 'Mei');
});

test('F24 | midnight and tab return refresh overdue text without reloading', async t => {
  let now = new Date(2027, 0, 1, 23, 59, 50);
  let timer, delay;
  const tasks = [task(1, { due: '2027-01-01' }), task(2, { due: '2027-01-01', status: 'done' })];
  const { $, window } = await board(t, () => reply({ tasks }), null, w => {
    w.Date = class extends Date { constructor(value) { super(value ?? now.getTime()); } };
    w.setTimeout = (callback, after) => { timer = callback; delay = after; };
  });
  assert.equal($('.overdue'), null);
  assert.equal(delay, 10000);
  now = new Date(2027, 0, 2, 0, 0, 1);
  timer();
  assert.ok($('[data-id="1"] .overdue'));
  assert.equal($('[data-id="2"] .overdue'), null);
  now = new Date(2027, 0, 1);
  Object.defineProperty(window.document, 'hidden', { value: false });
  window.document.dispatchEvent(new window.Event('visibilitychange'));
  assert.equal($('.overdue'), null);
});

test('F25 | no native GET submission before JavaScript starts', async t => {
  const { $ } = page(t);
  assert.equal($('form').method, 'post');
  assert.ok($('[name=title]').matches(':disabled'));
  const ready = await board(t, () => reply({ tasks: [] }));
  assert.ok(!ready.$('[name=title]').matches(':disabled'));
});

test('F26 | notification width and word wrapping are bounded', t => {
  const { $, window, computed } = styled(t);
  const node = window.document.createElement('div');
  node.className = 'toast';
  node.textContent = 'X'.repeat(120);
  $('#toasts').append(node);
  assert.equal(computed(node).maxWidth, '100%');
  assert.equal(computed(node).overflowWrap, 'anywhere');
});

test('F27 | deleting by keyboard keeps focus in the column', async t => {
  const { $, window } = await board(t, (url, opts) =>
    opts.method ? { status: 204 } : reply({ tasks: [task(1), task(2), task(3), task(4)] }));
  for (const [id, next] of [[1, 2], [3, 4], [4, 2], [2, null]]) {
    const button = $('[data-id="' + id + '"] [data-action=delete]');
    button.focus();
    button.click();
    await tick();
    const expected = next ? $('[data-id="' + next + '"] [data-action=delete]') : $('[data-status=todo] h2');
    assert.equal(window.document.activeElement, expected);
  }
});

test('F28 | failed search labels the last results until retry succeeds', async t => {
  let failed = false;
  const { $, search } = await board(t, url => {
    if (url.endsWith('Mei') && !failed) {
      failed = true;
      return { ok: false, status: 500, json: async () => ({ error: 'Try again' }) };
    }
    return reply({ tasks: [task(1, { assignee: url.endsWith('Mei') ? 'Mei' : 'Ravi' })] });
  });
  search('Ravi');
  await tick();
  search('Mei');
  await tick();
  assert.equal($('#load-error').hidden, false);
  assert.match($('#load-error').textContent, /Ravi/);
  $('#retry').click();
  await tick();
  assert.equal($('.meta span').textContent, 'Mei');
  assert.equal($('#load-error').hidden, true);
});

test('F29 | malformed responses leave the last good board usable', async t => {
  const replies = [
    reply({ tasks: [task(1)] }),
    { ok: true, status: 200, json: async () => { throw Error('Invalid JSON'); } },
    reply({}), reply({ tasks: [null] }), reply({ tasks: [task(2)] }),
  ];
  const { $, search } = await board(t, () => replies.shift());
  for (const text of ['a', 'b', 'c']) {
    search(text);
    await tick();
    assert.equal($('.card').dataset.id, '1');
    assert.equal($('#load-error').hidden, false);
  }
  search('d');
  await tick();
  assert.equal($('.card').dataset.id, '2');
  assert.equal($('#load-error').hidden, true);
});

test('F34 | text identifies overdue tasks without relying on color', async t => {
  const due = '2026-01-01';
  const tasks = [task(1, { due }), task(2, { due, status: 'done' })];
  const { $ } = await board(t, () => reply({ tasks }), new Date(2026, 0, 3).getTime());
  assert.match($('[data-id="1"]').textContent, /Overdue/);
  assert.doesNotMatch($('[data-id="2"]').textContent, /Overdue/);
});

test('F35 | opposite moves cannot compete while one is saving', async t => {
  let finish;
  let requests = 0;
  const { $ } = await board(t, (url, opts) => {
    if (!opts.method) return reply({ tasks: [task(1, { status: 'doing' })] });
    requests++;
    return new Promise(resolve => { finish = resolve; });
  });
  $('[data-action=back]').click();
  $('[data-action=forward]').click();
  assert.equal(requests, 1);
  finish(reply({ task: task(1) }));
  await tick();
  assert.ok($('[data-list=todo] .card'));
  assert.match($('.toast').textContent, /To do/);
});

test('F40 | a missing task disappears after a second tab deletes it', async t => {
  const { $ } = await board(t, (url, opts) => opts.method ?
    { ok: false, status: 404, json: async () => ({ error: 'Task not found' }) } :
    reply({ tasks: [task(1)] }));
  $('[data-action=delete]').click();
  await tick();
  assert.equal($('.card'), null);
  assert.equal($('[data-count=todo]').textContent, '0');
});

test('F42 | a reassigned task leaves the filtered view after a move', async t => {
  let moved = false;
  const { $, search } = await board(t, (url, opts) => {
    if (opts.method) {
      moved = true;
      return reply({ task: task(1, { status: 'doing', assignee: 'Omar' }) });
    }
    return reply({ tasks: moved ? [] : [task(1, { assignee: 'Ravi' })] });
  });
  search('Ravi');
  await tick();
  $('[data-action=forward]').click();
  await tick();
  assert.equal($('.card'), null);
});

test('F44 | the desktop composer allocates space for the full date', t => {
  const { $, computed } = styled(t);
  const panel = computed($('.composer'));
  // jsdom does not resolve the variable in the 1px border shorthand.
  const border = parseFloat(panel.borderLeftWidth || '1');
  const inner = parseFloat(panel.flexBasis) - 2 * (parseFloat(panel.paddingLeft) + border);
  const width = inner - parseFloat(computed($('.pair')).gap);
  const due = parseFloat(computed($('.pair label:last-child')).flexGrow);
  const priority = parseFloat(computed($('.pair label')).flexGrow);
  assert.ok(width * due / (due + priority) >= 150);
});

test('F45 | the date input uses the same four-digit year range as the API', async t => {
  const { $ } = await board(t, () => reply({ tasks: [] }));
  const field = $('[type=date]');
  assert.equal(field.min, '0001-01-01');
  assert.equal(field.max, '9999-12-31');
  for (const value of ['', '0001-01-01', '9999-12-31', '10000-01-01']) {
    field.value = value;
    assert.equal(field.checkValidity(), value !== '10000-01-01');
  }
});
