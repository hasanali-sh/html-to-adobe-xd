/*
 * Adobe XD Scenegraph Builder (ES2018-safe for all XD Legacy versions)
 * Converts extracted HTML/CSS layout JSON into native, editable XD layers.
 * Note: Adobe XD does not allow `new Group()`; groups are created via commands.group()
 * when permitted by editContext, falling back seamlessly to clean z-ordered layers.
 */

const scenegraph = require('scenegraph');
const commands = require('commands');
const uxp = require('uxp');

const Artboard = scenegraph.Artboard;
const Rectangle = scenegraph.Rectangle;
const Ellipse = scenegraph.Ellipse;
const Line = scenegraph.Line;
const Path = scenegraph.Path;
const Text = scenegraph.Text;
const Color = scenegraph.Color;
const LinearGradient = scenegraph.LinearGradient;
const Shadow = scenegraph.Shadow;
const Blur = scenegraph.Blur;
const ImageFill = scenegraph.ImageFill;
const GraphicNode = scenegraph.GraphicNode;

const BASE64_CHARS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789+/';

function decodeBase64ToUint8Array(base64) {
  const clean = String(base64 || '').replace(/[^A-Za-z0-9+/=]/g, '');
  const len = clean.length;
  let padding = 0;
  if (len >= 2 && clean[len - 1] === '=') padding++;
  if (len >= 2 && clean[len - 2] === '=') padding++;
  const byteLen = Math.floor((len * 3) / 4) - padding;
  const bytes = new Uint8Array(byteLen);

  let p = 0;
  for (let i = 0; i < len; i += 4) {
    const c1 = BASE64_CHARS.indexOf(clean[i]);
    const c2 = BASE64_CHARS.indexOf(clean[i + 1]);
    const c3 = clean[i + 2] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 2]);
    const c4 = clean[i + 3] === '=' ? 0 : BASE64_CHARS.indexOf(clean[i + 3]);

    const triplet = (c1 << 18) | (c2 << 12) | (c3 << 6) | c4;
    if (p < byteLen) bytes[p++] = (triplet >> 16) & 255;
    if (p < byteLen) bytes[p++] = (triplet >> 8) & 255;
    if (p < byteLen) bytes[p++] = triplet & 255;
  }
  return bytes;
}

async function prepareImageFills(nodes) {
  const imageNodes = [];
  function collect(list) {
    if (!Array.isArray(list)) return;
    for (let i = 0; i < list.length; i++) {
      const n = list[i];
      if (n && n.type === 'image' && n.imageData) {
        imageNodes.push(n);
      }
      if (n && n.children) collect(n.children);
    }
  }
  collect(nodes);

  const fillMap = {};
  if (imageNodes.length === 0) return fillMap;

  let tempFolder = null;
  try {
    tempFolder = await uxp.storage.localFileSystem.getTemporaryFolder();
  } catch (_) {
    tempFolder = null;
  }

  const stamp = Date.now();
  for (let i = 0; i < imageNodes.length; i++) {
    const n = imageNodes[i];
    const key = 'img_' + i;
    n._imageKey = key;

    let created = null;
    try {
      created = new ImageFill(n.imageData);
    } catch (_) {
      created = null;
    }

    if (!created && tempFolder) {
      try {
        const commaIdx = n.imageData.indexOf(',');
        const rawB64 = commaIdx >= 0 ? n.imageData.slice(commaIdx + 1) : n.imageData;
        const ext = n.imageData.indexOf('image/jpeg') >= 0 ? 'jpg' : 'png';
        const file = await tempFolder.createFile('h2xd_' + stamp + '_' + i + '.' + ext, {
          overwrite: true,
        });
        const bytes = decodeBase64ToUint8Array(rawB64);
        await file.write(bytes, { format: uxp.storage.formats.binary });
        created = new ImageFill(file);
      } catch (_) {
        created = null;
      }
    }

    if (created) {
      fillMap[key] = created;
    }
  }

  return fillMap;
}

