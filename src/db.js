const fs = require('fs/promises');
const path = require('path');
const { randomUUID } = require('crypto');

const DATA_FILE = path.resolve(process.env.DATA_FILE || path.join(__dirname, '..', 'data', 'tasks.json'));
const SEED_FILE = path.join(__dirname, '..', 'data', 'seed.json');
if (DATA_FILE === SEED_FILE) throw new Error('Choose a task file other than the seed.');

// F36, F37, starter 7–13
// async function init() {
//   try {
//     await fs.access(DATA_FILE);
//   } catch {
//     await fs.copyFile(SEED_FILE, DATA_FILE);
//   }
// }
// Only a missing file needs a seed. Never replace another launch's board.
async function init() {
  try {
    await fs.access(DATA_FILE);
  } catch (err) {
    if (err.code !== 'ENOENT') throw err;
    await installSeed(false);
  }
  await readAll();
}

async function installSeed(replace) {
  const temp = DATA_FILE + '.' + randomUUID() + '.tmp';
  try {
    await fs.copyFile(SEED_FILE, temp);
    if (replace) {
      await fs.rename(temp, DATA_FILE);
    } else {
      // A hard link publishes the complete file only if the name is still free.
      try { await fs.link(temp, DATA_FILE); }
      catch (err) { if (err.code !== 'EEXIST') throw err; }
    }
  } finally {
    await fs.rm(temp, { force: true });
  }
}

// F30, package.json line 9 used a fixed destination.
// require('fs').copyFileSync('data/seed.json','data/tasks.json')
async function reset() {
  await installSeed(true);
}

function validRecord(t) {
  return t && Number.isSafeInteger(t.id) && t.id > 0 &&
    typeof t.title === 'string' && t.title.trim().length > 0 &&
    ['todo', 'doing', 'done'].includes(t.status) &&
    ['low', 'normal', 'high'].includes(t.priority) &&
    (t.assignee == null || typeof t.assignee === 'string') &&
    (t.due == null || isCalendarDate(t.due)) &&
    typeof t.createdAt === 'string' && Number.isFinite(Date.parse(t.createdAt)) &&
    (t.updatedAt == null || (typeof t.updatedAt === 'string' && Number.isFinite(Date.parse(t.updatedAt))));
}

// FIX F10  Use the same calendar rule for requests and records on disk.
function isCalendarDate(value) {
  if (typeof value !== 'string' || value.startsWith('0000')) return false;
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  const date = new Date(value + 'T00:00:00Z');
  return Number.isFinite(date.getTime()) && date.toISOString().slice(0, 10) === value;
}

async function readAll() {
  const raw = await fs.readFile(DATA_FILE, 'utf8');
  // F38, starter 17
  // return JSON.parse(raw);
  // Check the data before reporting readiness or applying edits.
  const tasks = JSON.parse(raw);
  if (!Array.isArray(tasks) || !tasks.every(validRecord) ||
      new Set(tasks.map(t => t.id)).size !== tasks.length) {
    throw new Error('The task file must contain valid tasks with distinct IDs.');
  }
  return tasks;
}

// BUG F08 (starter 20–22)
// async function writeAll(tasks) {
//   await fs.writeFile(DATA_FILE, JSON.stringify(tasks, null, 2));
// }
// FIX F08 and F22  Close a complete temporary file before replacing the board.
async function writeAll(tasks) {
  const temp = DATA_FILE + '.' + randomUUID() + '.tmp';
  try {
    const file = await fs.open(temp, 'wx');
    try {
      await file.writeFile(JSON.stringify(tasks, null, 2));
      await file.sync();
    } finally {
      await file.close();
    }
    await fs.rename(temp, DATA_FILE);
  } catch (err) {
    await fs.rm(temp, { force: true }).catch(() => {});
    throw err;
  }
}

// BUG F08 (starter 24–29)
// async function mutate(fn) {
//   const tasks = await readAll();
//   const result = await fn(tasks);
//   await writeAll(tasks);
//   return result;
// }
// FIX F08  Queue the read and the write together to avoid losing edits.
let pending = Promise.resolve();
function mutate(fn) {
  const edit = pending.then(async () => {
    const tasks = await readAll();
    const before = JSON.stringify(tasks);
    const result = await fn(tasks);
    // F31  A missing task, retry or unchanged edit must leave the file alone.
    if (JSON.stringify(tasks) !== before) await writeAll(tasks);
    return result;
  });
  pending = edit.catch(() => {});
  return edit;
}

module.exports = { init, readAll, mutate, reset, isCalendarDate };
