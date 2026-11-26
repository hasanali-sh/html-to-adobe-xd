const { getBrowser } = require('./browser');

/**
 * Wraps raw HTML snippets into a complete HTML5 document if needed,
 * and injects optional separate CSS cleanly.
 */
function buildHtmlDocument(rawHtml, rawCss) {
  const html = String(rawHtml || '').trim();
  const css = String(rawCss || '').trim();
  const extraStyle = css ? `<style data-html-to-xd="user-css">\n${css}\n</style>` : '';

  const isFullDoc = /<!doctype\s+html/i.test(html) || /<html[\s>]/i.test(html);
  if (isFullDoc) {
    if (!extraStyle) return html;
    if (/<\/head>/i.test(html)) {
      return html.replace(/<\/head>/i, `${extraStyle}\n</head>`);
    }
    if (/<body[\s>]/i.test(html)) {
      return html.replace(/<body([\s>])/i, `<head>${extraStyle}</head><body$1`);
    }
    return `${extraStyle}\n${html}`;
  }

  return `<!DOCTYPE html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <style data-html-to-xd="base-reset">
    *, *::before, *::after { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, Arial, sans-serif;
      -webkit-font-smoothing: antialiased;
    }
  </style>
  ${extraStyle}
</head>
<body>
${html}
</body>
</html>`;
}

/**
 * Extracts a clean, Adobe-XD-ready design tree from HTML/CSS using headless Chrome.
 */
