# HTML to XD

Convert any **HTML & CSS** code directly into **native, editable Adobe XD layers** — artboards, shapes, gradients, shadows, typography, form fields, images, and vector SVG icons — completely offline and without needing the Adobe Plugin Marketplace.

---

## How It Works

Adobe XD's built-in UXP engine cannot render modern CSS layouts (Flexbox, CSS Grid, Tailwind CSS, gradients, shadows, or SVG viewBoxes) on its own. **HTML to XD** solves this with a clean two-part local bridge:

```
┌──────────────────────────────┐     HTTP (127.0.0.1:4829)     ┌──────────────────────────────────┐
│     Adobe XD Plugin Panel    │ ────────────────────────────► │   Local Layout Engine (Node.js)  │
│  • Paste HTML / CSS or open  │                               │  • Headless Chrome / Edge / Brave│
│    an .html file             │ ◄──────────────────────────── │  • Computes exact geometry,      │
│  • Builds native XD layers   │   Structured Design Tree JSON │    styles, fonts, SVGs & images  │
└──────────────────────────────┘                               └──────────────────────────────────┘
```

1. **You paste HTML/CSS** (or open an `.html` file) inside the **HTML to XD** panel in Adobe XD.
2. **The local Node.js engine** renders it in headless Chrome/Edge/Brave and extracts pixel-accurate positions, styles, text boxes, vector SVG primitives, and images.
3. **The Adobe XD plugin** constructs real, editable XD layers on a new Artboard in a single undoable action (`Ctrl+Z` / `Cmd+Z`).

---

## Features

- **Real Modern CSS Support:** Flexbox, CSS Grid, inline styles, `<style>` blocks, separate CSS tab, Tailwind CSS CDN, responsive viewports.
- **Native Editable XD Layers:**
  - **Artboards** placed automatically without overlapping existing artboards
  - **Rectangles & Ellipses** with individual corner radii, solid fills, `linear-gradient`, `box-shadow`, `backdrop-filter: blur(...)`, opacity, and rotation
  - **Borders & Dividers** with uniform inner strokes plus single-side borders (`border-bottom`, `border-left`, etc.)
  - **Editable Typography** with resolved font family, weight/style, size, color, alignment, line spacing, letter spacing, underline, and strikethrough
  - **Form Controls** (`<input>`, `<textarea>`, `<select>`, `<button>`) including placeholder and value text
  - **Inline SVG Icons** converted into editable XD vector `Path`, `Ellipse`, `Rectangle`, and `Line` shapes (with automatic 2× PNG fallback for complex SVG filters/masks)
  - **Images** (`<img>` and CSS `background-image: url(...)`) embedded as native `ImageFill` layers
- **Minimalist Plugin UI:** Mobile (`390×844`), Tablet (`768×1024`), Desktop (`1440×900`), or custom dimensions, auto-height toggle, `.html`/`.css` file picker, and built-in starter templates.
- **100% Local & Private:** Runs on `127.0.0.1:4829` — your code and designs never leave your machine.

---

## System Requirements

