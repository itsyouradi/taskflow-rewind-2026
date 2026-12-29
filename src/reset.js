const db = require('./db');
db.reset().then(() => console.log('Board reset to the starter tasks.')).catch(err => {
  console.error('Reset failed.', err.message);
  process.exitCode = 1;
});
