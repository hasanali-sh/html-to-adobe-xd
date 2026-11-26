const fs = require('fs');
const path = require('path');
const puppeteer = require('puppeteer-core');

const WINDOWS_CANDIDATES = [
  'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  'C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Google\\Chrome\\Application\\chrome.exe'),
  'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
  'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
  path.join(process.env.LOCALAPPDATA || '', 'Microsoft\\Edge\\Application\\msedge.exe'),
  'C:\\Program Files\\BraveSoftware\\Brave-Browser\\Application\\brave.exe',
  path.join(process.env.LOCALAPPDATA || '', 'BraveSoftware\\Brave-Browser\\Application\\brave.exe'),
];

const MAC_CANDIDATES = [
  '/Applications/Google Chrome.app/Contents/MacOS/Google Chrome',
  '/Applications/Microsoft Edge.app/Contents/MacOS/Microsoft Edge',
  '/Applications/Brave Browser.app/Contents/MacOS/Brave Browser',
  '/Applications/Chromium.app/Contents/MacOS/Chromium',
];

const LINUX_CANDIDATES = [
  '/usr/bin/google-chrome',
  '/usr/bin/google-chrome-stable',
  '/usr/bin/chromium',
  '/usr/bin/chromium-browser',
  '/usr/bin/microsoft-edge',
];

function getPlatformCandidates() {
  const list = [process.env.CHROME_PATH];
  if (process.platform === 'win32') return list.concat(WINDOWS_CANDIDATES).filter(Boolean);
  if (process.platform === 'darwin') return list.concat(MAC_CANDIDATES).filter(Boolean);
  return list.concat(LINUX_CANDIDATES).filter(Boolean);
}

let browserInstance = null;
let browserLaunchPromise = null;
let resolvedBrowserPath = null;

function findBrowserExecutable() {
  if (resolvedBrowserPath && fs.existsSync(resolvedBrowserPath)) {
    return resolvedBrowserPath;
  }
  for (const candidate of getPlatformCandidates()) {
    if (candidate && fs.existsSync(candidate)) {
      resolvedBrowserPath = candidate;
      return candidate;
    }
  }
  throw new Error(
    'No Chromium-based browser found (Chrome, Edge, or Brave). Install Chrome/Edge or set the CHROME_PATH environment variable.'
  );
}

function getBrowserName() {
  const exe = findBrowserExecutable().toLowerCase();
  if (exe.includes('chrome')) return 'Google Chrome';
  if (exe.includes('edge') || exe.includes('msedge')) return 'Microsoft Edge';
  if (exe.includes('brave')) return 'Brave Browser';
  return 'Chromium';
}

async function getBrowser() {
  if (browserInstance && browserInstance.connected) {
    return browserInstance;
  }
  if (browserLaunchPromise) {
    return browserLaunchPromise;
  }

  const executablePath = findBrowserExecutable();
  browserLaunchPromise = puppeteer
    .launch({
      executablePath,
      headless: true,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-dev-shm-usage',
        '--disable-gpu',
        '--font-render-hinting=none',
        '--force-color-profile=srgb',
      ],
    })
    .then((browser) => {
      browserInstance = browser;
      browser.on('disconnected', () => {
        browserInstance = null;
      });
      browserLaunchPromise = null;
      return browser;
    })
    .catch((err) => {
      browserLaunchPromise = null;
      throw err;
    });

  return browserLaunchPromise;
}

async function closeBrowser() {
  if (browserInstance) {
    try {
      await browserInstance.close();
    } catch (_) {
      // Ignore close errors during shutdown
    }
    browserInstance = null;
  }
}

module.exports = {
  findBrowserExecutable,
  getBrowserName,
  getBrowser,
  closeBrowser,
};
