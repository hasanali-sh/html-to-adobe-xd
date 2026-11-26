/**
 * Simulates Adobe XD's scenegraph / commands / uxp APIs to execute xd-plugin/builder.js
 * directly against real extractor outputs and catch any JS runtime bugs before XD reload.
 */

const Module = require('module');
const path = require('path');
const { convertHtmlToDesignTree } = require('../engine/extractor');
const { closeBrowser } = require('../engine/browser');
const PRESETS = require('../engine/presets');

class MockNode {
  constructor(kind) {
    this.kind = kind;
    this.name = '';
    this.children = [];
    this.localBounds = { x: 0, y: 0, width: 100, height: 100 };
    this.globalBounds = { x: 0, y: 0, width: 100, height: 100 };
    this.localCenterPoint = { x: 50, y: 50 };
  }
  addChild(child) {
    this.children.push(child);
  }
  placeInParentCoordinates(reg, pt) {
    this._placed = { reg, pt };
    this.globalBounds = { x: pt.x, y: pt.y, width: this.width || 100, height: this.height || 100 };
  }
  rotateAround() {}
}

class Artboard extends MockNode { constructor() { super('Artboard'); } }
class Rectangle extends MockNode { constructor() { super('Rectangle'); } }
class Ellipse extends MockNode { constructor() { super('Ellipse'); } }
class Line extends MockNode { constructor() { super('Line'); } setStartEnd() {} }
class Path extends MockNode { constructor() { super('Path'); } }
class Text extends MockNode { constructor() { super('Text'); } }
Text.ALIGN_LEFT = 'left';
Text.ALIGN_CENTER = 'center';
Text.ALIGN_RIGHT = 'right';

class Color { constructor(v) { this.v = v; } }
class LinearGradient { setEndPoints() {} }
class Shadow { constructor(...a) { this.a = a; } }
class Blur { constructor(...a) { this.a = a; } }
class ImageFill { constructor(v) { this.v = v; } }
const GraphicNode = {
  INNER_STROKE: 'inner',
  STROKE_CAP_ROUND: 'round',
  STROKE_CAP_SQUARE: 'square',
  STROKE_CAP_BUTT: 'butt',
  STROKE_JOIN_ROUND: 'round',
  STROKE_JOIN_BEVEL: 'bevel',
  STROKE_JOIN_MITER: 'miter',
};

const origLoad = Module._load;
Module._load = function (request, parent, isMain) {
  if (request === 'scenegraph') {
    return { Artboard, Rectangle, Ellipse, Line, Path, Text, Color, LinearGradient, Shadow, Blur, ImageFill, GraphicNode };
  }
  if (request === 'commands') {
    return {
      group() {
        throw new Error('Mock editContext disallow group');
      },
    };
  }
  if (request === 'uxp') {
    return {
      storage: {
        formats: { binary: 'binary' },
        localFileSystem: {
          async getTemporaryFolder() {
            return {
              async createFile() {
                return { async write() {} };
              },
            };
          },
        },
      },
    };
  }
  return origLoad.apply(this, arguments);
};

const builder = require(path.join(__dirname, '..', 'xd-plugin', 'builder.js'));

async function main() {
  for (const preset of PRESETS) {
    const payload = await convertHtmlToDesignTree({
      html: preset.html,
      css: preset.css,
      width: preset.width,
      height: preset.height,
      autoHeight: true,
      artboardName: preset.label,
    });

    const documentRoot = new MockNode('Root');
    const selection = { insertionParent: documentRoot, items: [] };
    const imageFillMap = await builder.prepareImageFills(payload.children);
    const res = builder.buildDesignInDocument(selection, documentRoot, payload, imageFillMap);

    if (!res.createdArtboard || res.createdCount < 5 || res.errors.length > 0) {
      throw new Error(`Builder test failed for "${preset.label}": ${JSON.stringify(res)}`);
    }
    console.log(
      `  [PASS] Builder "${preset.label}" -> ${res.createdCount} XD layers created in Artboard (${res.errors.length} errors)`
    );
  }
  await closeBrowser();
  console.log('\nBuilder mock tests passed!');
}

main().catch(async (err) => {
  console.error('[FAIL]', err);
  await closeBrowser();
  process.exit(1);
});
