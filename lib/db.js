const fs = require('fs');
const path = require('path');

const TRACKER_DIR = path.join(process.cwd(), '.ctf-tracker');
const CONFIG_PATH = path.join(TRACKER_DIR, 'config.json');
const HISTORY_PATH = path.join(TRACKER_DIR, 'history.json');
const ACTIVE_TIMER_PATH = path.join(TRACKER_DIR, 'active_timer.json');

function isInitialized() {
  return fs.existsSync(TRACKER_DIR) && fs.existsSync(CONFIG_PATH) && fs.existsSync(HISTORY_PATH);
}

function initTracker() {
  if (!fs.existsSync(TRACKER_DIR)) {
    fs.mkdirSync(TRACKER_DIR, { recursive: true });
  }

  if (!fs.existsSync(CONFIG_PATH)) {
    const defaultConfig = {
      username: 'Hacker',
      timezone: Intl.DateTimeFormat().resolvedOptions().timeZone || 'UTC',
      targetDailyMinutes: 30,
      theme: 'cyberpunk'
    };
    fs.writeFileSync(CONFIG_PATH, JSON.stringify(defaultConfig, null, 2), 'utf8');
  }

  if (!fs.existsSync(HISTORY_PATH)) {
    fs.writeFileSync(HISTORY_PATH, JSON.stringify([], null, 2), 'utf8');
  }

  // Ensure README placeholders exist
  ensureReadmePlaceholders();
}

function getConfig() {
  if (!isInitialized()) initTracker();
  try {
    return JSON.parse(fs.readFileSync(CONFIG_PATH, 'utf8'));
  } catch (e) {
    return { targetDailyMinutes: 30, theme: 'cyberpunk', timezone: 'UTC' };
  }
}

function saveConfig(config) {
  if (!isInitialized()) initTracker();
  fs.writeFileSync(CONFIG_PATH, JSON.stringify(config, null, 2), 'utf8');
}

function getHistory() {
  if (!isInitialized()) initTracker();
  try {
    return JSON.parse(fs.readFileSync(HISTORY_PATH, 'utf8'));
  } catch (e) {
    return [];
  }
}

function saveHistory(history) {
  if (!isInitialized()) initTracker();
  // Sort history newest first
  history.sort((a, b) => new Date(b.startTime) - new Date(a.startTime));
  fs.writeFileSync(HISTORY_PATH, JSON.stringify(history, null, 2), 'utf8');
}

function addLog(platform, durationMinutes, notes = '') {
  if (!isInitialized()) initTracker();
  const history = getHistory();
  const newLog = {
    id: Math.random().toString(36).substring(2, 10),
    platform: platform.toUpperCase(),
    startTime: new Date().toISOString(),
    endTime: new Date(Date.now() + durationMinutes * 60 * 1000).toISOString(),
    durationMinutes: Math.round(durationMinutes),
    notes: notes.trim()
  };
  history.push(newLog);
  saveHistory(history);
  return newLog;
}

function deleteLog(id) {
  if (!isInitialized()) initTracker();
  const history = getHistory();
  const index = history.findIndex(log => log.id === id);
  if (index !== -1) {
    const deleted = history.splice(index, 1)[0];
    saveHistory(history);
    return deleted;
  }
  return null;
}

function getActiveTimer() {
  if (!isInitialized()) initTracker();
  if (fs.existsSync(ACTIVE_TIMER_PATH)) {
    try {
      return JSON.parse(fs.readFileSync(ACTIVE_TIMER_PATH, 'utf8'));
    } catch (e) {
      return null;
    }
  }
  return null;
}

function startTimer(platform, notes = '') {
  if (!isInitialized()) initTracker();
  const active = getActiveTimer();
  if (active) {
    throw new Error(`Timer is already running for platform: ${active.platform}. Stop it first!`);
  }

  const now = new Date().toISOString();
  const timerData = {
    platform: platform.toUpperCase(),
    startTime: now,
    lastHeartbeat: now,
    notes: notes.trim()
  };
  fs.writeFileSync(ACTIVE_TIMER_PATH, JSON.stringify(timerData, null, 2), 'utf8');
  return timerData;
}

