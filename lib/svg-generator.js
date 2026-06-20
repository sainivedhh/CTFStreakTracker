const fs = require('fs');
const path = require('path');
const db = require('./db');

// Convert Date object/ISO string to YYYY-MM-DD in user's timezone
function getLocalDateString(isoString, timezone) {
  try {
    const date = new Date(isoString);
    const options = { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit' };
    const formatter = new Intl.DateTimeFormat('en-US', options);
    const parts = formatter.formatToParts(date);
    const year = parts.find(p => p.type === 'year').value;
    const month = parts.find(p => p.type === 'month').value;
    const day = parts.find(p => p.type === 'day').value;
    return `${year}-${month}-${day}`;
  } catch (e) {
    return isoString.substring(0, 10);
  }
}

// Get date string relative to baseDateStr (YYYY-MM-DD)
function getRelativeDateStr(baseDateStr, offsetDays) {
  const [year, month, day] = baseDateStr.split('-').map(Number);
  const d = new Date(year, month - 1, day);
  d.setDate(d.getDate() + offsetDays);
  
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  const r = String(d.getDate()).padStart(2, '0');
  return `${y}-${m}-${r}`;
}

// Calculate streaks and other stats
function calculateStats(history, config) {
  const timezone = config.timezone || 'UTC';
  const dailyMinutes = {};
  
  // Aggregate daily minutes
  history.forEach(log => {
    const dateStr = getLocalDateString(log.startTime, timezone);
    dailyMinutes[dateStr] = (dailyMinutes[dateStr] || 0) + log.durationMinutes;
  });

  const activeDates = Object.keys(dailyMinutes)
    .filter(date => dailyMinutes[date] > 0)
    .sort(); // Chronological order

  let currentStreak = 0;
  let longestStreak = 0;

  const todayStr = getLocalDateString(new Date().toISOString(), timezone);
  const yesterdayStr = getRelativeDateStr(todayStr, -1);

  // 1. Calculate Current Streak
  if (activeDates.includes(todayStr)) {
    currentStreak = 1;
    let checkDate = getRelativeDateStr(todayStr, -1);
    while (activeDates.includes(checkDate)) {
      currentStreak++;
      checkDate = getRelativeDateStr(checkDate, -1);
    }
  } else if (activeDates.includes(yesterdayStr)) {
    currentStreak = 1;
    let checkDate = getRelativeDateStr(yesterdayStr, -1);
    while (activeDates.includes(checkDate)) {
      currentStreak++;
      checkDate = getRelativeDateStr(checkDate, -1);
    }
  }

  // 2. Calculate Longest Streak
  if (activeDates.length > 0) {
    let tempStreak = 1;
    longestStreak = 1;
    for (let i = 1; i < activeDates.length; i++) {
      const prevDate = activeDates[i - 1];
      const currDate = activeDates[i];
      const expectedNext = getRelativeDateStr(prevDate, 1);
      
      if (currDate === expectedNext) {
        tempStreak++;
      } else {
        tempStreak = 1;
      }
      if (tempStreak > longestStreak) {
        longestStreak = tempStreak;
      }
    }
  }

  const totalMinutes = history.reduce((sum, log) => sum + log.durationMinutes, 0);
  const totalHours = parseFloat((totalMinutes / 60).toFixed(1));

  return {
    currentStreak,
    longestStreak,
    totalHours,
    totalMinutes,
    activeDaysCount: activeDates.length,
    dailyMinutes
  };
}

// Generate the 53-week contribution heatmap SVG
function generateHeatmapSVG(stats, config) {
  const timezone = config.timezone || 'UTC';
  const todayStr = getLocalDateString(new Date().toISOString(), timezone);
  
  // Find Saturday of current week to end our calendar grid
  const end = new Date(todayStr);
  const dayOfWeek = end.getDay(); // 0 (Sun) to 6 (Sat)
  end.setDate(end.getDate() + (6 - dayOfWeek));
  
  const endStr = end.toISOString().substring(0, 10);

  // Start is 370 days before the ending Saturday
  const daysGrid = [];
  for (let i = 370; i >= 0; i--) {
    const dateStr = getRelativeDateStr(endStr, -i);
    const minutes = stats.dailyMinutes[dateStr] || 0;
    daysGrid.push({ date: dateStr, minutes });
  }

  // Theme colors (Cyberpunk/Hacker style)
  // Low to high activity color gradient
  const theme = {
    bg: '#0B0F19',
    gridText: '#8B949E',
    border: '#1B2336',
    colors: [
      '#161B22', // 0 mins
      '#0E4429', // 1-15 mins
      '#006D38', // 16-30 mins
      '#26A641', // 31-60 mins
      '#39D353'  // >60 mins
    ]
  };

  const getCellColor = (minutes) => {
    if (minutes === 0) return theme.colors[0];
    if (minutes <= 15) return theme.colors[1];
    if (minutes <= 30) return theme.colors[2];
    if (minutes <= 60) return theme.colors[3];
    return theme.colors[4];
  };

  const cellWidth = 10;
  const cellHeight = 10;
  const gap = 3;
  const paddingLeft = 35;
  const paddingTop = 25;
  const paddingBottom = 20;
  const paddingRight = 15;

  let cellRects = '';
  let monthLabels = '';
  let lastMonth = '';

  const months = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

  daysGrid.forEach((day, index) => {
    const col = Math.floor(index / 7);
    const row = index % 7;
    const x = paddingLeft + col * (cellWidth + gap);
    const y = paddingTop + row * (cellHeight + gap);
    const color = getCellColor(day.minutes);

    cellRects += `  <rect x="${x}" y="${y}" width="${cellWidth}" height="${cellHeight}" rx="2" ry="2" fill="${color}" data-date="${day.date}" data-minutes="${day.minutes}"><title>${day.date}: ${day.minutes} mins spent</title></rect>\n`;

    // Extract month label dynamically
    const parts = day.date.split('-');
    const monthIndex = parseInt(parts[1], 10) - 1;
    const monthName = months[monthIndex];

    // Label only at the first week of the month
    if (monthName !== lastMonth && row === 0 && col < 52) {
      monthLabels += `  <text x="${x}" y="15" fill="${theme.gridText}" font-family="system-ui, -apple-system, sans-serif" font-size="9" font-weight="500">${monthName}</text>\n`;
      lastMonth = monthName;
    }
  });

  const width = paddingLeft + 53 * (cellWidth + gap) + paddingRight;
  const height = paddingTop + 7 * (cellHeight + gap) + paddingBottom;

  const svgString = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <style>
    .legend-text { font-family: system-ui, -apple-system, sans-serif; font-size: 9px; fill: ${theme.gridText}; }
    .title-text { font-family: system-ui, -apple-system, sans-serif; font-size: 11px; fill: #58A6FF; font-weight: 600; }
  </style>
  <!-- Background -->
  <rect width="100%" height="100%" rx="8" ry="8" fill="${theme.bg}" stroke="${theme.border}" stroke-width="1.5"/>

  <!-- Month Labels -->
${monthLabels}
  <!-- Day Labels -->
  <text x="12" y="44" fill="${theme.gridText}" font-family="system-ui, -apple-system, sans-serif" font-size="9" text-anchor="middle">Mon</text>
  <text x="12" y="70" fill="${theme.gridText}" font-family="system-ui, -apple-system, sans-serif" font-size="9" text-anchor="middle">Wed</text>
  <text x="12" y="96" fill="${theme.gridText}" font-family="system-ui, -apple-system, sans-serif" font-size="9" text-anchor="middle">Fri</text>

  <!-- Heatmap Cells -->
${cellRects}
  <!-- Title / Stats -->
  <text x="${paddingLeft}" y="${height - 8}" class="title-text">⚡ CTF Practice: ${stats.totalHours} hrs logged (${stats.activeDaysCount} active days)</text>

  <!-- Legend -->
  <text x="${width - 110}" y="${height - 8}" class="legend-text">Less</text>
  <rect x="${width - 82}" y="${height - 15}" width="8" height="8" rx="1.5" fill="${theme.colors[0]}" />
  <rect x="${width - 71}" y="${height - 15}" width="8" height="8" rx="1.5" fill="${theme.colors[1]}" />
  <rect x="${width - 60}" y="${height - 15}" width="8" height="8" rx="1.5" fill="${theme.colors[2]}" />
  <rect x="${width - 49}" y="${height - 15}" width="8" height="8" rx="1.5" fill="${theme.colors[3]}" />
  <rect x="${width - 38}" y="${height - 15}" width="8" height="8" rx="1.5" fill="${theme.colors[4]}" />
  <text x="${width - 25}" y="${height - 8}" class="legend-text">More</text>
</svg>`;

  return svgString;
}

// Generate a shields.io-like streak badge
function generateStreakBadgeSVG(stats) {
  const currentStreak = stats.currentStreak;
  const label = "CTF STREAK";
  const value = `${currentStreak} DAYS 🔥`;
  
  // Custom terminal badge design
  const width = 165;
  const height = 20;
  
  const svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <linearGradient id="glow" x1="0%" y1="0%" x2="100%" y2="100%">
    <stop offset="0%" stop-color="#00FFA3" />
    <stop offset="100%" stop-color="#03A9F4" />
  </linearGradient>
  <rect width="${width}" height="${height}" rx="4" fill="#0B0F19" stroke="#1B2336" stroke-width="1.5"/>
  <rect x="1.5" y="1.5" width="85" height="17" fill="#111625" rx="3"/>
  <text x="44" y="13" font-family="system-ui, -apple-system, sans-serif" font-size="9" font-weight="bold" fill="#8B949E" text-anchor="middle">${label}</text>
  <text x="125" y="13" font-family="system-ui, -apple-system, sans-serif" font-size="9" font-weight="bold" fill="url(#glow)" text-anchor="middle">${value}</text>
</svg>`;

  return svg;
}

// Generate hours logged badge
function generateHoursBadgeSVG(stats) {
  const totalHours = stats.totalHours;
  const label = "TOTAL HACKED";
  const value = `${totalHours} HRS 💀`;
  
  const width = 165;
  const height = 20;
  
  const svg = `<svg width="${width}" height="${height}" viewBox="0 0 ${width} ${height}" xmlns="http://www.w3.org/2000/svg">
  <linearGradient id="glow-hours" x1="0%" y1="0%" x2="100%" y2="100%">
    <stop offset="0%" stop-color="#FF2E93" />
    <stop offset="100%" stop-color="#FF8A00" />
  </linearGradient>
  <rect width="${width}" height="${height}" rx="4" fill="#0B0F19" stroke="#1B2336" stroke-width="1.5"/>
  <rect x="1.5" y="1.5" width="85" height="17" fill="#111625" rx="3"/>
  <text x="44" y="13" font-family="system-ui, -apple-system, sans-serif" font-size="9" font-weight="bold" fill="#8B949E" text-anchor="middle">${label}</text>
  <text x="125" y="13" font-family="system-ui, -apple-system, sans-serif" font-size="9" font-weight="bold" fill="url(#glow-hours)" text-anchor="middle">${value}</text>
</svg>`;

  return svg;
}

// Update the generated SVGs and inject them into README
function generateAllWidgets() {
  if (!db.isInitialized()) {
    throw new Error("Tracker is not initialized. Run ctf-tracker init first!");
  }

  const config = db.getConfig();
  const history = db.getHistory();
  const stats = calculateStats(history, config);

  // Paths to output SVGs in the tracker folder
  const heatmapPath = path.join(db.TRACKER_DIR, 'ctf-heatmap.svg');
  const streakPath = path.join(db.TRACKER_DIR, 'ctf-streak.svg');
  const hoursPath = path.join(db.TRACKER_DIR, 'ctf-hours.svg');

  const heatmapSvg = generateHeatmapSVG(stats, config);
  const streakSvg = generateStreakBadgeSVG(stats);
  const hoursSvg = generateHoursBadgeSVG(stats);

  fs.writeFileSync(heatmapPath, heatmapSvg, 'utf8');
  fs.writeFileSync(streakPath, streakSvg, 'utf8');
  fs.writeFileSync(hoursPath, hoursSvg, 'utf8');

  // Inject into README.md
  updateReadme();

  return stats;
}

function updateReadme() {
  const readmePath = path.join(process.cwd(), 'README.md');
  if (!fs.existsSync(readmePath)) return;

  const startComment = '<!-- CTF-TRACKER-START -->';
  const endComment = '<!-- CTF-TRACKER-END -->';

  const widgetContent = `### 💻 CTF Practice Stats

<p align="left">
  <img src="./.ctf-tracker/ctf-streak.svg" alt="CTF Streak" />
  <img src="./.ctf-tracker/ctf-hours.svg" alt="Total Hacked Time" />
</p>

<p align="left">
  <img src="./.ctf-tracker/ctf-heatmap.svg" alt="CTF Contribution Heatmap" width="100%" />
</p>`;

  let content = fs.readFileSync(readmePath, 'utf8');
  const startIndex = content.indexOf(startComment);
  const endIndex = content.indexOf(endComment);

  if (startIndex !== -1 && endIndex !== -1) {
    const before = content.substring(0, startIndex + startComment.length);
    const after = content.substring(endIndex);
    const updatedContent = `${before}\n${widgetContent}\n${after}`;
    fs.writeFileSync(readmePath, updatedContent, 'utf8');
  }
}

module.exports = {
  calculateStats,
  generateHeatmapSVG,
  generateStreakBadgeSVG,
  generateHoursBadgeSVG,
  generateAllWidgets,
  getLocalDateString
};
