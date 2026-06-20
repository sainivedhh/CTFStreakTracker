const express = require('express');
const path = require('path');
const { exec } = require('child_process');
const db = require('./db');
const svgGenerator = require('./svg-generator');

const app = express();
app.use(express.json());
app.use(express.static(path.join(__dirname, '../public')));
app.use('/.ctf-tracker', express.static(path.join(process.cwd(), '.ctf-tracker')));

// Enable CORS for Chrome Extension support
app.use((req, res, next) => {
  res.header('Access-Control-Allow-Origin', '*');
  res.header('Access-Control-Allow-Headers', 'Origin, X-Requested-With, Content-Type, Accept');
  res.header('Access-Control-Allow-Methods', 'GET, POST, OPTIONS, PUT, DELETE');
  if (req.method === 'OPTIONS') {
    return res.sendStatus(200);
  }
  next();
});

// API Endpoint: Heartbeat streaming from the browser extension
app.post('/api/heartbeat', (req, res) => {
  try {
    const { platform, notes } = req.body;
    if (!platform) {
      return res.status(400).json({ error: 'Platform is required' });
    }

    const result = db.updateHeartbeatTimer(platform, notes);
    svgGenerator.generateAllWidgets(); // Re-generate widgets

    res.json({ success: true, status: result });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API Endpoint: Get configuration, history, active timer, and computed stats
app.get('/api/stats', (req, res) => {
  try {
    const config = db.getConfig();
    const history = db.getHistory();
    const activeTimer = db.getActiveTimer();
    const stats = svgGenerator.calculateStats(history, config);

    res.json({
      config,
      stats,
      history,
      activeTimer
    });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API Endpoint: Update configuration
app.post('/api/config', (req, res) => {
  try {
    const { username, targetDailyMinutes, timezone } = req.body;
    const currentConfig = db.getConfig();

    if (username !== undefined) currentConfig.username = username;
    if (targetDailyMinutes !== undefined) currentConfig.targetDailyMinutes = parseInt(targetDailyMinutes, 10);
    if (timezone !== undefined) currentConfig.timezone = timezone;

    db.saveConfig(currentConfig);
    svgGenerator.generateAllWidgets(); // Re-generate SVGs with new config (e.g. timezone)

    res.json({ success: true, config: currentConfig });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API Endpoint: Start active timer
app.post('/api/start', (req, res) => {
  try {
    const { platform } = req.body;
    if (!platform) {
      return res.status(400).json({ error: 'Platform is required' });
    }
    const timer = db.startTimer(platform);
    res.json({ success: true, timer });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// API Endpoint: Stop active timer
app.post('/api/stop', (req, res) => {
  try {
    const { notes } = req.body;
    const log = db.stopTimer(notes);
    const stats = svgGenerator.generateAllWidgets(); // Re-generate widgets
    res.json({ success: true, log, stats });
  } catch (error) {
    res.status(400).json({ error: error.message });
  }
});

// API Endpoint: Cancel active timer
app.post('/api/cancel', (req, res) => {
  try {
    const cancelled = db.cancelTimer();
    res.json({ success: true, cancelled });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API Endpoint: Log a manual session (supports backdating)
app.post('/api/log', (req, res) => {
  try {
    const { platform, durationMinutes, notes, date } = req.body;
    if (!platform || !durationMinutes) {
      return res.status(400).json({ error: 'Platform and durationMinutes are required' });
    }

    const duration = parseFloat(durationMinutes);
    if (isNaN(duration) || duration <= 0) {
      return res.status(400).json({ error: 'Duration must be a positive number' });
    }

    const history = db.getHistory();
    
    // Set custom start time if backdated
    let startTime = new Date();
    if (date) {
      startTime = new Date(date);
    }
    const endTime = new Date(startTime.getTime() + duration * 60 * 1000);

    const newLog = {
      id: Math.random().toString(36).substring(2, 10),
      platform: platform.toUpperCase(),
      startTime: startTime.toISOString(),
      endTime: endTime.toISOString(),
      durationMinutes: Math.round(duration),
      notes: (notes || '').trim()
    };

    history.push(newLog);
    db.saveHistory(history);
    const stats = svgGenerator.generateAllWidgets(); // Re-generate widgets

    res.json({ success: true, log: newLog, stats });
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

// API Endpoint: Delete a logged session
app.delete('/api/log/:id', (req, res) => {
  try {
    const { id } = req.params;
    const deleted = db.deleteLog(id);
    if (deleted) {
      const stats = svgGenerator.generateAllWidgets(); // Re-generate widgets
      res.json({ success: true, deleted, stats });
    } else {
      res.status(404).json({ error: 'Log not found' });
    }
  } catch (error) {
    res.status(500).json({ error: error.message });
  }
});

function openBrowser(url) {
  try {
    if (process.platform === 'win32') {
      exec(`start "" "${url}"`);
    } else if (process.platform === 'darwin') {
      exec(`open "${url}"`);
    } else {
      exec(`xdg-open "${url}"`);
    }
  } catch (err) {
    console.error('Failed to open browser:', err);
  }
}

function startServer(port = 3000) {
  // Start inactivity session auto-closure checker (runs every 30 seconds)
  setInterval(() => {
    try {
      const closedLog = db.autoCloseInactiveSession(3); // 3 minutes gap
      if (closedLog) {
        console.log(`\n⏱  [AUTO-SAVE] Session for ${closedLog.platform} auto-closed due to inactivity (${closedLog.durationMinutes} mins logged).`);
        svgGenerator.generateAllWidgets();
      }
    } catch (e) {
      console.error('Error running auto-close checker:', e);
    }
  }, 30000);

  const serverInstance = app.listen(port, () => {
    const url = `http://localhost:${port}`;
    console.log(`\n==================================================`);
    console.log(`🌐 ${colorsGreen()}CTF Tracker Web Dashboard running at: ${url}${colorsReset()}`);
    console.log(`Press Ctrl+C to stop the server.`);
    console.log(`==================================================\n`);
    openBrowser(url);
  }).on('error', (err) => {
    if (err.code === 'EADDRINUSE') {
      console.log(`Port ${port} is in use. Trying port ${port + 1}...`);
      startServer(port + 1);
    } else {
      console.error('Server error:', err);
    }
  });
}

function colorsGreen() { return '\x1b[32m'; }
function colorsReset() { return '\x1b[0m'; }

module.exports = {
  startServer
};
