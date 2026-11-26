/*
 * HTML to XD — Minimalist Professional Adobe XD Plugin
 * ES2018-compatible for Adobe XD Legacy UXP
 */

const application = require('application');
const uxp = require('uxp');
const builder = require('./builder');

let viewportModule = null;
try {
  viewportModule = require('viewport');
} catch (_) {
  viewportModule = null;
}

const ENGINE_URL = 'http://127.0.0.1:4829';

const VIEWPORTS = {
  mobile: { width: 390, height: 844, label: 'Mobile' },
  tablet: { width: 768, height: 1024, label: 'Tablet' },
  desktop: { width: 1440, height: 900, label: 'Desktop' },
};

let panelRoot = null;
let state = {
  engineOnline: false,
  engineBrowser: '',
  activeTab: 'html',
  viewportKey: 'mobile',
  presets: [],
  busy: false,
};

function createPanelUI() {
  const container = document.createElement('div');
  container.innerHTML =
    '<style>' +
      '.h2xd { font-family: "Segoe UI", sans-serif; color: #27272A; font-size: 12px; padding: 2px 0 8px 0; }' +
      '.h2xd-header { display: flex; flex-direction: row; align-items: center; justify-content: space-between; margin-bottom: 12px; padding-bottom: 10px; border-bottom: 1px solid #E4E4E7; }' +
      '.h2xd-title { font-size: 13px; font-weight: 700; color: #18181B; }' +
      '.h2xd-badge-wrap { display: flex; flex-direction: row; align-items: center; }' +
      '.h2xd-dot { width: 7px; height: 7px; border-radius: 4px; background-color: #D4D4D8; margin-right: 5px; }' +
      '.h2xd-dot-on { background-color: #16A34A; }' +
      '.h2xd-dot-off { background-color: #DC2626; }' +
      '.h2xd-status-text { font-size: 11px; color: #71717A; margin-right: 6px; }' +
      '.h2xd-refresh { font-size: 12px; color: #52525B; padding: 2px 5px; border-radius: 4px; background-color: #F4F4F5; cursor: pointer; }' +

      '.h2xd-section { margin-bottom: 12px; }' +
      '.h2xd-label-row { display: flex; flex-direction: row; align-items: center; justify-content: space-between; margin-bottom: 5px; }' +
      '.h2xd-label { font-size: 11px; font-weight: 600; color: #52525B; }' +

      '.h2xd-input { width: 100%; margin: 0; }' +

      '.h2xd-seg { display: flex; flex-direction: row; background-color: #F4F4F5; border-radius: 6px; padding: 2px; margin-bottom: 8px; border: 1px solid #E4E4E7; }' +
      '.h2xd-seg-btn { flex: 1; text-align: center; padding: 5px 4px; border-radius: 4px; color: #71717A; font-size: 11px; font-weight: 600; cursor: pointer; }' +
      '.h2xd-seg-active { background-color: #FFFFFF; color: #18181B; border: 1px solid #E4E4E7; }' +

      '.h2xd-dims { display: flex; flex-direction: row; align-items: center; }' +
      '.h2xd-dim-col { flex: 1; display: flex; flex-direction: row; align-items: center; margin-right: 8px; }' +
      '.h2xd-dim-col-last { flex: 1; display: flex; flex-direction: row; align-items: center; margin-right: 0; }' +
      '.h2xd-dim-tag { font-size: 10px; font-weight: 600; color: #71717A; margin-right: 4px; }' +
      '.h2xd-dim-input { flex: 1; width: 54px; margin: 0; }' +

      '.h2xd-check-row { display: flex; flex-direction: row; align-items: center; margin-top: 6px; }' +
      '.h2xd-check-label { font-size: 11px; color: #52525B; margin-left: 4px; }' +

      '.h2xd-tabs { display: flex; flex-direction: row; align-items: center; justify-content: space-between; margin-bottom: 6px; border-bottom: 1px solid #E4E4E7; padding-bottom: 4px; }' +
      '.h2xd-tab-group { display: flex; flex-direction: row; }' +
      '.h2xd-tab { padding: 3px 6px; margin-right: 8px; font-size: 11px; font-weight: 600; color: #71717A; border-radius: 4px; cursor: pointer; }' +
      '.h2xd-tab-active { color: #18181B; background-color: #F4F4F5; }' +
      '.h2xd-mini-actions { display: flex; flex-direction: row; align-items: center; }' +
      '.h2xd-link-btn { color: #52525B; font-size: 11px; padding: 2px 6px; margin-left: 4px; border-radius: 4px; cursor: pointer; }' +

      '.h2xd-editor { width: 100%; height: 210px; margin: 0; padding: 8px; font-family: Consolas, monospace; font-size: 11px; }' +
      '.h2xd-hidden { display: none; }' +

      '.h2xd-samples { display: flex; flex-direction: row; align-items: center; margin-top: 8px; margin-bottom: 12px; }' +
      '.h2xd-sample-lbl { font-size: 11px; color: #71717A; margin-right: 6px; }' +
      '.h2xd-sample-select { flex: 1; margin: 0; }' +

      '.h2xd-primary-wrap { margin-bottom: 10px; }' +
      '.h2xd-primary-btn { width: 100%; margin: 0; }' +

      '.h2xd-feedback { padding: 8px 10px; border-radius: 6px; background-color: #F4F4F5; color: #52525B; font-size: 11px; line-height: 15px; border: 1px solid #E4E4E7; }' +
      '.h2xd-feedback-ok { background-color: #F0FDF4; color: #166534; border: 1px solid #BBF7D0; }' +
      '.h2xd-feedback-err { background-color: #FEF2F2; color: #991B1B; border: 1px solid #FECACA; }' +
    '</style>' +

    '<div class="h2xd">' +
      '<div class="h2xd-header">' +
        '<span class="h2xd-title">HTML to XD</span>' +
        '<div class="h2xd-badge-wrap">' +
          '<span id="h2xd-dot" class="h2xd-dot"></span>' +
          '<span id="h2xd-engine-status" class="h2xd-status-text">Checking...</span>' +
          '<span id="h2xd-refresh-btn" class="h2xd-refresh" title="Check engine">Refresh</span>' +
        '</div>' +
      '</div>' +

      '<div class="h2xd-section">' +
        '<div class="h2xd-label-row"><span class="h2xd-label">Artboard Name</span></div>' +
        '<input id="h2xd-name" class="h2xd-input" type="text" value="HTML Design" placeholder="Artboard name" />' +
      '</div>' +

      '<div class="h2xd-section">' +
        '<div class="h2xd-label-row"><span class="h2xd-label">Viewport</span></div>' +
        '<div class="h2xd-seg">' +
          '<div id="vp-mobile" class="h2xd-seg-btn h2xd-seg-active">Mobile</div>' +
          '<div id="vp-tablet" class="h2xd-seg-btn">Tablet</div>' +
          '<div id="vp-desktop" class="h2xd-seg-btn">Desktop</div>' +
        '</div>' +
        '<div class="h2xd-dims">' +
          '<div class="h2xd-dim-col">' +
            '<span class="h2xd-dim-tag">W</span>' +
            '<input id="h2xd-width" class="h2xd-dim-input" type="number" value="390" />' +
          '</div>' +
          '<div class="h2xd-dim-col-last">' +
            '<span class="h2xd-dim-tag">H</span>' +
            '<input id="h2xd-height" class="h2xd-dim-input" type="number" value="844" />' +
          '</div>' +
        '</div>' +
        '<label class="h2xd-check-row">' +
          '<input id="h2xd-auto-height" type="checkbox" checked="true" />' +
          '<span class="h2xd-check-label">Expand height to fit content</span>' +
        '</label>' +
      '</div>' +

      '<div class="h2xd-section">' +
        '<div class="h2xd-tabs">' +
          '<div class="h2xd-tab-group">' +
            '<div id="tab-html" class="h2xd-tab h2xd-tab-active">HTML</div>' +
            '<div id="tab-css" class="h2xd-tab">CSS</div>' +
          '</div>' +
          '<div class="h2xd-mini-actions">' +
            '<div id="h2xd-load-file" class="h2xd-link-btn">Open File</div>' +
            '<div id="h2xd-clear-btn" class="h2xd-link-btn">Clear</div>' +
          '</div>' +
        '</div>' +
        '<textarea id="h2xd-html" class="h2xd-editor" placeholder="Paste any HTML / CSS code here..."></textarea>' +
        '<textarea id="h2xd-css" class="h2xd-editor h2xd-hidden" placeholder="Optional extra CSS styles..."></textarea>' +
        '<div class="h2xd-samples">' +
          '<span class="h2xd-sample-lbl">Template</span>' +
          '<select id="h2xd-sample-select" class="h2xd-sample-select">' +
            '<option value="">Choose a starter...</option>' +
          '</select>' +
        '</div>' +
      '</div>' +

      '<div class="h2xd-primary-wrap">' +
        '<button id="h2xd-generate-btn" class="h2xd-primary-btn" uxp-variant="cta">Generate Design</button>' +
      '</div>' +

      '<div id="h2xd-feedback" class="h2xd-feedback">Paste HTML/CSS or pick a starter template, then click Generate Design.</div>' +
    '</div>';

  wireEvents(container);
  return container;
}

