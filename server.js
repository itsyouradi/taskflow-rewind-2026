const path = require('path');
const express = require('express');
const db = require('./src/db');

const app = express();
const PORT = Number(process.env.PORT) || 4102;

app.disable('x-powered-by');
app.use(express.static(path.join(__dirname, 'public')));
// BUG F04 (starter 10–11)
// app.use('/api/tasks', require('./src/routes/tasks'));
// app.use(express.json({ limit: '20kb' }));
// FIX F04  Parse the body before the routes check req.body.
app.use(express.json({ limit: '20kb' }));
app.use('/api/tasks', require('./src/routes/tasks'));

// F38, starter 13
// app.get('/api/health', (req, res) => res.json({ ok: true }));
app.get('/api/health', async (req, res) => {
  try {
    await db.readAll();
    res.json({ ok: true });
  } catch {
    res.status(503).json({ ok: false });
  }
});

app.use((err, req, res, next) => {
  console.error('[error]', err);
  res.status(err.status || 500).json({ error: err.expose ? err.message : 'Internal error' });
});

// F38, starter 20–22
// db.init().then(() => {
//   app.listen(PORT, () => console.log(`TaskFlow listening on http://localhost:${PORT}`));
// });
function startupError(err) {
  if (err.code === 'EADDRINUSE') {
    console.error('Port ' + PORT + ' is in use. Stop the other server or set PORT to a free port.');
  } else {
    console.error('TaskFlow could not start. Check the board file.', err.message);
  }
  process.exitCode = 1;
}

db.init().then(() => {
  const server = app.listen(PORT, () => console.log('TaskFlow listening on http://localhost:' + PORT));
  server.on('error', startupError);
}).catch(startupError);
