// State variables
let activeTimer = null;
let config = {};
let stats = {};
let history = [];
let timerInterval = null;

// DOM Elements
const timerClock = document.getElementById('timerClock');
const activePlatformBadge = document.getElementById('activePlatformBadge');
const platformSelector = document.getElementById('platformSelector');
const customPlatformInput = document.getElementById('customPlatformInput');
const sessionNotesGroup = document.getElementById('sessionNotesGroup');
const sessionNotes = document.getElementById('sessionNotes');
const btnStart = document.getElementById('btnStart');
const btnStop = document.getElementById('btnStop');
const btnCancel = document.getElementById('btnCancel');

const manualLogForm = document.getElementById('manualLogForm');
const manualPlatform = document.getElementById('manualPlatform');
const manualCustomPlatformGroup = document.getElementById('manualCustomPlatformGroup');
const manualCustomPlatform = document.getElementById('manualCustomPlatform');
const manualDuration = document.getElementById('manualDuration');
const manualDate = document.getElementById('manualDate');
const manualNotes = document.getElementById('manualNotes');

const configForm = document.getElementById('configForm');
const configUsername = document.getElementById('configUsername');
const configGoal = document.getElementById('configGoal');
const configTimezone = document.getElementById('configTimezone');

const statCurrentStreak = document.getElementById('statCurrentStreak');
const statLongestStreak = document.getElementById('statLongestStreak');
const statTotalHours = document.getElementById('statTotalHours');

const progressBarFill = document.getElementById('progressBarFill');
const progressText = document.getElementById('progressText');
const progressPercent = document.getElementById('progressPercent');

const heatmapContainer = document.getElementById('heatmapContainer');
const platformBreakdown = document.getElementById('platformBreakdown');
const historyTableBody = document.getElementById('historyTableBody');
const syncStatus = document.getElementById('syncStatus');

// Platform selector tabs logic
const platformBtns = document.querySelectorAll('.btn-platform');
let selectedPlatform = 'HTB';

platformBtns.forEach(btn => {
  btn.addEventListener('click', () => {
    platformBtns.forEach(b => b.classList.remove('active'));
    btn.classList.add('active');
    selectedPlatform = btn.getAttribute('data-platform');
    
    if (selectedPlatform === 'CUSTOM') {
      customPlatformInput.classList.remove('hidden');
      customPlatformInput.focus();
    } else {
      customPlatformInput.classList.add('hidden');
    }
  });
});

// Manual platform selector OTHER option logic
manualPlatform.addEventListener('change', () => {
  if (manualPlatform.value === 'OTHER') {
    manualCustomPlatformGroup.classList.remove('hidden');
    manualCustomPlatform.setAttribute('required', 'true');
  } else {
    manualCustomPlatformGroup.classList.add('hidden');
    manualCustomPlatform.removeAttribute('required');
  }
});

