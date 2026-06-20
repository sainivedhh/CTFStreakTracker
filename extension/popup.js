document.addEventListener('DOMContentLoaded', () => {
  const statusIndicator = document.getElementById('statusIndicator');
  const activePlatform = document.getElementById('activePlatform');
  const lastSync = document.getElementById('lastSync');
  const btnOpenDash = document.getElementById('btnOpenDash');

  // Load status
  chrome.storage.local.get(['extensionStatus'], (result) => {
    if (result && result.extensionStatus) {
      updateUI(result.extensionStatus);
    }
  });

  // Listen for changes
  chrome.storage.onChanged.addListener((changes) => {
    if (changes.extensionStatus) {
      updateUI(changes.extensionStatus.newValue);
    }
  });

  function updateUI(status) {
    if (status.connected) {
      statusIndicator.textContent = 'ONLINE';
      statusIndicator.className = 'status-badge status-online';
    } else {
      statusIndicator.textContent = 'OFFLINE';
      statusIndicator.className = 'status-badge status-offline';
    }

    if (status.activePlatform) {
      activePlatform.textContent = status.activePlatform;
      activePlatform.className = 'value value-active';
    } else {
      activePlatform.textContent = 'None (Not on CTF site)';
      activePlatform.className = 'value';
    }

    lastSync.textContent = status.lastSync || 'Never';
  }

  // Open Dashboard Link
  btnOpenDash.addEventListener('click', () => {
    chrome.tabs.create({ url: 'http://localhost:3000' });
  });
});
