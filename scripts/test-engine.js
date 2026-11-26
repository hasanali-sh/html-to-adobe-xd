const http = require('http');
const { convertHtmlToDesignTree } = require('../engine/extractor');
const { closeBrowser } = require('../engine/browser');
const PRESETS = require('../engine/presets');

async function runTests() {
  console.log('Running HTML to XD extraction tests...\n');

  for (const preset of PRESETS) {
    const result = await convertHtmlToDesignTree({
      html: preset.html,
      css: preset.css,
      width: preset.width,
      height: preset.height,
      autoHeight: true,
      artboardName: preset.label,
    });

    if (!result.ok || !result.artboard || !Array.isArray(result.children)) {
      throw new Error(`Preset "${preset.id}" returned invalid structure`);
    }

    if (result.stats.nodeCount < 5) {
      throw new Error(`Preset "${preset.id}" produced unexpectedly few nodes: ${result.stats.nodeCount}`);
    }

    // Collect node types for verification
    const types = {};
    const walk = (list) => {
      for (const n of list) {
        types[n.type] = (types[n.type] || 0) + 1;
        if (n.children) walk(n.children);
      }
    };
    walk(result.children);

    console.log(
      `  [PASS] ${preset.label} (${result.stats.width}x${result.stats.height}) -> ${result.stats.nodeCount} nodes in ${result.stats.durationMs}ms`,
      JSON.stringify(types)
    );
  }

  // Test raw HTML + separate CSS + border-bottom + linear gradient + SVG + img data URI
  const customResult = await convertHtmlToDesignTree({
    html: `
      <div class="card">
        <div class="header">
          <div class="avatar"></div>
          <div>
            <h2>Minimal Profile</h2>
            <p class="sub">Product Designer</p>
          </div>
        </div>
        <input type="text" placeholder="Type a message..." class="field" />
        <button class="cta">Send</button>
      </div>
    `,
    css: `
      body { background: #F8FAFC; padding: 32px; }
      .card { background: #FFFFFF; border: 1px solid #E2E8F0; border-radius: 16px; padding: 24px; box-shadow: 0 10px 24px rgba(0,0,0,0.06); }
      .header { display: flex; align-items: center; gap: 14px; padding-bottom: 16px; border-bottom: 1px solid #F1F5F9; margin-bottom: 16px; }
      .avatar { width: 44px; height: 44px; border-radius: 50%; background: linear-gradient(135deg, #111827, #4B5563); }
      h2 { margin: 0; font-size: 18px; color: #0F172A; }
      .sub { margin: 2px 0 0; font-size: 13px; color: #64748B; }
      .field { width: 100%; height: 42px; padding: 0 12px; border: 1px solid #CBD5E1; border-radius: 8px; margin-bottom: 12px; }
      .cta { width: 100%; height: 42px; border: none; border-radius: 8px; background: #0F172A; color: #FFFFFF; font-weight: 600; }
    `,
    width: 400,
    height: 360,
    autoHeight: true,
    artboardName: 'Custom Snippet Test',
  });

  const flat = [];
  const flatten = (list) => {
    for (const n of list) {
      flat.push(n);
      if (n.children) flatten(n.children);
    }
  };
  flatten(customResult.children);

  const hasEllipse = flat.some((n) => n.type === 'ellipse' && n.gradient);
  const hasBorderBottom = flat.some((n) => n.name === 'Border Bottom');
  const hasPlaceholder = flat.some((n) => n.type === 'text' && n.text === 'Type a message...');
  const hasShadow = flat.some((n) => n.shadow && n.shadow.blur > 0);

  if (!hasEllipse) throw new Error('Expected circular gradient avatar ellipse');
  if (!hasBorderBottom) throw new Error('Expected single-side border-bottom divider');
  if (!hasPlaceholder) throw new Error('Expected extracted input placeholder text');
  if (!hasShadow) throw new Error('Expected extracted box-shadow');

  console.log(
    `  [PASS] Custom HTML+CSS Snippet (${customResult.stats.width}x${customResult.stats.height}) -> ${customResult.stats.nodeCount} nodes in ${customResult.stats.durationMs}ms (gradient ellipse, border-bottom, input placeholder, shadow verified)`
  );

  // Verify HTTP server endpoints (/health, /presets, /convert)
  const { server } = require('../engine/server');
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
  const addr = server.address();
  const baseUrl = `http://127.0.0.1:${addr.port}`;

  try {
    const healthRes = await fetch(`${baseUrl}/health`);
    const health = await healthRes.json();
    if (!health.ok) throw new Error('/health returned not ok');

    const presetsRes = await fetch(`${baseUrl}/presets`);
    const presetsData = await presetsRes.json();
    if (!presetsData.ok || presetsData.presets.length < 3) {
      throw new Error('/presets returned invalid data');
    }

    const convertRes = await fetch(`${baseUrl}/convert`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        html: '<div style="padding:20px;background:#111;color:#fff;border-radius:12px;">Hello XD</div>',
        width: 320,
        height: 120,
        artboardName: 'HTTP Smoke Test',
      }),
    });
    const converted = await convertRes.json();
    if (!converted.ok || converted.stats.nodeCount < 2) {
      throw new Error('/convert failed smoke test');
    }
    console.log(
      `  [PASS] HTTP API (/health, /presets, /convert) -> ${converted.stats.nodeCount} nodes in ${converted.stats.durationMs}ms`
    );
  } finally {
    await new Promise((resolve) => server.close(resolve));
  }

  await closeBrowser();
  console.log('\nAll tests passed!');
}

runTests().catch(async (err) => {
  console.error('\n[FAIL]', err);
  await closeBrowser();
  process.exit(1);
});
