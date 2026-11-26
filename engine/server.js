const http = require('http');
const { getBrowser, getBrowserName, closeBrowser } = require('./browser');
const { convertHtmlToDesignTree } = require('./extractor');
const PRESETS = require('./presets');

const HOST = '127.0.0.1';
const PORT = Number(process.env.HTML_TO_XD_PORT || 4829);

function sendJson(res, statusCode, payload) {
  const body = JSON.stringify(payload);
  res.writeHead(statusCode, {
    'Content-Type': 'application/json; charset=utf-8',
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
    'Access-Control-Allow-Headers': 'Content-Type',
    'Cache-Control': 'no-store',
  });
  res.end(body);
}

function readJsonBody(req, maxBytes = 10 * 1024 * 1024) {
  return new Promise((resolve, reject) => {
    const chunks = [];
    let total = 0;
    req.on('data', (chunk) => {
      total += chunk.length;
      if (total > maxBytes) {
        reject(new Error('Request payload too large (max 10 MB).'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      try {
        const text = Buffer.concat(chunks).toString('utf8');
        resolve(text ? JSON.parse(text) : {});
      } catch (err) {
        reject(new Error('Invalid JSON payload.'));
      }
    });
    req.on('error', reject);
  });
}

const server = http.createServer(async (req, res) => {
  if (req.method === 'OPTIONS') {
    res.writeHead(204, {
      'Access-Control-Allow-Origin': '*',
      'Access-Control-Allow-Methods': 'GET, POST, OPTIONS',
      'Access-Control-Allow-Headers': 'Content-Type',
    });
    res.end();
    return;
  }

  const url = (req.url || '/').split('?')[0];

  if (req.method === 'GET' && url === '/health') {
    try {
      const browserName = getBrowserName();
      return sendJson(res, 200, {
        ok: true,
        service: 'HTML to XD Engine',
        version: '1.0.0',
        browser: browserName,
        port: PORT,
      });
    } catch (err) {
      return sendJson(res, 500, { ok: false, error: err.message });
    }
  }

  if (req.method === 'GET' && url === '/presets') {
    return sendJson(res, 200, { ok: true, presets: PRESETS });
  }

  if (req.method === 'POST' && url === '/convert') {
    try {
      const body = await readJsonBody(req);
      if (!body.html || !String(body.html).trim()) {
        return sendJson(res, 400, { ok: false, error: 'HTML code is required.' });
      }

      const result = await convertHtmlToDesignTree({
        html: body.html,
        css: body.css || '',
        width: body.width || 1440,
        height: body.height || 900,
        autoHeight: body.autoHeight !== false,
        artboardName: body.artboardName || 'HTML Design',
        allowExternal: body.allowExternal !== false,
      });

      console.log(
        `[HTML to XD] Converted "${result.artboard.name}" (${result.stats.width}x${result.stats.height}) -> ${result.stats.nodeCount} layers in ${result.stats.durationMs}ms`
      );
      return sendJson(res, 200, result);
    } catch (err) {
      console.error('[HTML to XD] Conversion error:', err.message);
      return sendJson(res, 500, { ok: false, error: err.message || 'Conversion failed.' });
    }
  }

  return sendJson(res, 404, { ok: false, error: 'Not found.' });
});

async function start() {
  server.listen(PORT, HOST, async () => {
    console.log('');
    console.log('  ==========================================');
    console.log('   HTML to XD  |  Local Layout Engine v1.0');
    console.log('  ==========================================');
    console.log(`   Listening : http://${HOST}:${PORT}`);
    try {
      console.log(`   Browser   : ${getBrowserName()}`);
      await getBrowser();
      console.log('   Status    : Ready (Headless browser warm)');
    } catch (err) {
      console.error('   Status    : Error -', err.message);
    }
    console.log('   Tip       : Keep this window open while using the XD plugin.');
    console.log('');
  });
}

async function shutdown() {
  console.log('\n[HTML to XD] Shutting down engine...');
  await closeBrowser();
  server.close(() => process.exit(0));
}

process.on('SIGINT', shutdown);
process.on('SIGTERM', shutdown);

if (require.main === module) {
  start();
}

module.exports = { server, PORT, HOST };