function setFeedback(root, message, kind) {
  const el = root.querySelector('#h2xd-feedback');
  if (!el) return;
  el.textContent = message;
  el.className = 'h2xd-feedback' + (kind === 'ok' ? ' h2xd-feedback-ok' : kind === 'err' ? ' h2xd-feedback-err' : '');
}

function updateEngineBadge(root, online, browserName) {
  state.engineOnline = online;
  state.engineBrowser = browserName || '';
  const dot = root.querySelector('#h2xd-dot');
  const txt = root.querySelector('#h2xd-engine-status');
  if (!dot || !txt) return;
  dot.className = 'h2xd-dot ' + (online ? 'h2xd-dot-on' : 'h2xd-dot-off');
  txt.textContent = online ? 'Ready' : 'Offline';
}

async function checkEngineAndLoadPresets(root) {
  try {
    const res = await fetch(ENGINE_URL + '/health', { method: 'GET' });
    if (!res.ok) throw new Error('HTTP ' + res.status);
    const data = await res.json();
    if (data && data.ok) {
      updateEngineBadge(root, true, data.browser);
      await loadPresets(root);
      return true;
    }
  } catch (_) {
    // Engine not running
  }
  updateEngineBadge(root, false, '');
  setFeedback(
    root,
    'Local engine is offline. Double-click "Start Engine.bat" in your Html to Design folder, then click Refresh.',
    'err'
  );
  return false;
}

