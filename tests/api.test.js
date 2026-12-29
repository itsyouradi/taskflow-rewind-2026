const { test, before, beforeEach, after } = require('node:test');
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const { once } = require('node:events');
const { mkdtemp, rm, copyFile } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const net = require('node:net');

let dir, server, base;

// Exercise the real entry point, on a free port and a disposable copy of the seed.
async function start() {
  const probe = net.createServer().listen(0, '127.0.0.1');
  await once(probe, 'listening');
  const { port } = probe.address();
  await new Promise(resolve => probe.close(resolve));
  base = 'http://127.0.0.1:' + port;
  server = spawn(process.execPath, ['server.js'], {
    cwd: path.join(__dirname, '..'),
    env: { ...process.env, PORT: String(port), DATA_FILE: path.join(dir, 'tasks.json') },
  });
  let errors = '';
  server.stderr.on('data', chunk => { errors += chunk; });
  await new Promise((resolve, reject) => {
    const timeout = setTimeout(() => reject(new Error('Server startup timed out')), 10000);
    server.once('error', reject);
    server.once('exit', () => { clearTimeout(timeout); reject(new Error(errors || 'Server exited')); });
    server.stdout.once('data', () => { clearTimeout(timeout); resolve(); });
  });
}

async function stop() {
  if (server && server.exitCode === null && server.signalCode === null) {
    const exited = once(server, 'exit');
    server.kill();
    await exited;
  }
}

before(async () => {
  dir = await mkdtemp(path.join(tmpdir(), 'taskflow-api-'));
  await start();
});
// Each test starts from the same seed, even when run on its own.
beforeEach(async () => {
  await copyFile(path.join(__dirname, '../data/seed.json'), path.join(dir, 'tasks.json'));
});

after(async () => {
  await stop();
  if (dir) await rm(dir, { recursive: true, force: true });
});

async function request(method, suffix = '', body, headers = {}) {
  const response = await fetch(base + '/api/tasks' + suffix, {
    method, headers: { 'Content-Type': 'application/json', ...headers }, body: JSON.stringify(body),
  });
  return { status: response.status, ...await response.json().catch(() => ({})) };
}

test('F04 | JSON creates preserve fields and reject blank titles', async () => {
  const data = { title: '  Prepare demo  ', priority: 'high', assignee: 'Lee', due: '2028-02-29' };
  const result = await request('POST', '', data);
  assert.equal(result.status, 201, result.error);
  assert.equal(result.task.title, 'Prepare demo');
  assert.equal(result.task.status, 'todo');
  for (const key of ['assignee', 'priority', 'due']) assert.equal(result.task[key], data[key]);
  assert.equal((await request('POST', '', { title: '  ' })).status, 400);
});

test('F05 | PATCH at the client URL moves both ways and persists after restart', async () => {
  const task = (await request('GET')).tasks.find(t => t.status === 'todo');
  const url = '/' + task.id;
  const moved = await request('PATCH', url, { status: 'doing' });
  assert.equal(moved.status, 200);
  assert.equal(moved.task.status, 'doing');
  await stop();
  await start();
  const saved = (await request('GET')).tasks.find(t => t.id === task.id);
  assert.equal(saved.status, 'doing');
  assert.equal(saved.title, task.title);
  assert.equal((await request('PATCH', url, { status: 'todo' })).task.status, 'todo');
  assert.equal((await request('PATCH', url, { status: 'invalid' })).status, 400);
});

test('F07 | deleting a non-final row then creating keeps all live IDs unique', async () => {
  const first = await request('POST', '', { title: 'First new task' });
  assert.equal(first.task.id, 26);
  const before = (await request('GET')).tasks;
  const removed = before[0].id;
  assert.equal((await request('DELETE', '/' + removed)).status, 204);
  assert.equal((await request('DELETE', '/' + removed)).status, 404);
  const created = await request('POST', '', { title: 'Replacement' });
  assert.equal(created.status, 201, created.error);
  const ids = (await request('GET')).tasks.map(t => t.id);
  assert.equal(ids.length, before.length);
  assert.equal(new Set(ids).size, ids.length);
  assert.ok(!ids.includes(removed));
  assert.ok(ids.includes(created.task.id));
});

test('F10 | validate real calendar dates, including leap days and null', async () => {
  const create = due => request('POST', '', { title: 'Calendar check', due });
  for (const due of ['2027-02-29', '2026-04-31', '2026-13-01', ['2026-12-03']]) {
    assert.equal((await create(due)).status, 400);
  }
  for (const value of ['0001-01-01', '9999-12-31']) assert.equal((await create(value)).status, 201);
  for (const value of ['0000-01-01', '10000-01-01']) assert.equal((await create(value)).status, 400);
  const result = await create('2028-02-29');
  assert.equal(result.status, 201);
  const url = '/' + result.task.id;
  assert.equal((await request('PATCH', url, { due: '2026-00-10' })).status, 400);
  assert.equal((await request('PATCH', url, { due: null })).task.due, null);
});