| Requirement | Details |
| :--- | :--- |
| **Operating System** | Windows 10 / 11 (or macOS with Adobe XD) |
| **Adobe XD** | Adobe XD v21.0 or newer (with **Plugins → Development (Legacy)** support) |
| **Node.js** | **Node.js v18.0.0+** (LTS recommended — [nodejs.org](https://nodejs.org)) |
| **Browser** | Any Chromium browser installed locally: **Google Chrome**, **Microsoft Edge**, or **Brave** (no extra browser download required) |

---

## Installation & Setup

### Option A — Quick Setup (Windows, Recommended)

1. **Clone or download** this repository:
   ```bash
   git clone https://github.com/<your-username>/html-to-xd.git
   cd html-to-xd
   ```
2. **Install the plugin into Adobe XD:**
   - Double-click **`Install Plugin.bat`** (automatically installs dependencies, generates icons, and copies `xd-plugin` into Adobe XD's `develop` folder).
3. **Start the local layout engine:**
   - Double-click **`Start Engine.bat`** and keep the terminal window open in the background.
   - You should see:
     ```text
     ==========================================
      HTML to XD  |  Local Layout Engine v1.0
     ==========================================
      Listening : http://127.0.0.1:4829
      Browser   : Google Chrome
      Status    : Ready (Headless browser warm)
     ```
4. **Load the plugin in Adobe XD:**
   - Open **Adobe XD**.
   - Press **`Shift + Ctrl + R`** (or click **Plugins → Development → Reload Plugins (Legacy)**).
   - Open the **Plugins** sidebar (bottom-left puzzle/plug icon) and click **`HTML to XD`**.

---

### Option B — CLI Setup (Windows & macOS)

```bash
git clone https://github.com/<your-username>/html-to-xd.git
cd html-to-xd
npm install
npm run install-plugin
npm start
```

Then in Adobe XD:
- Press **`Shift + Ctrl + R`** (Windows) or **`Shift + Cmd + R`** (macOS).
- Open **Plugins → HTML to XD**.

> **Custom Adobe XD Develop Folder:** If the installer cannot auto-detect your Adobe XD `develop` folder, open Adobe XD → **Plugins → Development → Show Develop Folder (Legacy)**, copy the folder path, and run:
> ```bash
> npm run install-plugin -- "/path/to/your/develop"
> ```

---

## How to Use

1. Confirm the status badge in the top-right corner of the **HTML to XD** panel shows a green **`● Ready`** dot. *(If it shows `● Offline`, start `Start Engine.bat` / `npm start` and click **Refresh**.)*
2. Set an **Artboard Name** and choose a viewport preset (**Mobile**, **Tablet**, **Desktop**) or enter custom `W × H` dimensions.
3. Add your code using any of these options:
   - Paste HTML (with inline styles or `<style>` tags) into the **HTML** tab.
   - Optionally put extra styles in the **CSS** tab.
   - Click **Open File** to load a local `.html` or `.css` file.
   - Pick a built-in **Template** (`Mobile Login`, `SaaS Landing`, `Pricing Card`) to test right away.
4. Click **Generate Design**.

> **Tip:** Deselect all layers (click empty canvas) before generating to create a **new Artboard**. If you have an element selected inside an existing Artboard, the plugin inserts the generated design inside that Artboard instead.

---

## Configuration (Optional)

Environment variables supported by the local engine:

| Variable | Default | Description |
| :--- | :--- | :--- |
| `CHROME_PATH` | Auto-detected | Full path to `chrome.exe`, `msedge.exe`, `brave.exe`, or macOS Chromium binary |
| `HTML_TO_XD_PORT` | `4829` | Local HTTP port (if changed, also update `ENGINE_URL` in `xd-plugin/main.js` and re-run `npm run install-plugin`) |

---

## Testing

Verify both the headless browser extractor and the Adobe XD scenegraph builder locally:

```bash
npm test
npm run test:builder
```

---

## Troubleshooting

- **Plugin does not appear in Adobe XD:**
  - Make sure you pressed **`Shift + Ctrl + R`** (or restarted Adobe XD) after running `Install Plugin.bat` / `npm run install-plugin`.
  - Verify `html-to-xd/manifest.json` exists inside the folder opened by **Plugins → Development → Show Develop Folder (Legacy)**.
- **Panel shows `● Offline`:**
  - Make sure `Start Engine.bat` (or `npm start`) is running, then click **Refresh** inside the panel.
  - Check `http://127.0.0.1:4829/health` in your browser — it should return `{"ok":true,...}`.
- **`No Chromium-based browser found`:**
  - Install Google Chrome or Microsoft Edge, or set `CHROME_PATH` to your browser executable before running `npm start`.
- **Fonts look slightly different in XD:**
  - Adobe XD can only render fonts installed on your OS. Web fonts not installed locally fall back to system fonts (`Segoe UI` / `Georgia` / `Consolas`). Install the Google Font locally for a 1:1 typography match.

---

## Project Structure

```text
html-to-xd/
├── engine/
│   ├── browser.js        # Auto-detects Chrome/Edge/Brave & manages warm headless instance
│   ├── extractor.js      # DOM/CSS/SVG/image layout extractor running inside Chromium
│   ├── presets.js        # Built-in starter UI templates
│   └── server.js         # Local HTTP bridge server (127.0.0.1:4829)
├── xd-plugin/
│   ├── manifest.json     # Adobe XD Legacy UXP plugin manifest
│   ├── main.js           # Minimalist XD plugin panel UI & bridge client
│   ├── builder.js        # Adobe XD Scenegraph layer builder
│   └── images/           # Plugin icons (24x24, 48x48)
├── scripts/
│   ├── install-plugin.js # Copies plugin into Adobe XD's develop folder
│   ├── make-icons.js     # Generates minimalist PNG plugin icons
│   ├── test-engine.js    # End-to-end extraction & HTTP API test suite
│   └── test-builder.js   # Mock Adobe XD scenegraph builder test suite
├── Start Engine.bat      # Windows 1-click engine launcher
├── Install Plugin.bat    # Windows 1-click plugin installer
├── package.json
├── .gitignore
└── LICENSE
```

---

## License

Released under the [MIT License](LICENSE).