function makeColor(c) {
  if (!c) return null;
  const r = Math.max(0, Math.min(255, Math.round(c.r || 0)));
  const g = Math.max(0, Math.min(255, Math.round(c.g || 0)));
  const b = Math.max(0, Math.min(255, Math.round(c.b || 0)));
  const aFloat = c.a === undefined || c.a === null ? 1 : c.a;
  const a = Math.max(0, Math.min(255, Math.round(aFloat * 255)));
  return new Color({ r: r, g: g, b: b, a: a });
}

function makeGradient(g) {
  if (!g || !g.colorStops || g.colorStops.length < 2) return null;
  try {
    const lg = new LinearGradient();
    const stops = [];
    for (let i = 0; i < g.colorStops.length; i++) {
      const s = g.colorStops[i];
      const col = makeColor(s.color);
      if (col) {
        stops.push({
          stop: Math.max(0, Math.min(1, Number(s.stop) || 0)),
          color: col,
        });
      }
    }
    if (stops.length < 2) return null;
    lg.colorStops = stops;
    lg.setEndPoints(g.startX, g.startY, g.endX, g.endY);
    return lg;
  } catch (_) {
    return null;
  }
}

function normalizeFontStyleForFamily(family, style) {
  const f = String(family || '').toLowerCase();
  const s = String(style || 'Regular');
  if (f === 'segoe ui') {
    if (s === 'Medium') return 'Semibold';
    if (s === 'Medium Italic') return 'Semibold Italic';
  }
  return s;
}

function applyStroke(shape, node) {
  if (node.stroke && node.strokeWidth > 0) {
    const col = makeColor(node.stroke);
    if (col) {
      shape.stroke = col;
      shape.strokeWidth = Math.max(0.5, node.strokeWidth);
      shape.strokeEnabled = true;
      if (GraphicNode && GraphicNode.INNER_STROKE && node.type !== 'path' && node.type !== 'line') {
        try {
          shape.strokePosition = GraphicNode.INNER_STROKE;
        } catch (_) {}
      }
      if (node.strokeCap && GraphicNode) {
        try {
          if (node.strokeCap === 'round') shape.strokeEndCaps = GraphicNode.STROKE_CAP_ROUND;
          else if (node.strokeCap === 'square') shape.strokeEndCaps = GraphicNode.STROKE_CAP_SQUARE;
          else shape.strokeEndCaps = GraphicNode.STROKE_CAP_BUTT;
        } catch (_) {}
      }
      if (node.strokeJoin && GraphicNode) {
        try {
          if (node.strokeJoin === 'round') shape.strokeJoins = GraphicNode.STROKE_JOIN_ROUND;
          else if (node.strokeJoin === 'bevel') shape.strokeJoins = GraphicNode.STROKE_JOIN_BEVEL;
          else shape.strokeJoins = GraphicNode.STROKE_JOIN_MITER;
        } catch (_) {}
      }
      return;
    }
  }
  shape.strokeEnabled = false;
}

function applyEffects(shape, node) {
  if (node.shadow && node.shadow.color) {
    try {
      const shadowColor = makeColor(node.shadow.color);
      if (shadowColor) {
        shape.shadow = new Shadow(
          node.shadow.x || 0,
          node.shadow.y || 0,
          Math.max(0, node.shadow.blur || 0),
          shadowColor,
          true
        );
      }
    } catch (_) {}
  }

  if (node.backdropBlur && node.backdropBlur > 0) {
    try {
      shape.blur = new Blur(Math.min(50, node.backdropBlur), 0, 1, true, true);
    } catch (_) {}
  }

  if (typeof node.opacity === 'number' && node.opacity >= 0 && node.opacity < 1) {
    try {
      shape.opacity = Math.max(0, Math.min(1, node.opacity));
    } catch (_) {}
  }
}

