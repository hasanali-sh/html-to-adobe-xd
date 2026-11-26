const fs = require('fs');
const os = require('os');
const path = require('path');

const PLUGIN_FOLDER_NAME = 'html-to-xd';
const SOURCE_DIR = path.join(__dirname, '..', 'xd-plugin');

function findXdDevelopFolders() {
  const customArg = process.argv[2];
  if (customArg && customArg.trim()) {
    return [path.resolve(customArg.trim())];
  }

  const targets = [];

  if (process.platform === 'win32') {
    const packagesDir = path.join(process.env.LOCALAPPDATA || '', 'Packages');
    if (fs.existsSync(packagesDir)) {
      const entries = fs.readdirSync(packagesDir);
      for (const entry of entries) {
        if (/^Adobe\.(CC\.)?XD_/i.test(entry)) {
          targets.push(path.join(packagesDir, entry, 'LocalState', 'develop'));
        }
      }
    }
  } else if (process.platform === 'darwin') {
    const macXdDir = path.join(os.homedir(), 'Library', 'Application Support', 'Adobe', 'Adobe XD');
    if (fs.existsSync(macXdDir)) {
      targets.push(path.join(macXdDir, 'develop'));
    }
  }

  return targets;
}

function copyDirRecursive(src, dest) {
  fs.mkdirSync(dest, { recursive: true });
  for (const entry of fs.readdirSync(src, { withFileTypes: true })) {
    const s = path.join(src, entry.name);
    const d = path.join(dest, entry.name);
    if (entry.isDirectory()) {
      copyDirRecursive(s, d);
    } else {
      fs.copyFileSync(s, d);
    }
  }
}

function main() {
  const targets = findXdDevelopFolders();
  if (targets.length === 0) {
    console.error('[HTML to XD] Could not locate Adobe XD develop folder automatically.');
    console.error('Open Adobe XD -> Plugins -> Development -> Show Develop Folder (Legacy),');
    console.error('then either:');
    console.error('  1) Copy the "xd-plugin" folder into that develop folder, OR');
    console.error('  2) Run: npm run install-plugin -- "<path-to-develop-folder>"');
    process.exit(1);
  }

  for (const developDir of targets) {
    fs.mkdirSync(developDir, { recursive: true });
    const dest = path.join(developDir, PLUGIN_FOLDER_NAME);
    if (fs.existsSync(dest)) {
      fs.rmSync(dest, { recursive: true, force: true });
    }
    copyDirRecursive(SOURCE_DIR, dest);
    console.log('[HTML to XD] Installed plugin to:', dest);
  }

  console.log('\nNext step in Adobe XD:');
  console.log('  Press Shift+Ctrl+R (Windows) or Shift+Cmd+R (macOS)');
  console.log('  or go to Plugins > Development > Reload Plugins (Legacy).');
}

main();