async function convertHtmlToDesignTree(options) {
  const startTime = Date.now();
  const width = Math.max(160, Math.min(4096, Math.round(Number(options.width) || 1440)));
  const minHeight = Math.max(160, Math.min(8000, Math.round(Number(options.height) || 900)));
  const autoHeight = options.autoHeight !== false;
  const artboardName = String(options.artboardName || '').trim() || 'HTML Design';
  const allowExternal = options.allowExternal !== false;

  const fullHtml = buildHtmlDocument(options.html, options.css);
  const browser = await getBrowser();
  const page = await browser.newPage();

  try {
    await page.setViewport({ width, height: minHeight, deviceScaleFactor: 2 });

    if (!allowExternal) {
      await page.setRequestInterception(true);
      page.on('request', (req) => {
        const url = req.url();
        if (url.startsWith('data:') || url.startsWith('blob:') || url.startsWith('about:')) {
          req.continue();
        } else {
          req.abort();
        }
      });
    }

    // Load HTML; fall back smoothly if external assets time out
    try {
      await page.setContent(fullHtml, {
        waitUntil: allowExternal ? 'networkidle2' : 'domcontentloaded',
        timeout: 8000,
      });
    } catch (_) {
      await page.setContent(fullHtml, { waitUntil: 'domcontentloaded', timeout: 4000 });
    }

    // Wait briefly for web fonts & images
    await page.evaluate(async () => {
      try {
        if (document.fonts && document.fonts.ready) {
          await Promise.race([
            document.fonts.ready,
            new Promise((resolve) => setTimeout(resolve, 1500)),
          ]);
        }
      } catch (_) {}

      const imgs = Array.from(document.images || []);
      await Promise.all(
        imgs.map((img) => {
          if (img.complete) return Promise.resolve();
          return new Promise((resolve) => {
            const t = setTimeout(resolve, 1500);
            img.addEventListener('load', () => { clearTimeout(t); resolve(); }, { once: true });
            img.addEventListener('error', () => { clearTimeout(t); resolve(); }, { once: true });
          });
        })
      );
    });

    // Determine final artboard height
    const measuredHeight = await page.evaluate((fallbackH) => {
      const bodyH = document.body ? document.body.scrollHeight : 0;
      const docH = document.documentElement ? document.documentElement.scrollHeight : 0;
      let maxBottom = Math.max(bodyH, docH);
      const children = document.body ? Array.from(document.body.children) : [];
      for (const el of children) {
        const r = el.getBoundingClientRect();
        if (r.height > 0 && r.bottom > maxBottom) {
          maxBottom = r.bottom;
        }
      }
      return Math.ceil(Math.max(fallbackH, maxBottom));
    }, minHeight);

    const finalHeight = autoHeight
      ? Math.max(minHeight, Math.min(12000, measuredHeight))
      : minHeight;

    if (finalHeight !== minHeight) {
      await page.setViewport({ width, height: finalHeight, deviceScaleFactor: 2 });
    }

    // Extract design tree inside the browser context
    const extracted = await page.evaluate(
      (cfg) => {
        const IGNORE_TAGS = new Set([
          'SCRIPT', 'STYLE', 'NOSCRIPT', 'META', 'LINK', 'HEAD', 'TITLE', 'TEMPLATE', 'BR',
        ]);

        const GENERIC_FONT_MAP = {
          'sans-serif': 'Segoe UI',
          'system-ui': 'Segoe UI',
          '-apple-system': 'Segoe UI',
          'blinkmacsystemfont': 'Segoe UI',
          'ui-sans-serif': 'Segoe UI',
          'serif': 'Georgia',
          'ui-serif': 'Georgia',
          'monospace': 'Consolas',
          'ui-monospace': 'Consolas',
          'sfmono-regular': 'Consolas',
          'cursive': 'Segoe Script',
        };

        // Utility class patterns (e.g. Tailwind) to skip when picking clean layer names
        const UTILITY_CLASS_RE =
          /^(flex|grid|block|inline|hidden|relative|absolute|fixed|sticky|w-|h-|min-|max-|p-|px-|py-|pt-|pr-|pb-|pl-|m-|mx-|my-|mt-|mr-|mb-|ml-|gap-|space-|text-|font-|leading-|tracking-|bg-|border|rounded|shadow|opacity-|z-|overflow-|items-|justify-|self-|col-|row-|top-|right-|bottom-|left-|inset-|transition|duration|hover:|focus:|sm:|md:|lg:|xl:|dark:)/;

        function round(n) {
          return Math.round((Number(n) || 0) * 100) / 100;
        }

        function parseRgba(str) {
          if (!str || str === 'transparent' || str === 'none') return null;
          const m = str.match(
            /rgba?\(\s*([\d.]+)\s*[,\s]\s*([\d.]+)\s*[,\s]\s*([\d.]+)(?:\s*[,/]\s*([\d.]+%?))?\s*\)/i
          );
          if (!m) return null;
          let a = 1;
          if (m[4] !== undefined) {
            a = m[4].endsWith('%') ? parseFloat(m[4]) / 100 : parseFloat(m[4]);
          }
          if (isNaN(a) || a <= 0.001) return null;
          return {
            r: Math.max(0, Math.min(255, Math.round(parseFloat(m[1])))),
            g: Math.max(0, Math.min(255, Math.round(parseFloat(m[2])))),
            b: Math.max(0, Math.min(255, Math.round(parseFloat(m[3])))),
            a: Math.max(0, Math.min(1, round(a))),
          };
        }

        function splitTopLevelCommas(str) {
          const parts = [];
          let depth = 0;
          let start = 0;
          for (let i = 0; i < str.length; i++) {
            const ch = str[i];
            if (ch === '(') depth++;
            else if (ch === ')') depth = Math.max(0, depth - 1);
            else if (ch === ',' && depth === 0) {
              parts.push(str.slice(start, i).trim());
              start = i + 1;
            }
          }
          const tail = str.slice(start).trim();
          if (tail) parts.push(tail);
          return parts;
        }

        function parseLinearGradient(bgImage) {
          if (!bgImage || !bgImage.includes('linear-gradient(')) return null;
          const idx = bgImage.indexOf('linear-gradient(');
          let depth = 0;
          let endIdx = -1;
          for (let i = idx + 'linear-gradient('.length; i < bgImage.length; i++) {
            if (bgImage[i] === '(') depth++;
            else if (bgImage[i] === ')') {
              if (depth === 0) {
                endIdx = i;
                break;
              }
              depth--;
            }
          }
          if (endIdx === -1) return null;
          const inner = bgImage.slice(idx + 'linear-gradient('.length, endIdx).trim();
          const tokens = splitTopLevelCommas(inner);
          if (tokens.length < 2) return null;

          let angleDeg = 180; // CSS default: top to bottom
          let stopStartIndex = 0;
          const first = tokens[0].toLowerCase();

          if (first.endsWith('deg')) {
            angleDeg = parseFloat(first);
            stopStartIndex = 1;
          } else if (first.endsWith('rad')) {
            angleDeg = (parseFloat(first) * 180) / Math.PI;
            stopStartIndex = 1;
          } else if (first.endsWith('turn')) {
            angleDeg = parseFloat(first) * 360;
            stopStartIndex = 1;
          } else if (first.startsWith('to ')) {
            const dir = first.replace(/^to\s+/, '').trim();
            const dirMap = {
              'top': 0,
              'top right': 45,
              'right top': 45,
              'right': 90,
              'bottom right': 135,
              'right bottom': 135,
              'bottom': 180,
              'bottom left': 225,
              'left bottom': 225,
              'left': 270,
              'top left': 315,
              'left top': 315,
            };
            if (dirMap[dir] !== undefined) angleDeg = dirMap[dir];
            stopStartIndex = 1;
          }

          const rawStops = tokens.slice(stopStartIndex);
          const colorStops = [];

          // Helper canvas to resolve any CSS color string (hex, named, hsl, rgb, rgba)
          const probe = document.createElement('span');
          for (let i = 0; i < rawStops.length; i++) {
            const token = rawStops[i];
            const pctMatch = token.match(/(-?[\d.]+)%\s*$/);
            let pos = null;
            let colorPart = token;
            if (pctMatch) {
              pos = Math.max(0, Math.min(1, parseFloat(pctMatch[1]) / 100));
              colorPart = token.slice(0, pctMatch.index).trim();
            }

            let rgba = parseRgba(colorPart);
            if (!rgba) {
              probe.style.color = '';
              probe.style.color = colorPart;
              document.body.appendChild(probe);
              rgba = parseRgba(getComputedStyle(probe).color);
              probe.remove();
            }
            if (rgba) {
              colorStops.push({ stop: pos, color: rgba });
            }
          }

          if (colorStops.length < 2) return null;

          // Fill missing stop positions evenly
          if (colorStops[0].stop === null) colorStops[0].stop = 0;
          if (colorStops[colorStops.length - 1].stop === null) {
            colorStops[colorStops.length - 1].stop = 1;
          }
          for (let i = 1; i < colorStops.length - 1; i++) {
            if (colorStops[i].stop === null) {
              colorStops[i].stop = round(i / (colorStops.length - 1));
            }
          }

          // Convert CSS angle (0deg = up, 90deg = right, 180deg = down) to XD normalized endpoints [0..1]
          const rad = ((angleDeg - 90) * Math.PI) / 180;
          const dx = Math.cos(rad);
          const dy = Math.sin(rad);
          const startX = round(0.5 - dx * 0.5);
          const startY = round(0.5 - dy * 0.5);
          const endX = round(0.5 + dx * 0.5);
          const endY = round(0.5 + dy * 0.5);

          return { startX, startY, endX, endY, colorStops };
        }

        function parseBoxShadow(shadowStr) {
          if (!shadowStr || shadowStr === 'none') return null;
          const shadows = splitTopLevelCommas(shadowStr);
          let best = null;
          let bestScore = -1;

          for (const s of shadows) {
            if (/\binset\b/i.test(s)) continue;
            const colorMatch = s.match(/rgba?\([^)]+\)/i);
            const color = colorMatch ? parseRgba(colorMatch[0]) : null;
            if (!color) continue;

            const withoutColor = s.replace(/rgba?\([^)]+\)/gi, '').trim();
            const nums = withoutColor
              .split(/\s+/)
              .map((v) => parseFloat(v))
              .filter((v) => !isNaN(v));
            if (nums.length < 2) continue;

            const x = round(nums[0] || 0);
            const y = round(nums[1] || 0);
            const blur = round(Math.max(0, nums[2] || 0));
            const score = (blur + Math.abs(x) + Math.abs(y)) * color.a;
            if (score > bestScore) {
              bestScore = score;
              best = { x, y, blur, color };
            }
          }
          return best;
        }

        function parseBackdropBlur(style) {
          const bf = style.backdropFilter || style.webkitBackdropFilter || '';
          const m = bf.match(/blur\(([\d.]+)px\)/i);
          if (!m) return null;
          const amount = round(parseFloat(m[1]));
          return amount > 0 ? amount : null;
        }

        function parseRotationDeg(transformStr) {
          if (!transformStr || transformStr === 'none') return 0;
          const m = transformStr.match(/matrix\(([^)]+)\)/);
          if (!m) return 0;
          const vals = m[1].split(',').map((v) => parseFloat(v.trim()));
          if (vals.length < 2 || isNaN(vals[0]) || isNaN(vals[1])) return 0;
          const angle = Math.atan2(vals[1], vals[0]) * (180 / Math.PI);
          return Math.abs(angle) > 0.2 ? round(angle) : 0;
        }

        function resolveCornerRadii(style, w, h) {
          const maxR = Math.min(w, h) / 2;
          function parseCorner(prop) {
            const raw = (style[prop] || '0').split(/\s+/)[0];
            if (!raw || raw === '0px') return 0;
            if (raw.endsWith('%')) {
              return Math.min(maxR, (parseFloat(raw) / 100) * Math.min(w, h));
            }
            return Math.min(maxR, Math.max(0, parseFloat(raw) || 0));
          }
          return {
            topLeft: round(parseCorner('borderTopLeftRadius')),
            topRight: round(parseCorner('borderTopRightRadius')),
            bottomRight: round(parseCorner('borderBottomRightRadius')),
            bottomLeft: round(parseCorner('borderBottomLeftRadius')),
          };
        }

        function resolveFontFamily(fontFamilyStr) {
          if (!fontFamilyStr) return 'Segoe UI';
          const parts = fontFamilyStr.split(',').map((f) => f.trim().replace(/^["']|["']$/g, ''));
          for (const part of parts) {
            const lower = part.toLowerCase();
            if (!lower) continue;
            if (GENERIC_FONT_MAP[lower]) {
              return GENERIC_FONT_MAP[lower];
            }
            // Prefer real font names (skip generic Apple UI placeholders on Windows)
            if (
              lower === 'sf pro' ||
              lower === 'sf pro display' ||
              lower === 'sf pro text' ||
              lower === 'helvetica neue'
            ) {
              continue;
            }
            return part;
          }
          return 'Segoe UI';
        }

        function mapFontStyle(weightStr, fontStyleStr) {
          const isItalic = fontStyleStr === 'italic' || fontStyleStr === 'oblique';
          let weight = parseInt(weightStr, 10);
          if (isNaN(weight)) {
            if (weightStr === 'bold' || weightStr === 'bolder') weight = 700;
            else if (weightStr === 'lighter') weight = 300;
            else weight = 400;
          }

          let name = 'Regular';
          if (weight <= 250) name = 'Light';
          else if (weight <= 350) name = 'Light';
          else if (weight <= 450) name = 'Regular';
          else if (weight <= 550) name = 'Medium';
          else if (weight <= 650) name = 'Semibold';
          else if (weight <= 750) name = 'Bold';
          else name = 'Black';

          if (isItalic) {
            if (name === 'Regular') return 'Italic';
            return `${name} Italic`;
          }
          return name;
        }

        function applyTextTransform(str, transform) {
          if (transform === 'uppercase') return str.toUpperCase();
          if (transform === 'lowercase') return str.toLowerCase();
          if (transform === 'capitalize') {
            return str.replace(/\b\w/g, (c) => c.toUpperCase());
          }
          return str;
        }

        function getLayerName(el, fallback) {
          const dataName = el.getAttribute && el.getAttribute('data-name');
          if (dataName && dataName.trim()) return dataName.trim().slice(0, 48);

          const aria = el.getAttribute && el.getAttribute('aria-label');
          if (aria && aria.trim()) return aria.trim().slice(0, 48);

          if (el.id && el.id.trim()) return formatName(el.id.trim());

          if (typeof el.className === 'string' && el.className.trim()) {
            const classes = el.className.trim().split(/\s+/);
            const semantic = classes.find((c) => c.length > 1 && !UTILITY_CLASS_RE.test(c));
            if (semantic) return formatName(semantic);
          }

          const tagMap = {
            HEADER: 'Header',
            NAV: 'Navigation',
            MAIN: 'Main Content',
            SECTION: 'Section',
            ARTICLE: 'Card',
            ASIDE: 'Sidebar',
            FOOTER: 'Footer',
            BUTTON: 'Button',
            A: 'Link',
            INPUT: 'Input Field',
            TEXTAREA: 'Text Area',
            SELECT: 'Select Input',
            FORM: 'Form',
            IMG: 'Image',
            SVG: 'Icon',
            H1: 'Heading 1',
            H2: 'Heading 2',
            H3: 'Heading 3',
            H4: 'Heading 4',
            P: 'Paragraph',
            UL: 'List',
            OL: 'List',
            LI: 'List Item',
            TABLE: 'Table',
            HR: 'Divider',
          };

          return tagMap[el.tagName] || fallback || 'Container';
        }

        function formatName(raw) {
          return raw
            .replace(/[-_]+/g, ' ')
            .replace(/([a-z])([A-Z])/g, '$1 $2')
            .replace(/\s+/g, ' ')
            .trim()
            .replace(/\b\w/g, (c) => c.toUpperCase())
            .slice(0, 48);
        }

        function tryInlineImageToDataUrl(imgEl) {
          try {
            if (!imgEl.complete || imgEl.naturalWidth === 0 || imgEl.naturalHeight === 0) {
              return null;
            }
            const maxDim = 1600;
            let tw = imgEl.naturalWidth;
            let th = imgEl.naturalHeight;
            if (tw > maxDim || th > maxDim) {
              const scale = maxDim / Math.max(tw, th);
              tw = Math.round(tw * scale);
              th = Math.round(th * scale);
            }
            const canvas = document.createElement('canvas');
            canvas.width = tw;
            canvas.height = th;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(imgEl, 0, 0, tw, th);
            return canvas.toDataURL('image/png');
          } catch (_) {
            // Cross-origin tainted canvas: caller will capture via puppeteer clip screenshot
            return null;
          }
        }

        function extractSvgShapes(svgEl, svgRect) {
          const hasComplexDefs = svgEl.querySelector(
            'filter, mask, clipPath, linearGradient, radialGradient, pattern, image, text, use'
          );
          if (hasComplexDefs) {
            return { complex: true, children: [] };
          }

          const svgCtm = svgEl.getScreenCTM();
          if (!svgCtm) return { complex: true, children: [] };

          const primitives = svgEl.querySelectorAll(
            'path, circle, ellipse, rect, line, polyline, polygon'
          );
          if (primitives.length === 0 || primitives.length > 40) {
            return { complex: primitives.length > 40, children: [] };
          }

          const shapes = [];

          function toArtboardPt(ctm, x, y) {
            const pt = svgEl.createSVGPoint();
            pt.x = x;
            pt.y = y;
            const out = pt.matrixTransform(ctm);
            return { x: round(out.x), y: round(out.y) };
          }

          function resolveSvgColor(val, fallbackEl) {
            if (!val || val === 'none' || val === 'transparent') return null;
            if (val === 'currentColor') {
              return parseRgba(getComputedStyle(fallbackEl).color);
            }
            return parseRgba(val);
          }

          for (const el of primitives) {
            const cs = getComputedStyle(el);
            if (cs.display === 'none' || cs.visibility === 'hidden') continue;
            const opacity = parseFloat(cs.opacity);
            if (opacity <= 0.01) continue;

            const fill = resolveSvgColor(cs.fill, el);
            const stroke = resolveSvgColor(cs.stroke, el);
            const ctm = el.getScreenCTM();
            if (!ctm) continue;

            const scaleX = Math.hypot(ctm.a, ctm.b);
            const scaleY = Math.hypot(ctm.c, ctm.d);
            const avgScale = (scaleX + scaleY) / 2 || 1;
            const strokeWidth = stroke
              ? round(Math.max(0.5, (parseFloat(cs.strokeWidth) || 1) * avgScale))
              : 0;

            if (!fill && (!stroke || strokeWidth <= 0)) continue;

            const tag = el.tagName.toLowerCase();
            const common = {
              opacity: round(opacity),
              fill,
              stroke,
              strokeWidth,
              strokeCap: cs.strokeLinecap || 'butt',
              strokeJoin: cs.strokeLinejoin || 'miter',
            };

            if (tag === 'circle') {
              const cx = parseFloat(el.getAttribute('cx') || '0');
              const cy = parseFloat(el.getAttribute('cy') || '0');
              const r = parseFloat(el.getAttribute('r') || '0');
              const p1 = toArtboardPt(ctm, cx - r, cy - r);
              const p2 = toArtboardPt(ctm, cx + r, cy + r);
              shapes.push({
                type: 'ellipse',
                name: 'Circle',
                x: Math.min(p1.x, p2.x),
                y: Math.min(p1.y, p2.y),
                width: Math.abs(p2.x - p1.x),
                height: Math.abs(p2.y - p1.y),
                ...common,
              });
            } else if (tag === 'ellipse') {
              const cx = parseFloat(el.getAttribute('cx') || '0');
              const cy = parseFloat(el.getAttribute('cy') || '0');
              const rx = parseFloat(el.getAttribute('rx') || '0');
              const ry = parseFloat(el.getAttribute('ry') || '0');
              const p1 = toArtboardPt(ctm, cx - rx, cy - ry);
              const p2 = toArtboardPt(ctm, cx + rx, cy + ry);
              shapes.push({
                type: 'ellipse',
                name: 'Ellipse',
                x: Math.min(p1.x, p2.x),
                y: Math.min(p1.y, p2.y),
                width: Math.abs(p2.x - p1.x),
                height: Math.abs(p2.y - p1.y),
                ...common,
              });
            } else if (tag === 'rect') {
              const rx = parseFloat(el.getAttribute('x') || '0');
              const ry = parseFloat(el.getAttribute('y') || '0');
              const rw = parseFloat(el.getAttribute('width') || '0');
              const rh = parseFloat(el.getAttribute('height') || '0');
              const rCorner = parseFloat(el.getAttribute('rx') || el.getAttribute('ry') || '0') * avgScale;
              const p1 = toArtboardPt(ctm, rx, ry);
              const p2 = toArtboardPt(ctm, rx + rw, ry + rh);
              shapes.push({
                type: 'rect',
                name: 'Vector Rect',
                x: Math.min(p1.x, p2.x),
                y: Math.min(p1.y, p2.y),
                width: Math.abs(p2.x - p1.x),
                height: Math.abs(p2.y - p1.y),
                cornerRadii: {
                  topLeft: round(rCorner),
                  topRight: round(rCorner),
                  bottomRight: round(rCorner),
                  bottomLeft: round(rCorner),
                },
                ...common,
              });
            } else if (tag === 'line') {
              const p1 = toArtboardPt(
                ctm,
                parseFloat(el.getAttribute('x1') || '0'),
                parseFloat(el.getAttribute('y1') || '0')
              );
              const p2 = toArtboardPt(
                ctm,
                parseFloat(el.getAttribute('x2') || '0'),
                parseFloat(el.getAttribute('y2') || '0')
              );
              shapes.push({
                type: 'line',
                name: 'Line',
                startX: p1.x,
                startY: p1.y,
                endX: p2.x,
                endY: p2.y,
                ...common,
              });
            } else if (tag === 'polyline' || tag === 'polygon') {
              const rawPts = (el.getAttribute('points') || '')
                .trim()
                .split(/[\s,]+/)
                .map(Number)
                .filter((n) => !isNaN(n));
              if (rawPts.length >= 4) {
                let d = '';
                for (let i = 0; i < rawPts.length - 1; i += 2) {
                  const p = toArtboardPt(ctm, rawPts[i], rawPts[i + 1]);
                  d += (i === 0 ? `M ${p.x} ${p.y}` : ` L ${p.x} ${p.y}`);
                }
                if (tag === 'polygon') d += ' Z';
                shapes.push({
                  type: 'path',
                  name: tag === 'polygon' ? 'Polygon' : 'Polyline',
                  pathData: d,
                  ...common,
                });
              }
            } else if (tag === 'path') {
              // Sample SVG path reliably into transformed absolute path or use direct scaled path
              // For icons with curves/arcs, fallback to raster if transform has non-uniform skew or complex arcs
              const d = (el.getAttribute('d') || '').trim();
              if (!d) continue;
              const isIdentityScaleOnly =
                Math.abs(ctm.b) < 0.001 && Math.abs(ctm.c) < 0.001;
              if (isIdentityScaleOnly && typeof el.getTotalLength === 'function') {
                // Transform simple absolute path commands or mark complex for crisp 2x capture
                const transformed = transformSvgPathData(d, ctm);
                if (transformed) {
                  shapes.push({
                    type: 'path',
                    name: 'Vector Path',
                    pathData: transformed,
                    ...common,
                  });
                } else {
                  return { complex: true, children: [] };
                }
              } else {
                return { complex: true, children: [] };
              }
            }
          }

          return { complex: false, children: shapes };
        }

        // Transforms standard SVG path commands (M,m,L,l,H,h,V,v,C,c,S,s,Q,q,T,t,Z,z) by affine scale+translate matrix
        function transformSvgPathData(d, ctm) {
          if (/[Aa]/.test(d)) {
            // Arcs with scaling can easily distort if rx/ry/flags differ; rasterize cleanly
            return null;
          }
          const tokens = d.match(/[MmLlHhVvCcSsQqTtZz]|[-+]?(?:\d*\.\d+|\d+\.?)(?:[eE][-+]?\d+)?/g);
          if (!tokens) return null;

          const sx = ctm.a;
          const sy = ctm.d;
          const tx = ctm.e;
          const ty = ctm.f;

          let i = 0;
          let cmd = '';
          let curX = 0;
          let curY = 0;
          let startX = 0;
          let startY = 0;
          const out = [];

          const num = () => parseFloat(tokens[i++]);
          const px = (x) => round(x * sx + tx);
          const py = (y) => round(y * sy + ty);

          while (i < tokens.length) {
            if (/^[A-Za-z]$/.test(tokens[i])) {
              cmd = tokens[i++];
            }
            switch (cmd) {
              case 'M': {
                curX = num(); curY = num();
                startX = curX; startY = curY;
                out.push(`M ${px(curX)} ${py(curY)}`);
                cmd = 'L';
                break;
              }
              case 'm': {
                curX += num(); curY += num();
                startX = curX; startY = curY;
                out.push(`M ${px(curX)} ${py(curY)}`);
                cmd = 'l';
                break;
              }
              case 'L': {
                curX = num(); curY = num();
                out.push(`L ${px(curX)} ${py(curY)}`);
                break;
              }
              case 'l': {
                curX += num(); curY += num();
                out.push(`L ${px(curX)} ${py(curY)}`);
                break;
              }
              case 'H': {
                curX = num();
                out.push(`L ${px(curX)} ${py(curY)}`);
                break;
              }
              case 'h': {
                curX += num();
                out.push(`L ${px(curX)} ${py(curY)}`);
                break;
              }
              case 'V': {
                curY = num();
                out.push(`L ${px(curX)} ${py(curY)}`);
                break;
              }
              case 'v': {
                curY += num();
                out.push(`L ${px(curX)} ${py(curY)}`);
                break;
              }
              case 'C': {
                const x1 = num(), y1 = num(), x2 = num(), y2 = num(), x = num(), y = num();
                curX = x; curY = y;
                out.push(`C ${px(x1)} ${py(y1)} ${px(x2)} ${py(y2)} ${px(x)} ${py(y)}`);
                break;
              }
              case 'c': {
                const x1 = curX + num(), y1 = curY + num();
                const x2 = curX + num(), y2 = curY + num();
                const x = curX + num(), y = curY + num();
                curX = x; curY = y;
                out.push(`C ${px(x1)} ${py(y1)} ${px(x2)} ${py(y2)} ${px(x)} ${py(y)}`);
                break;
              }
              case 'S': {
                const x2 = num(), y2 = num(), x = num(), y = num();
                curX = x; curY = y;
                out.push(`S ${px(x2)} ${py(y2)} ${px(x)} ${py(y)}`);
                break;
              }
              case 's': {
                const x2 = curX + num(), y2 = curY + num();
                const x = curX + num(), y = curY + num();
                curX = x; curY = y;
                out.push(`S ${px(x2)} ${py(y2)} ${px(x)} ${py(y)}`);
                break;
              }
              case 'Q': {
                const x1 = num(), y1 = num(), x = num(), y = num();
                curX = x; curY = y;
                out.push(`Q ${px(x1)} ${py(y1)} ${px(x)} ${py(y)}`);
                break;
              }
              case 'q': {
                const x1 = curX + num(), y1 = curY + num();
                const x = curX + num(), y = curY + num();
                curX = x; curY = y;
                out.push(`Q ${px(x1)} ${py(y1)} ${px(x)} ${py(y)}`);
                break;
              }
              case 'T': {
                const x = num(), y = num();
                curX = x; curY = y;
                out.push(`T ${px(x)} ${py(y)}`);
                break;
              }
              case 't': {
                const x = curX + num(), y = curY + num();
                curX = x; curY = y;
                out.push(`T ${px(x)} ${py(y)}`);
                break;
              }
              case 'Z':
              case 'z': {
                curX = startX; curY = startY;
                out.push('Z');
                cmd = '';
                break;
              }
              default:
                return null;
            }
          }
          return out.join(' ');
        }

        const pendingScreenshots = [];
        let nextCaptureId = 1;

        function extractBorders(style, rect, cornerRadii) {
          const sides = ['Top', 'Right', 'Bottom', 'Left'].map((side) => {
            const w = parseFloat(style[`border${side}Width`]) || 0;
            const st = style[`border${side}Style`];
            const col = parseRgba(style[`border${side}Color`]);
            const visible = w > 0 && st && st !== 'none' && st !== 'hidden' && col !== null;
            return { side, width: round(w), color: col, visible };
          });

          const active = sides.filter((s) => s.visible);
          if (active.length === 0) return { uniform: null, sideRects: [] };

          const first = active[0];
          const allSame =
            active.length === 4 &&
            active.every(
              (s) =>
                Math.abs(s.width - first.width) < 0.01 &&
                s.color.r === first.color.r &&
                s.color.g === first.color.g &&
                s.color.b === first.color.b &&
                Math.abs(s.color.a - first.color.a) < 0.01
            );

          if (allSame) {
            return {
              uniform: { color: first.color, width: first.width },
              sideRects: [],
            };
          }

          // Emit crisp 1-side border rectangles for dividers / navbars / accent bars
          const sideRects = [];
          for (const s of active) {
            if (s.side === 'Top') {
              sideRects.push({
                type: 'rect',
                name: 'Border Top',
                x: round(rect.left),
                y: round(rect.top),
                width: round(rect.width),
                height: s.width,
                fill: s.color,
                opacity: 1,
              });
            } else if (s.side === 'Bottom') {
              sideRects.push({
                type: 'rect',
                name: 'Border Bottom',
                x: round(rect.left),
                y: round(rect.bottom - s.width),
                width: round(rect.width),
                height: s.width,
                fill: s.color,
                opacity: 1,
              });
            } else if (s.side === 'Left') {
              sideRects.push({
                type: 'rect',
                name: 'Border Left',
                x: round(rect.left),
                y: round(rect.top),
                width: s.width,
                height: round(rect.height),
                fill: s.color,
                opacity: 1,
              });
            } else if (s.side === 'Right') {
              sideRects.push({
                type: 'rect',
                name: 'Border Right',
                x: round(rect.right - s.width),
                y: round(rect.top),
                width: s.width,
                height: round(rect.height),
                fill: s.color,
                opacity: 1,
              });
            }
          }
          return { uniform: null, sideRects };
        }

        function extractTextNode(textNode, parentEl, parentStyle, parentOpacity) {
          const raw = textNode.nodeValue || '';
          const ws = parentStyle.whiteSpace || 'normal';
          const preserveWs = ws === 'pre' || ws === 'pre-wrap' || ws === 'break-spaces';
          const normalized = preserveWs
            ? raw.replace(/\r\n/g, '\n')
            : raw.replace(/\s+/g, ' ').trim();

          if (!normalized) return null;

          const range = document.createRange();
          range.selectNodeContents(textNode);
          const rect = range.getBoundingClientRect();
          if (rect.width < 0.5 || rect.height < 0.5) return null;

          const fontSize = round(parseFloat(parentStyle.fontSize) || 14);
          const color = parseRgba(parentStyle.color) || { r: 17, g: 24, b: 39, a: 1 };
          const text = applyTextTransform(normalized, parentStyle.textTransform);
          const lineHeightRaw = parentStyle.lineHeight;
          const lineHeight =
            lineHeightRaw && lineHeightRaw !== 'normal'
              ? round(parseFloat(lineHeightRaw) || 0)
              : 0;
          const letterSpacingRaw = parentStyle.letterSpacing;
          const letterSpacingPx =
            letterSpacingRaw && letterSpacingRaw !== 'normal'
              ? parseFloat(letterSpacingRaw) || 0
              : 0;
          const charSpacing = fontSize > 0 ? round((letterSpacingPx / fontSize) * 1000) : 0;

          const textAlignRaw = parentStyle.textAlign || 'left';
          let textAlign = 'left';
          if (textAlignRaw === 'center') textAlign = 'center';
          else if (textAlignRaw === 'right' || textAlignRaw === 'end') textAlign = 'right';

          const deco = parentStyle.textDecorationLine || parentStyle.textDecoration || '';
          const underline = deco.includes('underline');
          const strikethrough = deco.includes('line-through');

          const clientRects = range.getClientRects();
          const isMultiLine = clientRects.length > 1 || text.includes('\n');

          // If centered/right aligned inside a block element, use the parent's content width
          // so XD alignment matches visually when user edits the text later!
          let boxX = round(rect.left);
          let boxW = round(rect.width);
          if (textAlign !== 'left') {
            const pRect = parentEl.getBoundingClientRect();
            const padL = parseFloat(parentStyle.paddingLeft) || 0;
            const padR = parseFloat(parentStyle.paddingRight) || 0;
            const availW = pRect.width - padL - padR;
            if (availW >= rect.width - 2 && parentEl.childNodes.length === 1) {
              boxX = round(pRect.left + padL);
              boxW = round(availW);
            }
          }

          return {
            type: 'text',
            name: text.length > 28 ? text.slice(0, 28) + '...' : text,
            text,
            x: boxX,
            y: round(rect.top),
            width: Math.max(4, boxW),
            height: Math.max(fontSize, round(rect.height)),
            isMultiLine,
            fontFamily: resolveFontFamily(parentStyle.fontFamily),
            fontStyle: mapFontStyle(parentStyle.fontWeight, parentStyle.fontStyle),
            fontSize,
            color,
            textAlign,
            lineSpacing: lineHeight,
            charSpacing,
            underline,
            strikethrough,
            opacity: round(parentOpacity),
          };
        }

        function extractInputText(el, style, rect, opacity) {
          const tag = el.tagName;
          let valueText = '';
          let isPlaceholder = false;

          if (tag === 'SELECT') {
            const opt = el.options && el.options[el.selectedIndex];
            valueText = opt ? opt.text : '';
          } else {
            valueText = el.value || '';
            if (!valueText && el.placeholder) {
              valueText = el.placeholder;
              isPlaceholder = true;
            }
          }

          if (!valueText) return null;

          const padL = parseFloat(style.paddingLeft) || 8;
          const padR = parseFloat(style.paddingRight) || 8;
          const padT = parseFloat(style.paddingTop) || 0;
          const padB = parseFloat(style.paddingBottom) || 0;
          const fontSize = round(parseFloat(style.fontSize) || 14);
          const baseColor = parseRgba(style.color) || { r: 17, g: 24, b: 39, a: 1 };
          const color = isPlaceholder
            ? { r: 148, g: 163, b: 184, a: 1 }
            : baseColor;

          const innerH = Math.max(fontSize * 1.3, rect.height - padT - padB);
          const textY =
            tag === 'TEXTAREA'
              ? round(rect.top + padT)
              : round(rect.top + padT + Math.max(0, (innerH - fontSize * 1.25) / 2));

          return {
            type: 'text',
            name: isPlaceholder ? 'Placeholder' : 'Input Value',
            text: valueText,
            x: round(rect.left + padL),
            y: textY,
            width: Math.max(16, round(rect.width - padL - padR)),
            height: Math.max(fontSize * 1.3, round(innerH)),
            isMultiLine: tag === 'TEXTAREA',
            fontFamily: resolveFontFamily(style.fontFamily),
            fontStyle: mapFontStyle(style.fontWeight, style.fontStyle),
            fontSize,
            color,
            textAlign: 'left',
            lineSpacing: 0,
            charSpacing: 0,
            underline: false,
            strikethrough: false,
            opacity: round(opacity),
          };
        }

        function sortChildrenByPaintOrder(nodes) {
          // Preserve DOM order for equal z-index while honoring positioned z-index layering
          return nodes
            .map((node, index) => {
              let z = 0;
              if (node.nodeType === 1) {
                const cs = getComputedStyle(node);
                if (cs.position !== 'static' && cs.zIndex !== 'auto') {
                  const parsed = parseInt(cs.zIndex, 10);
                  if (!isNaN(parsed)) z = parsed;
                }
              }
              return { node, index, z };
            })
            .sort((a, b) => (a.z !== b.z ? a.z - b.z : a.index - b.index))
            .map((item) => item.node);
        }

        function walkElement(el, parentOpacity) {
          if (!el || el.nodeType !== 1) return [];
          if (IGNORE_TAGS.has(el.tagName)) return [];

          const style = getComputedStyle(el);
          if (style.display === 'none' || style.visibility === 'hidden') return [];

          const elOpacity = parseFloat(style.opacity);
          if (isNaN(elOpacity) || elOpacity <= 0.005) return [];
          const effectiveOpacity = parentOpacity * elOpacity;

          const rect = el.getBoundingClientRect();
          if (rect.width < 0.5 || rect.height < 0.5) {
            // Still walk children if container has display: contents or zero height with overflow visible
            if (style.overflow === 'hidden') return [];
          }

          // Handle <svg>
          if (el.tagName.toLowerCase() === 'svg') {
            if (rect.width < 1 || rect.height < 1) return [];
            const svgResult = extractSvgShapes(el, rect);
            if (!svgResult.complex && svgResult.children.length > 0) {
              if (svgResult.children.length === 1) {
                svgResult.children[0].name = getLayerName(el, 'Icon');
                return svgResult.children;
              }
              return [
                {
                  type: 'group',
                  name: getLayerName(el, 'Icon'),
                  opacity: round(effectiveOpacity),
                  children: svgResult.children,
                },
              ];
            }
            // Fallback: capture complex SVG as crisp 2x PNG
            const captureId = `cap_${nextCaptureId++}`;
            pendingScreenshots.push({
              captureId,
              clip: {
                x: Math.max(0, Math.floor(rect.left)),
                y: Math.max(0, Math.floor(rect.top)),
                width: Math.max(1, Math.ceil(rect.width)),
                height: Math.max(1, Math.ceil(rect.height)),
              },
            });
            return [
              {
                type: 'image',
                name: getLayerName(el, 'Vector Graphic'),
                x: round(rect.left),
                y: round(rect.top),
                width: round(rect.width),
                height: round(rect.height),
                cornerRadii: resolveCornerRadii(style, rect.width, rect.height),
                opacity: round(effectiveOpacity),
                captureId,
              },
            ];
          }

          // Handle <img>
          if (el.tagName === 'IMG') {
            if (rect.width < 1 || rect.height < 1) return [];
            const cornerRadii = resolveCornerRadii(style, rect.width, rect.height);
            const borders = extractBorders(style, rect, cornerRadii);
            const shadow = parseBoxShadow(style.boxShadow);
            const dataUrl = tryInlineImageToDataUrl(el);
            const imgNode = {
              type: 'image',
              name: el.alt ? formatName(el.alt) : getLayerName(el, 'Image'),
              x: round(rect.left),
              y: round(rect.top),
              width: round(rect.width),
              height: round(rect.height),
              cornerRadii,
              stroke: borders.uniform ? borders.uniform.color : null,
              strokeWidth: borders.uniform ? borders.uniform.width : 0,
              shadow,
              opacity: round(effectiveOpacity),
              imageData: dataUrl,
            };
            if (!dataUrl) {
              const captureId = `cap_${nextCaptureId++}`;
              imgNode.captureId = captureId;
              pendingScreenshots.push({
                captureId,
                clip: {
                  x: Math.max(0, Math.floor(rect.left)),
                  y: Math.max(0, Math.floor(rect.top)),
                  width: Math.max(1, Math.ceil(rect.width)),
                  height: Math.max(1, Math.ceil(rect.height)),
                },
              });
            }
            return [imgNode];
          }

          // Handle <hr>
          if (el.tagName === 'HR') {
            const bg = parseRgba(style.borderTopColor) || parseRgba(style.backgroundColor) || { r: 226, g: 232, b: 240, a: 1 };
            return [
              {
                type: 'rect',
                name: 'Divider',
                x: round(rect.left),
                y: round(rect.top),
                width: Math.max(1, round(rect.width)),
                height: Math.max(1, round(rect.height || 1)),
                fill: bg,
                opacity: round(effectiveOpacity),
              },
            ];
          }

          const cornerRadii = resolveCornerRadii(style, rect.width, rect.height);
          const bgColor = parseRgba(style.backgroundColor);
          const gradient = parseLinearGradient(style.backgroundImage);
          const hasBgUrl =
            style.backgroundImage &&
            style.backgroundImage !== 'none' &&
            /url\(/i.test(style.backgroundImage);
          const borders = extractBorders(style, rect, cornerRadii);
          const shadow = parseBoxShadow(style.boxShadow);
          const backdropBlur = parseBackdropBlur(style);
          const rotation = parseRotationDeg(style.transform);

          const hasVisualBox =
            rect.width >= 0.5 &&
            rect.height >= 0.5 &&
            (bgColor !== null ||
              gradient !== null ||
              hasBgUrl ||
              borders.uniform !== null ||
              borders.sideRects.length > 0 ||
              shadow !== null ||
              backdropBlur !== null);

          const ownNodes = [];

          if (hasVisualBox) {
            const isCircle =
              Math.abs(rect.width - rect.height) < 1 &&
              cornerRadii.topLeft >= rect.width / 2 - 0.5 &&
              cornerRadii.topRight >= rect.width / 2 - 0.5 &&
              cornerRadii.bottomRight >= rect.width / 2 - 0.5 &&
              cornerRadii.bottomLeft >= rect.width / 2 - 0.5 &&
              !hasBgUrl;

            const boxNode = {
              type: hasBgUrl ? 'image' : isCircle ? 'ellipse' : 'rect',
              name: getLayerName(el, 'Background'),
              x: round(rect.left),
              y: round(rect.top),
              width: round(rect.width),
              height: round(rect.height),
              fill: bgColor,
              gradient,
              cornerRadii,
              stroke: borders.uniform ? borders.uniform.color : null,
              strokeWidth: borders.uniform ? borders.uniform.width : 0,
              shadow,
              backdropBlur,
              rotation,
              opacity: round(effectiveOpacity),
            };

            if (hasBgUrl) {
              const captureId = `cap_${nextCaptureId++}`;
              boxNode.captureId = captureId;
              pendingScreenshots.push({
                captureId,
                clip: {
                  x: Math.max(0, Math.floor(rect.left)),
                  y: Math.max(0, Math.floor(rect.top)),
                  width: Math.max(1, Math.ceil(rect.width)),
                  height: Math.max(1, Math.ceil(rect.height)),
                },
              });
            }

            if (
              bgColor !== null ||
              gradient !== null ||
              hasBgUrl ||
              borders.uniform !== null ||
              shadow !== null ||
              backdropBlur !== null
            ) {
              ownNodes.push(boxNode);
            }
            for (const sr of borders.sideRects) {
              sr.opacity = round(effectiveOpacity);
              ownNodes.push(sr);
            }
          }

          // Handle form controls' text
          if (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT') {
            const inputText = extractInputText(el, style, rect, effectiveOpacity);
            if (inputText) ownNodes.push(inputText);
            if (ownNodes.length > 1) {
              return [
                {
                  type: 'group',
                  name: getLayerName(el, 'Input'),
                  opacity: 1,
                  children: ownNodes,
                },
              ];
            }
            return ownNodes;
          }

          // Walk children in paint order
          const childOutput = [];
          const sortedChildren = sortChildrenByPaintOrder(Array.from(el.childNodes));
          for (const child of sortedChildren) {
            if (child.nodeType === 3) {
              const tNode = extractTextNode(child, el, style, effectiveOpacity);
              if (tNode) childOutput.push(tNode);
            } else if (child.nodeType === 1) {
              const nested = walkElement(child, effectiveOpacity);
              for (const n of nested) childOutput.push(n);
            }
          }

          const combined = [...ownNodes, ...childOutput];
          if (combined.length === 0) return [];

          // Decide whether to wrap in a clean designer Group
          const SEMANTIC_GROUP_TAGS = new Set([
            'HEADER', 'NAV', 'MAIN', 'SECTION', 'ARTICLE', 'ASIDE', 'FOOTER',
            'BUTTON', 'A', 'FORM', 'LI', 'CARD',
          ]);
          const shouldGroup =
            combined.length > 1 &&
            (hasVisualBox ||
              SEMANTIC_GROUP_TAGS.has(el.tagName) ||
              (el.id && el.id.trim().length > 0));

          if (shouldGroup) {
            // Rename container background shape cleanly inside group (keep single-side border names intact)
            if (
              ownNodes.length > 0 &&
              ownNodes[0].type !== 'text' &&
              !(ownNodes[0].name && ownNodes[0].name.startsWith('Border '))
            ) {
              ownNodes[0].name = 'Background';
            }
            return [
              {
                type: 'group',
                name: getLayerName(el, 'Group'),
                opacity: 1,
                children: combined,
              },
            ];
          }

          return combined;
        }

        // Determine page/artboard background
        const htmlStyle = getComputedStyle(document.documentElement);
        const bodyStyle = document.body ? getComputedStyle(document.body) : null;
        const pageBg =
          (bodyStyle && parseRgba(bodyStyle.backgroundColor)) ||
          parseRgba(htmlStyle.backgroundColor) ||
          { r: 255, g: 255, b: 255, a: 1 };
        const pageGradient =
          (bodyStyle && parseLinearGradient(bodyStyle.backgroundImage)) ||
          parseLinearGradient(htmlStyle.backgroundImage) ||
          null;

        const rootChildren = [];
        if (document.body) {
          const sorted = sortChildrenByPaintOrder(Array.from(document.body.childNodes));
          for (const child of sorted) {
            if (child.nodeType === 3) {
              const t = extractTextNode(child, document.body, bodyStyle, 1);
              if (t) rootChildren.push(t);
            } else if (child.nodeType === 1) {
              const items = walkElement(child, 1);
              for (const it of items) rootChildren.push(it);
            }
          }
        }

        return {
          artboard: {
            name: cfg.artboardName,
            width: cfg.width,
            height: cfg.height,
            fill: pageBg,
            gradient: pageGradient,
          },
          children: rootChildren,
          pendingScreenshots,
        };
      },
      { width, height: finalHeight, artboardName }
    );

    // Fulfill any pending screenshot crops (cross-origin images / complex SVGs / CSS background-image)
    if (extracted.pendingScreenshots && extracted.pendingScreenshots.length > 0) {
      const capturedMap = {};
      for (const item of extracted.pendingScreenshots) {
        const clipW = Math.min(item.clip.width, width - item.clip.x);
        const clipH = Math.min(item.clip.height, finalHeight - item.clip.y);
        if (clipW <= 0 || clipH <= 0) continue;
        try {
          const buf = await page.screenshot({
            type: 'png',
            clip: {
              x: item.clip.x,
              y: item.clip.y,
              width: clipW,
              height: clipH,
            },
          });
          capturedMap[item.captureId] = 'data:image/png;base64,' + buf.toString('base64');
        } catch (_) {
          // Skip failed screenshot region gracefully
        }
      }

      const attachCaptures = (nodes) => {
        for (const n of nodes) {
          if (n.captureId && capturedMap[n.captureId]) {
            n.imageData = capturedMap[n.captureId];
            delete n.captureId;
          }
          if (n.children) attachCaptures(n.children);
        }
      };
      attachCaptures(extracted.children);
    }

    // Count total nodes
    let nodeCount = 0;
    const countNodes = (nodes) => {
      for (const n of nodes) {
        nodeCount++;
        if (n.children) countNodes(n.children);
      }
    };
    countNodes(extracted.children);

    return {
      ok: true,
      artboard: extracted.artboard,
      children: extracted.children,
      stats: {
        nodeCount,
        width,
        height: finalHeight,
        durationMs: Date.now() - startTime,
      },
    };
  } finally {
    await page.close().catch(() => {});
  }
}

module.exports = {
  convertHtmlToDesignTree,
  buildHtmlDocument,
};