function applyFill(shape, node, imageFillMap) {
  if (node.type === 'image' && node._imageKey && imageFillMap[node._imageKey]) {
    shape.fill = imageFillMap[node._imageKey];
    shape.fillEnabled = true;
    return;
  }
  if (node.gradient) {
    const grad = makeGradient(node.gradient);
    if (grad) {
      shape.fill = grad;
      shape.fillEnabled = true;
      return;
    }
  }
  if (node.fill) {
    const col = makeColor(node.fill);
    if (col) {
      shape.fill = col;
      shape.fillEnabled = true;
      return;
    }
  }
  shape.fillEnabled = false;
}

function buildLeafNode(node, parent, imageFillMap, ctx) {
  if (!node || !node.type) return null;

  try {
    if (node.type === 'rect' || node.type === 'image') {
      const w = Math.max(1, Number(node.width) || 1);
      const h = Math.max(1, Number(node.height) || 1);
      const rect = new Rectangle();
      rect.name = node.name || (node.type === 'image' ? 'Image' : 'Rectangle');
      rect.width = w;
      rect.height = h;

      if (node.cornerRadii) {
        const maxR = Math.min(w, h) / 2;
        rect.cornerRadii = {
          topLeft: Math.min(maxR, Math.max(0, node.cornerRadii.topLeft || 0)),
          topRight: Math.min(maxR, Math.max(0, node.cornerRadii.topRight || 0)),
          bottomRight: Math.min(maxR, Math.max(0, node.cornerRadii.bottomRight || 0)),
          bottomLeft: Math.min(maxR, Math.max(0, node.cornerRadii.bottomLeft || 0)),
        };
      }

      applyFill(rect, node, imageFillMap);
      applyStroke(rect, node);
      applyEffects(rect, node);

      parent.addChild(rect);
      rect.placeInParentCoordinates({ x: 0, y: 0 }, { x: node.x || 0, y: node.y || 0 });

      if (node.rotation && Math.abs(node.rotation) > 0.2) {
        try {
          rect.rotateAround(node.rotation, rect.localCenterPoint);
        } catch (_) {}
      }
      ctx.createdCount++;
      return rect;
    }

    if (node.type === 'ellipse') {
      const rx = Math.max(0.5, (Number(node.width) || 1) / 2);
      const ry = Math.max(0.5, (Number(node.height) || 1) / 2);
      const ellipse = new Ellipse();
      ellipse.name = node.name || 'Ellipse';
      ellipse.radiusX = rx;
      ellipse.radiusY = ry;

      applyFill(ellipse, node, imageFillMap);
      applyStroke(ellipse, node);
      applyEffects(ellipse, node);

      parent.addChild(ellipse);
      const lb = ellipse.localBounds;
      ellipse.placeInParentCoordinates({ x: lb.x, y: lb.y }, { x: node.x || 0, y: node.y || 0 });
      ctx.createdCount++;
      return ellipse;
    }

    if (node.type === 'line') {
      const line = new Line();
      line.name = node.name || 'Line';
      line.setStartEnd(node.startX || 0, node.startY || 0, node.endX || 0, node.endY || 0);
      applyStroke(line, node);
      applyEffects(line, node);
      parent.addChild(line);
      ctx.createdCount++;
      return line;
    }

    if (node.type === 'path') {
      if (!node.pathData) return null;
      const path = new Path();
      path.name = node.name || 'Vector Path';
      path.pathData = node.pathData;
      applyFill(path, node, imageFillMap);
      applyStroke(path, node);
      applyEffects(path, node);
      parent.addChild(path);
      ctx.createdCount++;
      return path;
    }

    if (node.type === 'text') {
      if (!node.text || !String(node.text).length) return null;
      const str = String(node.text);
      const text = new Text();
      text.name = node.name || str.slice(0, 28);
      text.text = str;

      const fontSize = Math.max(1, Number(node.fontSize) || 14);
      const fill = makeColor(node.color) || new Color('#111827');
      const family = node.fontFamily || 'Segoe UI';
      const styleName = normalizeFontStyleForFamily(family, node.fontStyle || 'Regular');

      const styleRange = {
        length: str.length,
        fill: fill,
        fontFamily: family,
        fontStyle: styleName,
        fontSize: fontSize,
        charSpacing: Number(node.charSpacing) || 0,
        underline: Boolean(node.underline),
        strikethrough: Boolean(node.strikethrough),
      };

      try {
        text.styleRanges = [styleRange];
      } catch (_) {
        styleRange.fontFamily = 'Segoe UI';
        styleRange.fontStyle = 'Regular';
        text.styleRanges = [styleRange];
      }

      if (node.textAlign === 'center') text.textAlign = Text.ALIGN_CENTER;
      else if (node.textAlign === 'right') text.textAlign = Text.ALIGN_RIGHT;
      else text.textAlign = Text.ALIGN_LEFT;

      if (node.lineSpacing && node.lineSpacing > 0) {
        try {
          text.lineSpacing = node.lineSpacing;
        } catch (_) {}
      }

      if (node.isMultiLine || node.textAlign !== 'left') {
        const boxW = Math.ceil(Math.max(12, (Number(node.width) || 40) + 6));
        const boxH = Math.ceil(Math.max((Number(node.height) || fontSize * 1.4) + 8, fontSize * 1.45));
        try {
          text.areaBox = { width: boxW, height: boxH };
        } catch (_) {}
      }

      if (typeof node.opacity === 'number' && node.opacity < 1) {
        try {
          text.opacity = Math.max(0, Math.min(1, node.opacity));
        } catch (_) {}
      }

      parent.addChild(text);
      const lb = text.localBounds;
      text.placeInParentCoordinates({ x: lb.x, y: lb.y }, { x: node.x || 0, y: node.y || 0 });
      ctx.createdCount++;
      return text;
    }
  } catch (err) {
    ctx.errors.push((node.name || node.type) + ': ' + (err && err.message ? err.message : String(err)));
  }

  return null;
}