async function loadPresets(root) {
  try {
    const res = await fetch(ENGINE_URL + '/presets', { method: 'GET' });
    if (!res.ok) return;
    const data = await res.json();
    if (!data || !Array.isArray(data.presets)) return;
    state.presets = data.presets;

    const select = root.querySelector('#h2xd-sample-select');
    if (!select) return;
    while (select.options.length > 1) {
      select.remove(1);
    }
    for (let i = 0; i < data.presets.length; i++) {
      const p = data.presets[i];
      const opt = document.createElement('option');
      opt.value = p.id;
      opt.textContent = p.label + ' (' + p.width + 'x' + p.height + ')';
      select.appendChild(opt);
    }
  } catch (_) {
    // Non-critical
  }
}

function selectViewport(root, key) {
  state.viewportKey = key;
  const vp = VIEWPORTS[key];
  const keys = ['mobile', 'tablet', 'desktop'];
  for (let i = 0; i < keys.length; i++) {
    const k = keys[i];
    const btn = root.querySelector('#vp-' + k);
    if (btn) {
      btn.className = 'h2xd-seg-btn' + (k === key ? ' h2xd-seg-active' : '');
    }
  }
  if (vp) {
    root.querySelector('#h2xd-width').value = String(vp.width);
    root.querySelector('#h2xd-height').value = String(vp.height);
  }
}