// Helper: Convert duration in minutes to readable format
function formatDuration(minutes) {
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

// Helper: Get local YYYY-MM-DD
function getLocalDateStr(date, timezone) {
  try {
    const options = { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' };
    const formatter = new Intl.DateTimeFormat('en-US', options);
    const parts = formatter.formatToParts(date);
    const year = parts.find(p => p.type === 'year').value;
    const month = parts.find(p => p.type === 'month').value;
    const day = parts.find(p => p.type === 'day').value;
    return `${year}-${month}-${day}`;
  } catch (e) {
    return date.toISOString().substring(0, 10);
  }
}

// Fetch stats and state from backend
async function fetchStats() {
  try {
    const res = await fetch('/api/stats');
    const data = await res.json();
    
    activeTimer = data.activeTimer;
    config = data.config;
    stats = data.stats;
    history = data.history;
    
    renderDashboard();
  } catch (e) {
    console.error('Failed to load dashboard data:', e);
  }
}

// Renders all components based on current state
function renderDashboard() {
  // 1. Config Form inputs
  configUsername.value = config.username || 'Hacker';
  configGoal.value = config.targetDailyMinutes || 30;
  configTimezone.value = config.timezone || 'UTC';

  // 2. Summary stats values
  statCurrentStreak.textContent = stats.currentStreak || 0;
  statLongestStreak.textContent = stats.longestStreak || 0;
  statTotalHours.textContent = stats.totalHours || '0.0';

  // 3. Goal Progress calculation
  const timezone = config.timezone || 'UTC';
  const todayStr = getLocalDateStr(new Date(), timezone);
  const todayMins = stats.dailyMinutes[todayStr] || 0;
  const targetMins = config.targetDailyMinutes || 30;
  const percent = Math.min(100, Math.round((todayMins / targetMins) * 100));
  
  progressBarFill.style.width = `${percent}%`;
  progressPercent.textContent = `${percent}%`;
  progressText.textContent = `${formatDuration(todayMins)} / ${formatDuration(targetMins)} logged today`;

  // 4. Timer Rendering
  if (activeTimer) {
    // Session is running
    platformSelector.classList.add('hidden');
    customPlatformInput.classList.add('hidden');
    sessionNotesGroup.classList.remove('hidden');
    
    btnStart.classList.add('hidden');
    btnStop.classList.remove('hidden');
    btnCancel.classList.remove('hidden');
    
    activePlatformBadge.classList.remove('hidden');
    activePlatformBadge.textContent = activeTimer.platform;
    timerClock.classList.add('running');
    
    // Start interval
    if (timerInterval) clearInterval(timerInterval);
    updateTimerDisplay(); // Initial draw
    timerInterval = setInterval(updateTimerDisplay, 1000);
  } else {
    // No session
    platformSelector.classList.remove('hidden');
    if (selectedPlatform === 'CUSTOM') {
      customPlatformInput.classList.remove('hidden');
    }
    sessionNotesGroup.classList.add('hidden');
    sessionNotes.value = '';
    
    btnStart.classList.remove('hidden');
    btnStop.classList.add('hidden');
    btnCancel.classList.add('hidden');
    
    activePlatformBadge.classList.add('hidden');
    timerClock.classList.remove('running');
    timerClock.textContent = '00:00:00';
    
    if (timerInterval) {
      clearInterval(timerInterval);
      timerInterval = null;
    }
  }

  // Update Autopilot Sync status
  if (activeTimer) {
    if (activeTimer.lastHeartbeat) {
      const elapsedHeartbeatMs = Date.now() - new Date(activeTimer.lastHeartbeat);
      if (elapsedHeartbeatMs < 45000) {
        syncStatus.textContent = `TRACKING_${activeTimer.platform}`;
        syncStatus.className = 'status-value glow-green';
      } else {
        syncStatus.textContent = 'DISCONNECTED';
        syncStatus.className = 'status-value glow-pink';
      }
    } else {
      syncStatus.textContent = 'MANUAL_TRACKING';
      syncStatus.className = 'status-value glow-cyan';
    }
  } else {
    syncStatus.textContent = 'STANDBY';
    syncStatus.className = 'status-value glow-green';
  }

  // 5. SVG Heatmap display
  // Append a cache buster timestamp to avoid rendering stale SVG caches
  fetch(`/.ctf-tracker/ctf-heatmap.svg?cb=${Date.now()}`)
    .then(r => {
      if (r.ok) return r.text();
      throw new Error();
    })
    .then(svgText => {
      heatmapContainer.innerHTML = svgText;
    })
    .catch(() => {
      heatmapContainer.innerHTML = '<p class="loading-text">NO HEATMAP SVG RENDERED. ADD A LOG TO GENERATE.</p>';
    });

  // 6. Platform Breakdown Chart
  renderPlatformBreakdown();

  // 7. Recent Logged sessions
  renderHistory();
}

// Live timer refresh clock
function updateTimerDisplay() {
  if (!activeTimer) return;
  const elapsedMs = Date.now() - new Date(activeTimer.startTime);
  
  const secs = Math.floor((elapsedMs / 1000) % 60);
  const mins = Math.floor((elapsedMs / (1000 * 60)) % 60);
  const hrs = Math.floor(elapsedMs / (1000 * 60 * 60));
  
  const paddedH = String(hrs).padStart(2, '0');
  const paddedM = String(mins).padStart(2, '0');
  const paddedS = String(secs).padStart(2, '0');
  
  timerClock.textContent = `${paddedH}:${paddedM}:${paddedS}`;
}

// Renders the platform distribution chart
function renderPlatformBreakdown() {
  platformBreakdown.innerHTML = '';
  
  if (history.length === 0) {
    platformBreakdown.innerHTML = '<p class="loading-text">NO DATA LOGGED YET.</p>';
    return;
  }

  const platforms = {};
  let totalMins = 0;
  
  history.forEach(log => {
    platforms[log.platform] = (platforms[log.platform] || 0) + log.durationMinutes;
    totalMins += log.durationMinutes;
  });

  const getPlatformClass = (name) => {
    if (name === 'HTB') return 'platform-color-htb';
    if (name === 'THM') return 'platform-color-thm';
    if (name === 'PORT_SWIGGER' || name === 'PORTSWIGGER') return 'platform-color-port';
    if (name === 'CTFTIME' || name === 'CTF.TIME') return 'platform-color-ctf';
    return 'platform-color-other';
  };

  const getPlatformColorHex = (name) => {
    if (name === 'HTB') return 'var(--neon-green)';
    if (name === 'THM') return 'var(--neon-pink)';
    if (name === 'PORT_SWIGGER' || name === 'PORTSWIGGER') return 'var(--neon-cyan)';
    if (name === 'CTFTIME' || name === 'CTF.TIME') return 'var(--neon-yellow)';
    return 'var(--neon-blue)';
  };

  Object.entries(platforms)
    .sort((a, b) => b[1] - a[1])
    .forEach(([name, mins]) => {
      const percentage = Math.round((mins / totalMins) * 100);
      const hexColor = getPlatformColorHex(name);
      
      const el = document.createElement('div');
      el.className = 'platform-row-stat';
      el.innerHTML = `
        <div class="platform-info-row">
          <span class="platform-name ${getPlatformClass(name)}">${name}</span>
          <span class="platform-value">${formatDuration(mins)} (${percentage}%)</span>
        </div>
        <div class="platform-bar-track">
          <div class="platform-bar-fill" style="width: ${percentage}%; background-color: ${hexColor}; box-shadow: 0 0 6px ${hexColor};"></div>
        </div>
      `;
      platformBreakdown.appendChild(el);
    });
}

// Renders the logs history list table
function renderHistory() {
  historyTableBody.innerHTML = '';
  
  if (history.length === 0) {
    historyTableBody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-muted);">No sessions logged yet. Log something above!</td></tr>';
    return;
  }

  const getPlatformClass = (name) => {
    if (name === 'HTB') return 'platform-color-htb';
    if (name === 'THM') return 'platform-color-thm';
    if (name === 'PORT_SWIGGER' || name === 'PORTSWIGGER') return 'platform-color-port';
    if (name === 'CTFTIME' || name === 'CTF.TIME') return 'platform-color-ctf';
    return 'platform-color-other';
  };

  history.forEach(log => {
    const tr = document.createElement('tr');
    
    // Format start Date
    const d = new Date(log.startTime);
    const dateStr = d.toLocaleDateString(undefined, { month: 'short', day: 'numeric' });
    const timeStr = d.toLocaleTimeString(undefined, { hour: '2-digit', minute: '2-digit' });
    
    tr.innerHTML = `
      <td class="td-date">${dateStr} <span style="opacity:0.4;">${timeStr}</span></td>
      <td class="td-platform ${getPlatformClass(log.platform)}">${log.platform}</td>
      <td style="font-family: var(--font-mono);">${formatDuration(log.durationMinutes)}</td>
      <td class="td-notes" title="${log.notes || ''}">${log.notes || '<span style="opacity:0.2;">--</span>'}</td>
      <td>
        <button class="btn-delete" data-id="${log.id}">DELETE</button>
      </td>
    `;
    
    historyTableBody.appendChild(tr);
  });

  // Attach delete events
  document.querySelectorAll('.btn-delete').forEach(btn => {
    btn.addEventListener('click', async (e) => {
      const id = btn.getAttribute('data-id');
      if (confirm('Are you sure you want to delete this log entry? This will recompute streaks.')) {
        try {
          const res = await fetch(`/api/log/${id}`, { method: 'DELETE' });
          if (res.ok) {
            fetchStats();
          }
        } catch (err) {
          console.error(err);
        }
      }
    });
  });
}

// Timer: Start Tracking Click
btnStart.addEventListener('click', async () => {
  let platform = selectedPlatform;
  if (platform === 'CUSTOM') {
    platform = customPlatformInput.value.trim();
    if (!platform) {
      alert('Please specify custom platform name.');
      return;
    }
  }

  try {
    const res = await fetch('/api/start', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ platform })
    });
    
    if (res.ok) {
      fetchStats();
    } else {
      const err = await res.json();
      alert(err.error);
    }
  } catch (err) {
    console.error(err);
  }
});

