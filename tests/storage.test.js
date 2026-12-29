const { test } = require('node:test');
const assert = require('node:assert/strict');
const { mkdtemp, rm } = require('node:fs/promises');
const { tmpdir } = require('node:os');
const path = require('node:path');
const { setTimeout: pause } = require('node:timers/promises');

test('F08 | overlapping edits both survive, even after a rejected mutation', async t => {
  const dir = await mkdtemp(path.join(tmpdir(), 'taskflow-store-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  process.env.DATA_FILE = path.join(dir, 'tasks.json');
  const db = require('../src/db');
  await db.init();
  await assert.rejects(db.mutate(() => { throw new Error('cancel'); }), /cancel/);
  await Promise.all([
    db.mutate(async tasks => { await pause(60); tasks[0].title = 'Slow edit'; }),
    db.mutate(tasks => { tasks[1].title = 'Fast edit'; }),
  ]);
  const tasks = await db.readAll();
  assert.equal(tasks[0].title, 'Slow edit');
  assert.equal(tasks[1].title, 'Fast edit');
});

const fs = require('node:fs/promises');
const { execFileSync } = require('node:child_process');

async function scratch(t) {
  const dir = await mkdtemp(path.join(tmpdir(), 'taskflow-case-'));
  t.after(() => rm(dir, { recursive: true, force: true }));
  const file = path.join(dir, 'board.json');
  const previous = process.env.DATA_FILE;
  process.env.DATA_FILE = file;
  delete require.cache[require.resolve('../src/db')];
  const db = require('../src/db');
  t.after(() => {
    if (previous === undefined) delete process.env.DATA_FILE;
    else process.env.DATA_FILE = previous;
  });
  return { db, dir, file };
}

test('F22 | an interrupted write preserves the previous board on restart', async t => {
  const { db, file, dir } = await scratch(t);
  await db.init();
  const before = await fs.readFile(file);
  const open = fs.open;
  const write = fs.writeFile;
  const interrupt = async (target, data) => {
    await write(target, data.slice(0, 60));
    throw new Error('Simulated interruption');
  };
  // Exercise both the original direct write and the replacement file handle.
  fs.writeFile = interrupt;
  fs.open = async (...args) => {
    const handle = await open(...args);
    handle.writeFile = data => interrupt(handle, data);
    return handle;
  };
  try {
    await assert.rejects(db.mutate(tasks => tasks.pop()), /interruption/);
  } finally {
    fs.open = open;
    fs.writeFile = write;
  }
  await db.init();
  assert.deepEqual(await fs.readFile(file), before);
  assert.deepEqual(await fs.readdir(dir), ['board.json']);
});

test('F30 | reset touches only the selected board', async t => {
  const { dir, file } = await scratch(t);
  const root = path.join(__dirname, '..');
  // Run even the old reset command inside a private copy of the project.
  await fs.mkdir(path.join(dir, 'data'));
  await fs.cp(path.join(root, 'src'), path.join(dir, 'src'), { recursive: true });
  for (const name of ['package.json', 'data/seed.json']) {
    await fs.copyFile(path.join(root, name), path.join(dir, name));
  }
  const defaultFile = path.join(dir, 'data/tasks.json');
  await fs.writeFile(defaultFile, '[]');
  await fs.writeFile(file, '[]');
  const run = dataFile => execFileSync(process.platform === 'win32' ? 'npm.cmd' : 'npm',
    ['run', 'reset', '--silent'], { cwd: dir, env: { ...process.env, DATA_FILE: dataFile }, shell: process.platform === 'win32' });
  const seed = await fs.readFile(path.join(dir, 'data/seed.json'));
  run(file);
  assert.deepEqual(await fs.readFile(file), seed);
  assert.equal(await fs.readFile(defaultFile, 'utf8'), '[]');
  await fs.writeFile(file, '[]');
  run('');
  assert.deepEqual(await fs.readFile(defaultFile), seed);
  assert.equal(await fs.readFile(file, 'utf8'), '[]');
});

test('F36 | temporary startup errors preserve existing edits', async t => {
  const { db, file } = await scratch(t);
  await db.init();
  await db.mutate(tasks => tasks.shift());
  const before = await fs.readFile(file);
  const access = fs.access;
  fs.access = async () => { throw Object.assign(new Error('Read error'), { code: 'EIO' }); };
  try {
    await assert.rejects(db.init(), { code: 'EIO' });
  } finally {
    fs.access = access;
  }
  assert.deepEqual(await fs.readFile(file), before);
});

test('F37 | a delayed second launch cannot overwrite a confirmed deletion', async t => {
  const { db } = await scratch(t);
  const copy = fs.copyFile;
  let release, signal;
  const resume = new Promise(resolve => { release = resolve; });
  const copying = new Promise(resolve => { signal = resolve; });
  let first = true;
  fs.copyFile = async (...args) => {
    if (first) {
      first = false;
      signal();
      await resume;
    }
    return copy(...args);
  };
  const slow = db.init();
  try {
    await copying;
    await db.init();
    await db.mutate(tasks => tasks.shift());
  } finally {
    fs.copyFile = copy;
    release();
    await slow;
  }
  await db.init();
  assert.equal((await db.readAll()).length, 23);
  assert.ok(!(await db.readAll()).some(task => task.id === 1));
});

test('F38 | startup refuses malformed boards and leaves them intact', async t => {
  const { db, file } = await scratch(t);
  for (const data of ['[{"id":1,', '{}', '[{}]', '[null]']) {
    await fs.writeFile(file, data);
    await assert.rejects(db.init());
    assert.equal(await fs.readFile(file, 'utf8'), data);
  }
  await fs.writeFile(file, '[]');
  await db.init();
  assert.deepEqual(await db.readAll(), []);
});
