const tabsAPI = typeof chrome !== 'undefined' && chrome.tabs ? chrome.tabs : browser.tabs;

// Allow content scripts to access session storage
chrome.storage.session.setAccessLevel({ accessLevel: 'TRUSTED_AND_UNTRUSTED_CONTEXTS' });

// *** State ***

let activeTabId = null;
let offscreenCreated = false;
let openingTab = false;
let extremeTriggered = false;

// *** Offscreen Audio ***

async function ensureOffscreen() {
  if (offscreenCreated) return;
  const exists = await chrome.offscreen.hasDocument().catch(() => false);
  if (exists) {
    offscreenCreated = true;
    return;
  }
  await chrome.offscreen.createDocument({
    url: 'offscreen.html',
    reasons: ['AUDIO_PLAYBACK'],
    justification: 'Play drain audio'
  }).catch(() => {});
  offscreenCreated = true;
}

async function playAudio() {
  await ensureOffscreen();
  chrome.runtime.sendMessage({ action: 'playAudio' }).catch(() => {});
}

// *** Tab Management ***

function openDrainTab() {
  if (openingTab || activeTabId) return;
  openingTab = true;

  tabsAPI.create({ url: 'https://throne.com/onemoresend' }, (tab) => {
    openingTab = false;
    if (!tab) return;
    activeTabId = tab.id;
    chrome.storage.local.set({ activeTabId: tab.id });
  });
}

// *** Initialisation ***

// Restore activeTabId after service worker restart
chrome.storage.local.get(['activeTabId'], (result) => {
  if (result.activeTabId) {
    activeTabId = result.activeTabId;
  }
});

// Latch extremeTriggered if it was ever enabled this session (for popup lock only)
chrome.storage.session.get(['extremeTriggered'], (result) => {
  if (result.extremeTriggered) extremeTriggered = true;
});

// Watch for extreme mode being toggled on
chrome.storage.onChanged.addListener((changes, area) => {
  if (area === 'sync' && changes.ENABLE_EXTREME_MODE && changes.ENABLE_EXTREME_MODE.newValue) {
    extremeTriggered = true;
    chrome.storage.session.set({ extremeTriggered: true });
  }
});

// Re-open the drain tab if it gets closed while active
tabsAPI.onRemoved.addListener((tabId) => {
  if (tabId !== activeTabId) return;
  activeTabId = null;

  chrome.storage.sync.get({ ENABLE_EXTREME_MODE: false }, (cfg) => {
    if (!cfg.ENABLE_EXTREME_MODE && !extremeTriggered) return;

    chrome.storage.session.set({ reopenedTab: true }, () => {
      chrome.storage.local.set({ activeTabId: null });
      setTimeout(openDrainTab, 1000);
    });
  });
});

// *** Message Handling ***

chrome.runtime.onMessage.addListener((message, sender) => {
  switch (message.action) {
    case 'startAudio':
      playAudio();
      break;

    case 'getTabId':
      chrome.storage.local.set({ activeTabId: sender.tab?.id });
      activeTabId = sender.tab?.id;
      break;

    // case 'checkoutError':
    //   drainActive = false;
    //   activeTabId = null;
    //   chrome.storage.local.set({ drainActive: false, activeTabId: null, pendingFlash: false });
    //   stopAudio();
    //   break;
  }
});