/**
 * Recursively builds nodes into `parent` and returns an array of created XD SceneNodes.
 * Attempts native XD grouping via `commands.group()` when permitted by the edit context;
 * if grouping is disallowed in the current edit context, leaves clean z-ordered layers intact.
 */
function buildNodesIntoParent(nodes, parent, selection, imageFillMap, ctx, parentGroupName) {
  const created = [];
  if (!Array.isArray(nodes)) return created;

  for (let i = 0; i < nodes.length; i++) {
    const node = nodes[i];
    if (!node || !node.type) continue;

    if (node.type === 'group') {
      const groupName = node.name || 'Group';
      const childSceneNodes = buildNodesIntoParent(
        node.children || [],
        parent,
        selection,
        imageFillMap,
        ctx,
        groupName
      );

      if (childSceneNodes.length === 0) continue;

      let groupedNode = null;
      if (childSceneNodes.length >= 2 && ctx.canGroup && commands && typeof commands.group === 'function') {
        try {
          selection.items = childSceneNodes;
          commands.group();
          if (selection.items && selection.items.length === 1) {
            groupedNode = selection.items[0];
            groupedNode.name = groupName;
            if (typeof node.opacity === 'number' && node.opacity < 1) {
              try {
                groupedNode.opacity = Math.max(0, Math.min(1, node.opacity));
              } catch (_) {}
            }
          }
        } catch (_) {
          // XD editContext does not allow grouping here; disable further group attempts for speed
          ctx.canGroup = false;
          groupedNode = null;
        }
      }

      if (groupedNode) {
        created.push(groupedNode);
      } else {
        for (let k = 0; k < childSceneNodes.length; k++) {
          created.push(childSceneNodes[k]);
        }
      }
    } else {
      // If ungrouped fallback applies, prefix generic "Background" with its parent group name for clarity
      const leafSpec =
        parentGroupName && node.name === 'Background'
          ? Object.assign({}, node, { name: parentGroupName + ' Bg' })
          : node;
      const leaf = buildLeafNode(leafSpec, parent, imageFillMap, ctx);
      if (leaf) created.push(leaf);
    }
  }

  return created;
}

