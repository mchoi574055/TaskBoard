const path = require('path');
const fs = require('fs');
const express = require('express');
const sqlite3 = require('sqlite3').verbose();

const app = express();
const PORT = process.env.PORT || 3000;
const DB_FILE = process.env.DB_FILE || path.join(__dirname, 'taskboard.db');

// Ensure the parent directory for the database file exists (prevents SQLITE_CANTOPEN)
try {
  fs.mkdirSync(path.dirname(DB_FILE), { recursive: true });
} catch (e) {
  console.warn('Could not ensure DB directory exists:', e.message);
}

// Ensure DB exists and schema is created
const db = new sqlite3.Database(DB_FILE);
db.serialize(() => {
  db.run(
    'CREATE TABLE IF NOT EXISTS board (id INTEGER PRIMARY KEY CHECK (id = 1), data TEXT NOT NULL)'
  );
  db.get('SELECT COUNT(*) as count FROM board', (err, row) => {
    if (err) {
      console.error('DB init error:', err);
      return;
    }
    if ((row && row.count) === 0) {
      // Seed with the HTML's seed JSON by reading the file and extracting <script id="seed"> content
      const htmlPath = path.join(__dirname, 'team_request_board_working_logo_advanced.html');
      let seedJson = '{}';
      try {
        const html = fs.readFileSync(htmlPath, 'utf8');
        const m = html.match(/<script id="seed" type="application\/json">([\s\S]*?)<\/script>/);
        if (m && m[1]) seedJson = m[1].trim();
      } catch (e) {
        console.warn('Could not read seed from HTML, using empty board. Error:', e.message);
      }
      db.run('INSERT INTO board (id, data) VALUES (1, ?)', [seedJson]);
    }
  });
});

app.use(express.json({ limit: '2mb' }));

// Serve static files (the HTML)
app.use(express.static(__dirname));

// Root: serve the board page
app.get('/', (req, res) => {
  res.sendFile(path.join(__dirname, 'team_request_board_working_logo_advanced.html'));
});

// API: get board
app.get('/api/board', (req, res) => {
  db.get('SELECT data FROM board WHERE id = 1', (err, row) => {
    if (err) return res.status(500).json({ error: 'database error' });
    if (!row) return res.status(404).json({ error: 'board not found' });
    try {
      return res.json(JSON.parse(row.data));
    } catch (e) {
      return res.status(500).json({ error: 'invalid data in db' });
    }
  });
});

// API: update board
app.post('/api/board', (req, res) => {
  const payload = req.body;
  if (!payload || typeof payload !== 'object') {
    return res.status(400).json({ error: 'invalid payload' });
  }
  let dataStr;
  try {
    dataStr = JSON.stringify(payload);
  } catch (e) {
    return res.status(400).json({ error: 'payload must be JSON-serializable' });
  }
  db.run('UPDATE board SET data = ? WHERE id = 1', [dataStr], function (err) {
    if (err) return res.status(500).json({ error: 'database error' });
    return res.json({ ok: true });
  });
});

app.listen(PORT, () => {
  console.log(`TaskBoard server running on http://localhost:${PORT}`);
});