function stopTimer(notes = '', customEndTime = null) {
  if (!isInitialized()) initTracker();
  const active = getActiveTimer();
  if (!active) {
    throw new Error('No active timer running.');
  }

  const endTime = customEndTime ? new Date(customEndTime) : new Date();
  const startTime = new Date(active.startTime);
  const durationMs = endTime - startTime;
  const durationMinutes = Math.max(1, Math.round(durationMs / 60000)); // Minimum 1 minute

  const finalNotes = (notes.trim() || active.notes || '').trim();

  const newLog = {
    id: Math.random().toString(36).substring(2, 10),
    platform: active.platform,
    startTime: active.startTime,
    endTime: endTime.toISOString(),
    durationMinutes,
    notes: finalNotes
  };

  const history = getHistory();
  history.push(newLog);
  saveHistory(history);

  // Clean up timer file
  if (fs.existsSync(ACTIVE_TIMER_PATH)) {
    fs.unlinkSync(ACTIVE_TIMER_PATH);
  }

  return newLog;
}

function cancelTimer() {
  if (fs.existsSync(ACTIVE_TIMER_PATH)) {
    fs.unlinkSync(ACTIVE_TIMER_PATH);
    return true;
  }
  return false;
}

function updateHeartbeatTimer(platform, notes = '') {
  if (!isInitialized()) initTracker();
  const active = getActiveTimer();
  const now = new Date().toISOString();
  
  if (!active) {
    // Start a new timer
    return startTimer(platform, notes);
  }

  if (active.platform === platform.toUpperCase()) {
    // Update heartbeat and notes
    active.lastHeartbeat = now;
    if (notes && notes.trim()) {
      const trimmedNote = notes.trim();
      if (!active.notes) {
        active.notes = trimmedNote;
      } else if (!active.notes.includes(trimmedNote)) {
        // Limit total notes size to avoid bloating config
        const combined = `${active.notes}; ${trimmedNote}`;
        active.notes = combined.length > 200 ? combined.substring(combined.length - 200) : combined;
      }
    }
    fs.writeFileSync(ACTIVE_TIMER_PATH, JSON.stringify(active, null, 2), 'utf8');
    return active;
  } else {
    // Platform changed! Stop old timer at its last heartbeat and start new timer
    const oldLog = stopTimer('Automated platform switch', active.lastHeartbeat || active.startTime);
    const newTimer = startTimer(platform, notes);
    return { stoppedLog: oldLog, startedTimer: newTimer };
  }
}

function autoCloseInactiveSession(maxGapMinutes = 3) {
  if (!isInitialized()) initTracker();
  const active = getActiveTimer();
  if (!active) return null;

  const lastHeartbeat = active.lastHeartbeat || active.startTime;
  const elapsedMs = Date.now() - new Date(lastHeartbeat);
  
  if (elapsedMs > maxGapMinutes * 60 * 1000) {
    // Close the session as of the last heartbeat
    const logged = stopTimer('Auto-logged after inactivity', lastHeartbeat);
    return logged;
  }
  return null;
}

function ensureReadmePlaceholders() {
  const readmePath = path.join(process.cwd(), 'README.md');
  const startComment = '<!-- CTF-TRACKER-START -->';
  const endComment = '<!-- CTF-TRACKER-END -->';
  const defaultWidget = `\n${startComment}\n### 💻 CTF Practice Stats\n\nCheck back soon for my contribution heatmap and streak badge!\n${endComment}\n`;

  if (!fs.existsSync(readmePath)) {
    fs.writeFileSync(readmePath, `# My Hacking Journey\n\n${defaultWidget}`, 'utf8');
    return;
  }

  let content = fs.readFileSync(readmePath, 'utf8');
  if (!content.includes(startComment) || !content.includes(endComment)) {
    // Append to bottom
    fs.writeFileSync(readmePath, `${content}\n${defaultWidget}`, 'utf8');
  }
}

module.exports = {
  isInitialized,
  initTracker,
  getConfig,
  saveConfig,
  getHistory,
  saveHistory,
  addLog,
  deleteLog,
  getActiveTimer,
  startTimer,
  stopTimer,
  cancelTimer,
  updateHeartbeatTimer,
  autoCloseInactiveSession,
  TRACKER_DIR
};
