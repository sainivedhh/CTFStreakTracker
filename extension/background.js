// List of monitored CTF domains
const PLATFORMS = {
  'hackthebox.com': 'HTB',
  'hackthebox.eu': 'HTB',
  'tryhackme.com': 'THM',
  'ctftime.org': 'CTFTIME',
  'portswigger.net': 'PORT_SWIGGER'
};

// Available server ports to try
const PORTS = [3000, 3001, 3002];

let extensionStatus = {
  connected: false,
  activePlatform: null,
  lastSync: null
};

// Check active tab and report heartbeat
function checkActiveTabAndSendHeartbeat() {
  chrome.tabs.query({ active: true, currentWindow: true }, (tabs) => {
    if (!tabs || tabs.length === 0) {
      updateStatus(false, null);
      return;
    }
    
    const activeTab = tabs[0];
    if (!activeTab.url) return;

    try {
      const url = new URL(activeTab.url);
      const hostname = url.hostname;
      
      let matchedPlatform = null;
      for (const [domain, platform] of Object.entries(PLATFORMS)) {
        if (hostname === domain || hostname.endsWith('.' + domain)) {
          matchedPlatform = platform;
          break;
        }
      }

      if (matchedPlatform) {
        // Strip URLs to just titles for session notes
        const notes = activeTab.title || `Hacking on ${matchedPlatform}`;
        sendHeartbeatToPorts(matchedPlatform, notes);
      } else {
        updateStatus(extensionStatus.connected, null);
      }
    } catch (e) {
      // Ignore invalid URLs (chrome://, file://, etc.)
    }
  });
}

// Attempt to send heartbeat to available ports
async function sendHeartbeatToPorts(platform, notes) {
  let success = false;
  
  for (const port of PORTS) {
    try {
      const controller = new AbortController();
      const id = setTimeout(() => controller.abort(), 1500); // 1.5s timeout

      const res = await fetch(`http://localhost:${port}/api/heartbeat`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ platform, notes }),
        signal: controller.signal
      });

      clearTimeout(id);

      if (res.ok) {
        success = true;
        updateStatus(true, platform);
        break; // Exit loop on first successful sync
      }
    } catch (e) {
      // Try next port
    }
  }

  if (!success) {
    updateStatus(false, null);
  }
}

function updateStatus(connected, activePlatform) {
  extensionStatus = {
    connected,
    activePlatform,
    lastSync: new Date().toLocaleTimeString()
  };
  
  // Save status to local storage so popup.js can display it
  chrome.storage.local.set({ extensionStatus });
}

// Set up Alarm for background polling (every 30 seconds)
chrome.alarms.create('heartbeatAlarm', { periodInMinutes: 0.5 });
chrome.alarms.onAlarm.addListener((alarm) => {
  if (alarm.name === 'heartbeatAlarm') {
    checkActiveTabAndSendHeartbeat();
  }
});

// Wake worker on browser events to keep tracking responsive
chrome.tabs.onActivated.addListener(checkActiveTabAndSendHeartbeat);
chrome.tabs.onUpdated.addListener((tabId, changeInfo, tab) => {
  if (changeInfo.status === 'complete') {
    checkActiveTabAndSendHeartbeat();
  }
});
chrome.windows.onFocusChanged.addListener(checkActiveTabAndSendHeartbeat);

// Listen to message queries from popup.js
chrome.runtime.onMessage.addListener((request, sender, sendResponse) => {
  if (request.action === 'getStatus') {
    sendResponse(extensionStatus);
  }
  return true;
});
