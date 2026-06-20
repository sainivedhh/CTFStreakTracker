#!/usr/bin/env node

const path = require('path');
const fs = require('fs');
const db = require('../lib/db');
const svgGenerator = require('../lib/svg-generator');
const server = require('../lib/server');

// Color helpers for the CLI terminal
const colors = {
  reset: '\x1b[0m',
  bright: '\x1b[1m',
  dim: '\x1b[2m',
  green: '\x1b[32m',
  cyan: '\x1b[36m',
  red: '\x1b[31m',
  yellow: '\x1b[33m',
  magenta: '\x1b[35m'
};

function logSuccess(msg) {
  console.log(`${colors.green}✔${colors.reset} ${msg}`);
}

function logError(msg) {
  console.error(`${colors.red}✖ Error:${colors.reset} ${msg}`);
}

function logInfo(msg) {
  console.log(`${colors.cyan}ℹ${colors.reset} ${msg}`);
}

function printHelp() {
  console.log(`
${colors.bright}${colors.cyan}⚡ CTF Streak Tracker${colors.reset} - Build daily hacking streaks & README widgets

${colors.bright}Usage:${colors.reset}
  ctf-tracker <command> [args]

${colors.bright}Commands:${colors.reset}
  ${colors.green}init${colors.reset}                     Initialize tracker in current repository
  ${colors.green}start <platform>${colors.reset}           Start a session timer for a CTF platform (e.g. HTB, THM)
  ${colors.green}stop [notes]${colors.reset}             Stop the active session and save details
  ${colors.green}cancel${colors.reset}                   Cancel the current active timer without saving
  ${colors.green}log <platform> <dur> [notes]${colors.reset}  Log a session manually (duration: 45m, 2h, 1.5h)
  ${colors.green}status${colors.reset}                   View active timer or summary of today's progress
  ${colors.green}generate${colors.reset}                 Re-generate the SVG heatmap & badges for README
  ${colors.green}web${colors.reset} (or ${colors.green}dashboard${colors.reset})       Start local cyber web dashboard
  ${colors.green}sync${colors.reset}                     Stage, commit, and push generated SVGs & README changes to GitHub

${colors.bright}Examples:${colors.reset}
  ctf-tracker init
  ctf-tracker start HTB
  ctf-tracker stop "Completed the Knife machine"
  ctf-tracker log THM 1.5h "Buffer Overflow practice"
  ctf-tracker status
  ctf-tracker web
`);
}

function parseDuration(durationStr) {
  const match = durationStr.match(/^(\d+(?:\.\d+)?)(h|m)?$/i);
  if (!match) {
    throw new Error("Invalid duration format. Use e.g. 45m, 2h, 1.5h, or a number of minutes.");
  }
  const value = parseFloat(match[1]);
  const unit = (match[2] || 'm').toLowerCase();
  if (unit === 'h') {
    return value * 60;
  }
  return value;
}

function formatDuration(minutes) {
  if (minutes < 60) return `${minutes}m`;
  const hrs = Math.floor(minutes / 60);
  const mins = minutes % 60;
  return mins > 0 ? `${hrs}h ${mins}m` : `${hrs}h`;
}

// Run command
const args = process.argv.slice(2);
const command = args[0] ? args[0].toLowerCase() : 'help';