function switchTab(root, tab) {
  state.activeTab = tab;
  const tabHtml = root.querySelector('#tab-html');
  const tabCss = root.querySelector('#tab-css');
  const edHtml = root.querySelector('#h2xd-html');
  const edCss = root.querySelector('#h2xd-css');

  if (tab === 'html') {
    tabHtml.className = 'h2xd-tab h2xd-tab-active';
    tabCss.className = 'h2xd-tab';
    edHtml.className = 'h2xd-editor';
    edCss.className = 'h2xd-editor h2xd-hidden';
  } else {
    tabHtml.className = 'h2xd-tab';
    tabCss.className = 'h2xd-tab h2xd-tab-active';
    edHtml.className = 'h2xd-editor h2xd-hidden';
    edCss.className = 'h2xd-editor';
  }
}

async function handleLoadFile(root) {
  try {
    const file = await uxp.storage.localFileSystem.getFileForOpening({
      types: ['html', 'htm', 'css', 'txt'],
    });
    if (!file) return;
    const content = await file.read();
    const lowerName = String(file.name || '').toLowerCase();
    if (lowerName.endsWith('.css')) {
      root.querySelector('#h2xd-css').value = content;
      switchTab(root, 'css');
      setFeedback(root, 'Loaded CSS from "' + file.name + '".', 'ok');
    } else {
      root.querySelector('#h2xd-html').value = content;
      const baseName = String(file.name || 'HTML Design').replace(/\.(html?|txt)$/i, '');
      root.querySelector('#h2xd-name').value = baseName;
      switchTab(root, 'html');
      setFeedback(root, 'Loaded HTML from "' + file.name + '".', 'ok');
    }
  } catch (err) {
    setFeedback(root, 'Could not open file: ' + (err && err.message ? err.message : String(err)), 'err');
  }
}

/**
 * IMPORTANT Adobe XD Panel API rule:
 * application.editDocument() MUST be invoked synchronously inside the click handler
 * and return a Promise when async network/file work is performed before editing scenegraph.
 */
function handleGenerate(root) {
  if (state.busy) return;

  const html = String(root.querySelector('#h2xd-html').value || '').trim();
  const css = String(root.querySelector('#h2xd-css').value || '').trim();
  const artboardName = String(root.querySelector('#h2xd-name').value || '').trim() || 'HTML Design';
  const width = parseInt(root.querySelector('#h2xd-width').value, 10) || 390;
  const height = parseInt(root.querySelector('#h2xd-height').value, 10) || 844;
  const autoHeight = Boolean(root.querySelector('#h2xd-auto-height').checked);

  if (!html) {
    setFeedback(root, 'Please paste HTML code or choose a starter template first.', 'err');
    return;
  }

  state.busy = true;
  const btn = root.querySelector('#h2xd-generate-btn');
  if (btn) {
    btn.textContent = 'Generating...';
    btn.disabled = true;
  }
  setFeedback(root, 'Rendering HTML & CSS layout...', '');

  let finalPayload = null;
  let buildResult = null;
  let caughtError = null;

  const finishUI = function () {
    state.busy = false;
    if (btn) {
      btn.textContent = 'Generate Design';
      btn.disabled = false;
    }

    if (caughtError) {
      const msg = caughtError && caughtError.message ? caughtError.message : String(caughtError);
      const lower = msg.toLowerCase();
      if (lower.indexOf('fetch') >= 0 || lower.indexOf('network') >= 0 || lower.indexOf('connect') >= 0 || lower.indexOf('failed') >= 0) {
        updateEngineBadge(root, false, '');
        setFeedback(root, 'Engine offline — run "Start Engine.bat" first, then try again.', 'err');
      } else {
        setFeedback(root, 'Error: ' + msg, 'err');
      }
      return;
    }

    if (buildResult && buildResult.targetNode && viewportModule && viewportModule.scrollIntoView) {
      try {
        viewportModule.scrollIntoView(buildResult.targetNode);
      } catch (_) {}
    }

    const stats = (finalPayload && finalPayload.stats) || {};
    const layerCount = (buildResult && buildResult.createdCount) || stats.nodeCount || 0;
    const ms = stats.durationMs || 0;
    const errSuffix =
      buildResult && buildResult.errors && buildResult.errors.length > 0
        ? ' (' + buildResult.errors.length + ' skipped)'
        : '';

    if (buildResult && !buildResult.createdArtboard) {
      setFeedback(
        root,
        'Added ' + layerCount + ' layers inside selected artboard · ' + ms + 'ms' + errSuffix,
        'ok'
      );
    } else {
      setFeedback(
        root,
        'Created "' + artboardName + '" (' + stats.width + 'x' + stats.height + ') · ' + layerCount + ' layers · ' + ms + 'ms' + errSuffix,
        'ok'
      );
    }
  };

  try {
    application.editDocument(
      { editLabel: 'Generate HTML Design' },
      async function (selection, documentRoot) {
        try {
          const response = await fetch(ENGINE_URL + '/convert', {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({
              html: html,
              css: css,
              width: width,
              height: height,
              autoHeight: autoHeight,
              artboardName: artboardName,
            }),
          });

          const payload = await response.json();
          if (!response.ok || !payload || !payload.ok) {
            throw new Error((payload && payload.error) || 'Engine returned HTTP ' + response.status);
          }

          finalPayload = payload;
          updateEngineBadge(root, true, state.engineBrowser);
          setFeedback(root, 'Building editable XD layers...', '');

          const imageFillMap = await builder.prepareImageFills(payload.children || []);
          buildResult = builder.buildDesignInDocument(selection, documentRoot, payload, imageFillMap);
        } catch (err) {
          console.error('[HTML to XD] Generation failed:', err);
          caughtError = err;
        } finally {
          finishUI();
        }
      }
    );
  } catch (err) {
    console.error('[HTML to XD] editDocument failed:', err);
    caughtError = err;
    finishUI();
  }
}

