export const seed = [{"id":1,"title":"Review login rate limits","status":"todo","priority":"low","assignee":"Ravi","due":"2027-01-05","createdAt":"2026-12-01T10:00:00.000Z"},{"id":2,"title":"Draft Q1 roadmap","status":"doing","priority":"normal","assignee":"Mei","due":null,"createdAt":"2026-12-02T10:00:00.000Z"},{"id":3,"title":"Fix flaky checkout test","status":"done","priority":"high","assignee":"Sam","due":null,"createdAt":"2026-12-03T10:00:00.000Z"},{"id":4,"title":"Release notes for 1.3","status":"todo","priority":"low","assignee":"Dana","due":null,"createdAt":"2026-12-04T10:00:00.000Z"},{"id":5,"title":"Rotate staging API keys","status":"doing","priority":"normal","assignee":"Omar","due":"2027-01-09","createdAt":"2026-12-05T10:00:00.000Z"},{"id":6,"title":"Design empty states","status":"done","priority":"high","assignee":null,"due":"2026-12-15","createdAt":"2026-12-06T10:00:00.000Z"},{"id":8,"title":"Migrate cron jobs","status":"todo","priority":"low","assignee":"Ravi","due":null,"createdAt":"2026-12-07T10:00:00.000Z"},{"id":9,"title":"Refresh onboarding copy","status":"doing","priority":"normal","assignee":"Mei","due":null,"createdAt":"2026-12-08T10:00:00.000Z"},{"id":10,"title":"Audit S3 bucket policies","status":"done","priority":"high","assignee":"Sam","due":"2027-01-13","createdAt":"2026-12-09T10:00:00.000Z"},{"id":11,"title":"Write runbook for paging","status":"todo","priority":"low","assignee":"Dana","due":null,"createdAt":"2026-12-10T10:00:00.000Z"},{"id":12,"title":"Reduce bundle size","status":"doing","priority":"normal","assignee":"Omar","due":"2026-12-11","createdAt":"2026-12-11T10:00:00.000Z"},{"id":13,"title":"Replace legacy date picker","status":"done","priority":"high","assignee":null,"due":null,"createdAt":"2026-12-12T10:00:00.000Z"},{"id":14,"title":"Retro: incident 4471","status":"todo","priority":"low","assignee":"Ravi","due":"2027-01-17","createdAt":"2026-12-13T10:00:00.000Z"},{"id":15,"title":"Review vendor contract","status":"doing","priority":"normal","assignee":"Mei","due":null,"createdAt":"2026-12-14T10:00:00.000Z"},{"id":16,"title":"Add CSV export to reports","status":"done","priority":"high","assignee":"Sam","due":null,"createdAt":"2026-12-15T10:00:00.000Z"},{"id":17,"title":"Tune Postgres autovacuum","status":"todo","priority":"low","assignee":"Dana","due":"2026-12-16","createdAt":"2026-12-16T10:00:00.000Z"},{"id":18,"title":"Accessibility pass on forms","status":"doing","priority":"normal","assignee":"Omar","due":"2027-01-21","createdAt":"2026-12-17T10:00:00.000Z"},{"id":19,"title":"Revise pricing page","status":"done","priority":"high","assignee":null,"due":null,"createdAt":"2026-12-18T10:00:00.000Z"},{"id":20,"title":"Reproduce Safari crash","status":"todo","priority":"low","assignee":"Ravi","due":null,"createdAt":"2026-12-19T10:00:00.000Z"},{"id":21,"title":"Update dependency report","status":"doing","priority":"normal","assignee":"Mei","due":null,"createdAt":"2026-12-20T10:00:00.000Z"},{"id":22,"title":"Remove dead feature flags","status":"done","priority":"high","assignee":"Sam","due":"2027-01-25","createdAt":"2026-12-21T10:00:00.000Z"},{"id":23,"title":"Plan design review","status":"todo","priority":"low","assignee":"Dana","due":null,"createdAt":"2026-12-22T10:00:00.000Z"},{"id":24,"title":"Clean up error logs","status":"doing","priority":"normal","assignee":"Omar","due":null,"createdAt":"2026-12-23T10:00:00.000Z"},{"id":25,"title":"Prepare demo dataset","status":"done","priority":"high","assignee":null,"due":null,"createdAt":"2026-12-24T10:00:00.000Z"}];
export function register(require, module) {
const { randomUUID } = require('crypto');
const express = require('express');
const db = require('../db');

const router = express.Router();
const STATUSES = ['todo', 'doing', 'done'];
const PRIORITIES = ['low', 'normal', 'high'];
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

function badRequest(message) {
  const err = new Error(message);
  err.status = 400;
  err.expose = true;
  return err;
}

// F33, F43  Search the text as it appears on the card.
function searchText(value) {
  return String(value || '').normalize('NFC').trim().replace(/\s+/gu, ' ').toLowerCase();
}

// Keep the retry key and original request out of the public task.
function publicTask({ retry, ...task }) {
  return task;
}

// F41  A view that supplied a version may change only that version.
function checkVersion(req, task) {
  const expected = req.get('If-Match');
  if (expected && expected !== JSON.stringify(task.version || task.createdAt)) {
    const err = new Error('Task changed in another tab. Review the updated board.');
    err.status = 412;
    err.expose = true;
    throw err;
  }
}

function validate(input, partial = false) {
  if (!input || typeof input !== 'object' || Array.isArray(input)) throw badRequest('Expected task fields');
  const out = {};
  if (!partial || 'title' in input) {
    const title = typeof input.title === 'string' ? input.title.trim() : '';
    if (!title || title.length > 120) throw badRequest('Title required (max 120 characters)');
    out.title = title;
  }
  // F21, F32, starter 23
  // if ('assignee' in input) out.assignee = String(input.assignee || '').trim().slice(0, 40) || null;
  // Reject invalid names instead of saving part of a character.
  if ('assignee' in input) {
    const name = input.assignee;
    if (name !== null && (typeof name !== 'string' || name.length > 40 || /[\uD800-\uDFFF]/u.test(name))) {
      throw badRequest('Assignee must be text up to 40 characters or null');
    }
    out.assignee = name?.trim() || null;
  }
  if ('priority' in input) {
    if (!PRIORITIES.includes(input.priority)) throw badRequest('Unknown priority');
    out.priority = input.priority;
  }
  if ('status' in input) {
    if (!STATUSES.includes(input.status)) throw badRequest('Unknown status');
    out.status = input.status;
  }
  if ('due' in input) {
    // BUG F10 (starter 33)
    // if (input.due !== null && !/^\d{4}-\d{2}-\d{2}$/.test(input.due)) throw badRequest('Due date must be YYYY-MM-DD');
    // FIX F10  A date can match YYYY-MM-DD and still be invalid.
    if (input.due !== null && !db.isCalendarDate(input.due)) {
      throw badRequest('Due date must be a valid YYYY-MM-DD');
    }
    out.due = input.due;
  }
  // F23, starter 36
  // return out;
  if (partial && Object.keys(out).length === 0) throw badRequest('Provide at least one task field');
  return out;
}

router.get('/', async (req, res, next) => {
  try {
    // F33, F43, starter 41
    // const q = String(req.query.q || '').trim().toLowerCase();
    const q = searchText(req.query.q);
    let tasks = await db.readAll();
    if (q) {
      // The starter delays short queries to simulate slow searches.
      await sleep(Math.max(80, Math.round(1500 / q.length)));
      // F33, F43, starter 46
      // tasks = tasks.filter((t) => t.title.toLowerCase().includes(q) || (t.assignee || '').toLowerCase().includes(q));
      tasks = tasks.filter(t => searchText(t.title).includes(q) || searchText(t.assignee).includes(q));
    }
    res.json({ tasks: tasks.map(publicTask), query: q });
  } catch (err) { next(err); }
});

router.post('/', async (req, res, next) => {
  try {
    const fields = validate(req.body || {});
    // F39, starter 55–56
    // const task = await db.mutate((tasks) => {
    //   const created = {
    // Check the retry key inside the same queue as the save.
    const key = req.get('Idempotency-Key');
    if (key !== undefined && !/^[a-zA-Z0-9_-]{1,100}$/.test(key)) throw badRequest('Invalid request ID');
    let repeated = false;
    const task = await db.mutate((tasks) => {
      if (key) {
        const saved = tasks.find(t => t.retry?.key === key);
        if (saved) {
          if (saved.retry.fields !== JSON.stringify(fields)) throw badRequest('Request ID already used for a different task');
          repeated = true;
          return saved;
        }
      }
      const created = {
        // BUG F07 (starter 57)
        // id: tasks.length + 1,
        // FIX F07  The seed has 24 rows and already uses ID 25.
        id: tasks.reduce((max, task) => Math.max(max, task.id), 0) + 1,
        status: 'todo',
        priority: 'normal',
        assignee: null,
        due: null,
        ...fields,
        version: randomUUID(),
        ...(key ? { retry: { key, fields: JSON.stringify(fields) } } : {}),
        createdAt: new Date().toISOString(),
      };
      tasks.push(created);
      return created;
    });
    // F39, starter 68
    // res.status(201).json({ task });
    res.status(repeated ? 200 : 201).json({ task: publicTask(task) });
  } catch (err) { next(err); }
});

// BUG F05 (starter 72)
// router.patch('/task/:id', async (req, res, next) => {
// FIX F05  The router already supplies /api/tasks.
router.patch('/:id', async (req, res, next) => {
  try {
    const changes = validate(req.body || {}, true);
    const id = Number(req.params.id);
    const task = await db.mutate((tasks) => {
      const found = tasks.find((t) => t.id === id);
      // F23, F41, starter 78
      // if (found) Object.assign(found, changes, { updatedAt: new Date().toISOString() });
      if (!found) return null;
      checkVersion(req, found);
      if (Object.keys(changes).some(k => changes[k] !== found[k])) {
        Object.assign(found, changes, { updatedAt: new Date().toISOString(), version: randomUUID() });
      }
      return found;
    });
    if (!task) return res.status(404).json({ error: 'Task not found' });
    res.json({ task: publicTask(task) });
  } catch (err) { next(err); }
});

router.delete('/:id', async (req, res, next) => {
  try {
    const id = Number(req.params.id);
    const removed = await db.mutate((tasks) => {
      const index = tasks.findIndex((t) => t.id === id);
      // F41, starter 91
      // return index === -1 ? null : tasks.splice(index, 1)[0];
      if (index < 0) return null;
      checkVersion(req, tasks[index]);
      return tasks.splice(index, 1)[0];
    });
    if (!removed) return res.status(404).json({ error: 'Task not found' });
    res.status(204).end();
  } catch (err) { next(err); }
});

module.exports = router;

}