const fs = require('node:fs/promises');
const boardFile = () => path.join(dir, 'tasks.json');
const readBoard = () => fs.readFile(boardFile(), 'utf8');

test('F21 | reject object names and array dates on both create and edit', async () => {
  const original = await readBoard();
  for (const fields of [{ assignee: { name: 'Sam' } }, { due: ['2028-02-29'] }]) {
    assert.equal((await request('POST', '', { title: 'Test', ...fields })).status, 400);
    assert.equal((await request('PATCH', '/1', fields)).status, 400);
  }
  assert.equal(await readBoard(), original);
  assert.equal((await request('PATCH', '/1', { assignee: null })).task.assignee, null);
});

test('F23 | empty, unknown and identical edits leave timestamps alone', async () => {
  const original = await readBoard();
  const item = JSON.parse(original)[0];
  for (const fields of [{}, { unknown: true }]) {
    assert.equal((await request('PATCH', '/1', fields)).status, 400);
  }
  assert.equal((await request('PATCH', '/1', { title: item.title })).status, 200);
  assert.equal(await readBoard(), original);
  assert.ok((await request('PATCH', '/1', { status: 'doing' })).task.updatedAt);
});

test('F31 | a missing task returns 404 without replacing the file', async () => {
  for (const method of ['DELETE', 'PATCH']) {
    const old = await fs.stat(boardFile());
    assert.equal((await request(method, '/9999', { status: 'done' })).status, 404);
    const current = await fs.stat(boardFile());
    assert.equal(current.ino, old.ino);
    assert.equal(current.mtimeMs, old.mtimeMs);
  }
});

test('F32 | reject a split emoji and keep a complete one at the limit', async () => {
  const name = 'A'.repeat(38) + '😀';
  const create = assignee => request('POST', '', { title: 'Demo', assignee });
  assert.equal((await create('A' + name)).status, 400);
  assert.equal((await create(name.slice(0, 39))).status, 400);
  assert.equal((await create(name)).task.assignee, name);
});

async function searchFor(query) {
  return (await request('GET', '?q=' + encodeURIComponent(query))).tasks.map(t => t.id);
}

test('F33 | equivalent accented names and titles match', async () => {
  const a = await request('POST', '', { title: 'Café', assignee: 'Jose\u0301' });
  for (const word of ['Café', 'José']) {
    for (const form of ['NFC', 'NFD']) {
      assert.deepEqual(await searchFor(word.normalize(form)), [a.task.id]);
    }
  }
});

test('F39 | a retry returns the saved task even after restart', async () => {
  const data = { title: 'Retry demo' };
  const headers = { 'Idempotency-Key': 'request-a' };
  const first = await request('POST', '', data, headers);
  assert.equal(first.status, 201);
  await stop();
  await start();
  const retry = await request('POST', '', data, headers);
  assert.equal(retry.status, 200);
  assert.deepEqual(retry.task, first.task);
  assert.equal((await request('POST', '', { title: 'Different' }, headers)).status, 400);
  const separate = await request('POST', '', data, { 'Idempotency-Key': 'request-b' });
  assert.notEqual(first.task.id, separate.task.id);
  assert.deepEqual(await searchFor('Retry demo'), [first.task.id, separate.task.id]);
});

test('F41 | a stale move or deletion cannot undo the other tab’s edit', async () => {
  const earlier = (await request('GET')).tasks.find(t => t.id === 2);
  const headers = { 'If-Match': JSON.stringify(earlier.version || earlier.createdAt) };
  assert.equal((await request('PATCH', '/2', { status: 'done' }, headers)).status, 200);
  assert.equal((await request('PATCH', '/2', { status: 'todo' }, headers)).status, 412);
  assert.equal((await request('DELETE', '/2', undefined, headers)).status, 412);
  assert.equal((await request('GET')).tasks.find(t => t.id === 2).status, 'done');
});

test('F43 | search ignores extra spaces and tabs in titles and names', async () => {
  const a = await request('POST', '', { title: 'Plan    review', assignee: 'Ava\tRao' });
  for (const text of ['Plan review', 'Plan\t review', 'Ava Rao', 'Ava   Rao']) {
    assert.deepEqual(await searchFor(text), [a.task.id]);
  }
});
