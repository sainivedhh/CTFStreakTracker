# My Hacking Journey


<!-- CTF-TRACKER-START -->
### 💻 CTF Practice Stats

<p align="left">
  <img src="./.ctf-tracker/ctf-streak.svg" alt="CTF Streak" />
  <img src="./.ctf-tracker/ctf-hours.svg" alt="Total Hacked Time" />
</p>

<p align="left">
  <img src="./.ctf-tracker/ctf-heatmap.svg" alt="CTF Contribution Heatmap" width="100%" />
</p>
<!-- CTF-TRACKER-END -->

---

# ⚡ CTF Streak Tracker

A lightweight CLI & cyberpunk local dashboard to automatically track your time spent practicing on CTF platforms (Hack The Box, TryHackMe, PortSwigger, CTFtime) and render contribution heatmap calendar grids + streak badges directly onto your GitHub profile!

## ⚙️ Quick Start

1. **Install dependencies**:
   ```bash
   npm install
   ```
2. **Initialize the tracker**:
   This sets up the `.ctf-tracker/` folder, configuration schema, and appends placeholders to your `README.md`.
   ```bash
   node bin/cli.js init
   ```
3. **Launch the Web Dashboard**:
   Starts the local server and opens your browser.
   ```bash
   node bin/cli.js web
   ```

---

## 🛠 Command Line Interface

If you link the package locally using `npm link`, you can run the tracker using the direct `ctf-tracker` command:

| Command | Usage | Description |
|---|---|---|
| `init` | `ctf-tracker init` | First-time setup, creates configs, injects placeholders into README |
| `start` | `ctf-tracker start <platform>` | Boots up a manual timer for a platform (e.g. `HTB`, `THM`) |
| `stop` | `ctf-tracker stop [notes]` | Concludes manual timer, logs details, regenerates SVGs |
| `cancel` | `ctf-tracker cancel` | Clears active manual timer without saving |
| `log` | `ctf-tracker log <platform> <duration> [notes]` | Log historical sessions manually (e.g. `45m`, `2h`, `1.5h`) |
| `status` | `ctf-tracker status` | Prints daily goals progress bar and active timer status |
| `generate` | `ctf-tracker generate` | Forces recalculation and SVG regeneration |
| `web` / `dashboard` | `ctf-tracker web` | Boots local tracking server and loads dashboard UI |
| `sync` | `ctf-tracker sync` | Stages, commits, and pushes your stats directly to GitHub |

---

## 🤖 Autopilot Browser Extension Setup

To automatically track time without manually pressing start/stop:

1. Open your browser and navigate to the extensions page (e.g., `chrome://extensions/`).
2. Toggle **Developer mode** on (top-right corner).
3. Click the **Load unpacked** button (top-left corner).
4. Select the **`extension`** folder from this project directory.
5. Pin the **CTF Streak Tracker Autopilot** to your toolbar.

Whenever you navigate onto standard CTF platforms while the local dashboard server is running, your active time is streamed and logged automatically, and inactive sessions are closed after 3 minutes.