// Timer: Stop Tracking Click
btnStop.addEventListener('click', async () => {
  const notes = sessionNotes.value;
  try {
    const res = await fetch('/api/stop', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ notes })
    });
    
    if (res.ok) {
      fetchStats();
    }
  } catch (err) {
    console.error(err);
  }
});

// Timer: Cancel Tracking Click
btnCancel.addEventListener('click', async () => {
  if (confirm('Cancel active timer? The time spent during this session will NOT be logged.')) {
    try {
      const res = await fetch('/api/cancel', { method: 'POST' });
      if (res.ok) {
        fetchStats();
      }
    } catch (err) {
      console.error(err);
    }
  }
});

// Manual Log form submit
manualLogForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  let platform = manualPlatform.value;
  if (platform === 'OTHER') {
    platform = manualCustomPlatform.value.trim();
  }
  
  const durationStr = manualDuration.value.trim();
  const notes = manualNotes.value.trim();
  const dateVal = manualDate.value; // Local timezone timestamp from picker
  
  // Parse duration
  let durationMinutes = 0;
  const match = durationStr.match(/^(\d+(?:\.\d+)?)(h|m)?$/i);
  if (!match) {
    alert("Invalid duration. Use formats like '45m', '2h', or '1.5h'.");
    return;
  }
  
  const value = parseFloat(match[1]);
  const unit = (match[2] || 'm').toLowerCase();
  if (unit === 'h') {
    durationMinutes = value * 60;
  } else {
    durationMinutes = value;
  }

  const payload = { platform, durationMinutes, notes };
  if (dateVal) {
    payload.date = new Date(dateVal).toISOString();
  }

  try {
    const res = await fetch('/api/log', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(payload)
    });
    
    if (res.ok) {
      manualLogForm.reset();
      manualCustomPlatformGroup.classList.add('hidden');
      fetchStats();
    } else {
      const err = await res.json();
      alert(err.error);
    }
  } catch (err) {
    console.error(err);
  }
});

// Config form submit
configForm.addEventListener('submit', async (e) => {
  e.preventDefault();
  
  const username = configUsername.value.trim();
  const targetDailyMinutes = parseInt(configGoal.value, 10);
  const timezone = configTimezone.value.trim();

  try {
    const res = await fetch('/api/config', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ username, targetDailyMinutes, timezone })
    });
    
    if (res.ok) {
      alert('Config updated successfully.');
      fetchStats();
    }
  } catch (err) {
    console.error(err);
  }
});

// Initialize dashboard page
fetchStats();
// Periodically check status (every 30 seconds) in case of system background activity
setInterval(fetchStats, 30000);