function wireEvents(root) {
  root.querySelector('#vp-mobile').addEventListener('click', function () {
    selectViewport(root, 'mobile');
  });
  root.querySelector('#vp-tablet').addEventListener('click', function () {
    selectViewport(root, 'tablet');
  });
  root.querySelector('#vp-desktop').addEventListener('click', function () {
    selectViewport(root, 'desktop');
  });

  root.querySelector('#tab-html').addEventListener('click', function () {
    switchTab(root, 'html');
  });
  root.querySelector('#tab-css').addEventListener('click', function () {
    switchTab(root, 'css');
  });

  root.querySelector('#h2xd-refresh-btn').addEventListener('click', function () {
    checkEngineAndLoadPresets(root);
  });

  root.querySelector('#h2xd-load-file').addEventListener('click', function () {
    handleLoadFile(root);
  });

  root.querySelector('#h2xd-clear-btn').addEventListener('click', function () {
    if (state.activeTab === 'html') {
      root.querySelector('#h2xd-html').value = '';
    } else {
      root.querySelector('#h2xd-css').value = '';
    }
    setFeedback(root, 'Cleared editor.', '');
  });

  root.querySelector('#h2xd-sample-select').addEventListener('change', function (e) {
    const id = e.target.value;
    if (!id) return;
    let found = null;
    for (let i = 0; i < state.presets.length; i++) {
      if (state.presets[i].id === id) {
        found = state.presets[i];
        break;
      }
    }
    if (!found) return;
    root.querySelector('#h2xd-name').value = found.label;
    root.querySelector('#h2xd-width').value = String(found.width);
    root.querySelector('#h2xd-height').value = String(found.height);
    root.querySelector('#h2xd-html').value = found.html || '';
    root.querySelector('#h2xd-css').value = found.css || '';
    switchTab(root, 'html');
    setFeedback(root, 'Loaded "' + found.label + '" template. Click Generate Design.', '');
  });

  root.querySelector('#h2xd-generate-btn').addEventListener('click', function () {
    handleGenerate(root);
  });
}

function show(event) {
  if (!panelRoot) {
    panelRoot = createPanelUI();
    event.node.appendChild(panelRoot);
  }
  checkEngineAndLoadPresets(panelRoot);
}

function hide() {
  // Keep panel state between toggles
}

function update() {
  // Selection changes do not require re-rendering panel
}

module.exports = {
  panels: {
    htmlToXdPanel: {
      show: show,
      hide: hide,
      update: update,
    },
  },
};