try {
  switch (command) {
    case 'help':
    case '-h':
    case '--help':
      printHelp();
      break;

    case 'init':
      db.initTracker();
      const stats = svgGenerator.generateAllWidgets();
      logSuccess("CTF Streak Tracker initialized!");
      logInfo(`Configuration stored in: ${colors.bright}.ctf-tracker/${colors.reset}`);
      logInfo("Added widgets to README.md! Run your dev server with `ctf-tracker web` to log sessions.");
      break;

    case 'start':
      if (!db.isInitialized()) {
        logError("Tracker not initialized. Run `ctf-tracker init` first.");
        process.exit(1);
      }
      const platform = args[1];
      if (!platform) {
        logError("Please specify a platform, e.g. `ctf-tracker start HTB` or `ctf-tracker start THM`.");
        process.exit(1);
      }
      const timer = db.startTimer(platform);
      logSuccess(`Started tracking timer for ${colors.bright}${colors.green}${timer.platform}${colors.reset}!`);
      logInfo(`Started at: ${new Date(timer.startTime).toLocaleTimeString()}`);
      logInfo("Run `ctf-tracker stop` when you're finished hacking.");
      break;

    case 'stop':
      if (!db.isInitialized()) {
        logError("Tracker not initialized. Run `ctf-tracker init` first.");
        process.exit(1);
      }
      try {
        const notes = args.slice(1).join(' ');
        const logged = db.stopTimer(notes);
        logSuccess(`Stopped timer! Logged ${colors.bright}${colors.cyan}${formatDuration(logged.durationMinutes)}${colors.reset} on ${colors.bright}${colors.green}${logged.platform}${colors.reset}.`);
        if (logged.notes) logInfo(`Notes: "${logged.notes}"`);
        
        // Re-generate
        const updatedStats = svgGenerator.generateAllWidgets();
        logSuccess(`README widgets updated! Current Streak: ${colors.bright}${colors.yellow}${updatedStats.currentStreak} Days${colors.reset} 🔥`);
      } catch (err) {
        logError(err.message);
        process.exit(1);
      }
      break;

    case 'cancel':
      if (db.cancelTimer()) {
        logSuccess("Active timer cancelled.");
      } else {
        logInfo("No active timer running.");
      }
      break;

    case 'log':
      if (!db.isInitialized()) {
        logError("Tracker not initialized. Run `ctf-tracker init` first.");
        process.exit(1);
      }
      const logPlatform = args[1];
      const logDurationStr = args[2];
      if (!logPlatform || !logDurationStr) {
        logError("Usage: `ctf-tracker log <platform> <duration> [notes]`");
        logInfo("Example: `ctf-tracker log HTB 2.5h \"Cracked root password\"`");
        process.exit(1);
      }
      try {
        const durationMinutes = parseDuration(logDurationStr);
        const logNotes = args.slice(3).join(' ');
        const added = db.addLog(logPlatform, durationMinutes, logNotes);
        logSuccess(`Log added! Logged ${colors.bright}${colors.cyan}${formatDuration(added.durationMinutes)}${colors.reset} on ${colors.bright}${colors.green}${added.platform}${colors.reset}.`);
        
        // Re-generate
        const updatedStats = svgGenerator.generateAllWidgets();
        logSuccess(`README widgets updated! Current Streak: ${colors.bright}${colors.yellow}${updatedStats.currentStreak} Days${colors.reset} 🔥`);
      } catch (err) {
        logError(err.message);
        process.exit(1);
      }
      break;

    case 'status':
      if (!db.isInitialized()) {
        logError("Tracker not initialized. Run `ctf-tracker init` first.");
        process.exit(1);
      }
      const active = db.getActiveTimer();
      const history = db.getHistory();
      const config = db.getConfig();
      const currentStats = svgGenerator.calculateStats(history, config);

      console.log(`\n${colors.bright}${colors.cyan}=== CTF TRACKER STATUS ===${colors.reset}`);
      
      // Active Session
      if (active) {
        const elapsedMs = Date.now() - new Date(active.startTime);
        const elapsedMins = Math.floor(elapsedMs / 60000);
        console.log(`\n🔴 ${colors.red}Active Session Running:${colors.reset}`);
        console.log(`   Platform:  ${colors.bright}${colors.green}${active.platform}${colors.reset}`);
        console.log(`   Started:   ${new Date(active.startTime).toLocaleTimeString()}`);
        console.log(`   Elapsed:   ${colors.bright}${colors.cyan}${elapsedMins} mins${colors.reset}`);
      } else {
        console.log(`\n⚪ No active session timer running. Start one using: \`ctf-tracker start <platform>\``);
      }

      // Daily stats
      const todayStr = svgGenerator.getLocalDateString(new Date().toISOString(), config.timezone || 'UTC');
      const todayMinutes = currentStats.dailyMinutes[todayStr] || 0;
      const targetMins = config.targetDailyMinutes || 30;
      const progressPercent = Math.min(100, Math.round((todayMinutes / targetMins) * 100));
      
      // Console progress bar
      const barWidth = 20;
      const filledWidth = Math.round((progressPercent / 100) * barWidth);
      const emptyWidth = barWidth - filledWidth;
      const progressBar = `${colors.green}${'█'.repeat(filledWidth)}${colors.dim}${'░'.repeat(emptyWidth)}${colors.reset}`;

      console.log(`\n📊 ${colors.bright}Daily Goal Progress:${colors.reset}`);
      console.log(`   Today:     ${formatDuration(todayMinutes)} / ${formatDuration(targetMins)} (${progressPercent}%)`);
      console.log(`   Progress:  [${progressBar}]`);

      // Streak / Totals
      console.log(`\n🔥 ${colors.bright}Streaks & Totals:${colors.reset}`);
      console.log(`   Current Streak: ${colors.bright}${colors.yellow}${currentStats.currentStreak} Days${colors.reset}`);
      console.log(`   Longest Streak: ${colors.bright}${colors.yellow}${currentStats.longestStreak} Days${colors.reset}`);
      console.log(`   Total hours:    ${colors.bright}${colors.magenta}${currentStats.totalHours} hrs${colors.reset} (${currentStats.activeDaysCount} active days)`);
      console.log();
      break;

    case 'sync':
      if (!db.isInitialized()) {
        logError("Tracker not initialized. Run `ctf-tracker init` first.");
        process.exit(1);
      }
      try {
        const { execSync } = require('child_process');
        logInfo("Checking for git repository...");
        try {
          execSync('git rev-parse --is-inside-work-tree', { stdio: 'ignore' });
        } catch (e) {
          logError("Current directory is not a git repository. Initialize git first!");
          process.exit(1);
        }
        
        // Re-generate widgets to make sure they are fresh
        const syncStats = svgGenerator.generateAllWidgets();
        
        logInfo("Staging tracker files...");
        execSync('git add .ctf-tracker/ README.md');
        
        logInfo("Committing changes...");
        const commitMsg = `update CTF stats [streak: ${syncStats.currentStreak} Days] ⚡`;
        // Use double quotes for Windows cmd shell commit messages
        execSync(`git commit -m "${commitMsg}"`, { stdio: 'inherit' });
        
        logInfo("Pushing to remote repository...");
        execSync('git push', { stdio: 'inherit' });
        
        logSuccess("Stats synced and pushed to GitHub successfully!");
      } catch (err) {
        logError(`Sync failed: ${err.message}`);
        process.exit(1);
      }
      break;

    case 'generate':
      if (!db.isInitialized()) {
        logError("Tracker not initialized. Run `ctf-tracker init` first.");
        process.exit(1);
      }
      const genStats = svgGenerator.generateAllWidgets();
      logSuccess("README heatmap and badges re-generated successfully!");
      logInfo(`Current Streak: ${colors.bright}${colors.yellow}${genStats.currentStreak} Days${colors.reset} 🔥`);
      break;

    case 'web':
    case 'dashboard':
      if (!db.isInitialized()) {
        logSuccess("First-time setup detected. Running initialization...");
        db.initTracker();
        svgGenerator.generateAllWidgets();
      }
      server.startServer();
      break;

    default:
      logError(`Unknown command: "${command}"`);
      printHelp();
      process.exit(1);
  }
} catch (e) {
  logError(e.message);
  process.exit(1);
}