function findNextArtboardPosition(documentRoot) {
  let hasArtboards = false;
  let maxRight = 0;
  let firstTop = 0;

  documentRoot.children.forEach(function (child) {
    if (child instanceof Artboard) {
      const b = child.globalBounds;
      if (!hasArtboards) {
        hasArtboards = true;
        maxRight = b.x + b.width;
        firstTop = b.y;
      } else {
        if (b.x + b.width > maxRight) maxRight = b.x + b.width;
      }
    }
  });

  if (!hasArtboards) {
    return { x: 0, y: 0 };
  }
  return { x: Math.round(maxRight + 80), y: Math.round(firstTop) };
}

function buildDesignInDocument(selection, documentRoot, payload, imageFillMap) {
  const abSpec = payload.artboard || {};
  const abWidth = Math.max(100, Math.round(abSpec.width || 1440));
  const abHeight = Math.max(100, Math.round(abSpec.height || 900));
  const abName = abSpec.name || 'HTML Design';
  const children = payload.children || [];

  const ctx = {
    createdCount: 0,
    errors: [],
    canGroup: true,
  };

  const canCreateArtboard = selection.insertionParent === documentRoot;

  if (canCreateArtboard) {
    const artboard = new Artboard();
    artboard.name = abName;
    artboard.width = abWidth;
    artboard.height = abHeight;

    if (abSpec.gradient) {
      const grad = makeGradient(abSpec.gradient);
      artboard.fill = grad || makeColor(abSpec.fill) || new Color('#FFFFFF');
    } else {
      artboard.fill = makeColor(abSpec.fill) || new Color('#FFFFFF');
    }

    const pos = findNextArtboardPosition(documentRoot);
    documentRoot.addChild(artboard);
    artboard.placeInParentCoordinates({ x: 0, y: 0 }, pos);

    // Note: when editContext is documentRoot, commands.group() on children inside artboard
    // may be restricted by XD; buildNodesIntoParent handles this gracefully.
    buildNodesIntoParent(children, artboard, selection, imageFillMap, ctx, '');

    try {
      selection.items = [artboard];
    } catch (_) {}

    return {
      targetNode: artboard,
      createdArtboard: true,
      createdCount: ctx.createdCount,
      errors: ctx.errors,
    };
  }

  // User has selected inside an existing Artboard / Group
  const targetParent = selection.insertionParent;
  const createdNodes = [];

  const bg = new Rectangle();
  bg.name = abName + ' Background';
  bg.width = abWidth;
  bg.height = abHeight;
  if (abSpec.gradient) {
    bg.fill = makeGradient(abSpec.gradient) || makeColor(abSpec.fill) || new Color('#FFFFFF');
  } else {
    bg.fill = makeColor(abSpec.fill) || new Color('#FFFFFF');
  }
  bg.strokeEnabled = false;
  targetParent.addChild(bg);
  bg.placeInParentCoordinates({ x: 0, y: 0 }, { x: 0, y: 0 });
  createdNodes.push(bg);
  ctx.createdCount++;

  const childNodes = buildNodesIntoParent(children, targetParent, selection, imageFillMap, ctx, '');
  for (let i = 0; i < childNodes.length; i++) {
    createdNodes.push(childNodes[i]);
  }

  let finalTarget = bg;
  if (createdNodes.length >= 2 && commands && typeof commands.group === 'function') {
    try {
      selection.items = createdNodes;
      commands.group();
      if (selection.items && selection.items.length === 1) {
        finalTarget = selection.items[0];
        finalTarget.name = abName;
      }
    } catch (_) {}
  }

  return {
    targetNode: finalTarget,
    createdArtboard: false,
    createdCount: ctx.createdCount,
    errors: ctx.errors,
  };
}

module.exports = {
  prepareImageFills: prepareImageFills,
  buildDesignInDocument: buildDesignInDocument,
};
