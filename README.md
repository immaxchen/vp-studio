# VP Studio — Visual Python Studio

A 100% browser-based visual Python IDE inspired by **Visual Studio** and **[WebVB Studio](https://app.webvbstudio.com/)**, built for creating form-based applications in real, idiomatic **Python 3.12** — zero installation, zero login, hostable directly on GitHub Pages.

**Live Site (GitHub Pages)**: https://immaxchen.github.io/vp-studio/  
**User Documentation**: [User Guide & Controls Reference](docs/USER_GUIDE.md)

![VP Studio IDE](docs/screenshot.png)

---

## Major Features

- **Visual Form Designer & True Containers**: Drag-and-drop **25 controls** across Common, Input (including `FilePicker`), Visual/Containers (true parent-child **`GroupBox`** with auto-grouped `RadioButton`s, **`Panel`** with `auto_scroll`, multi-page **`TabControl`**, 2D **`Canvas`** with pixel & PNG export), Data (`Table`, live SVG `Chart`), and System (`Timer`, Scratch-style **`Sound`** audio player + **`Music`** synth/melody player, `Storage`). Includes dot grid, snap-to-grid, alignment guides, 8-handle resize, drag-in/out reparenting, and collapsible container trees.
- **Idiomatic Python 3.12 (`vp` SDK) + Package Manager + Project Resources & Media Optimizer**: Runs full CPython via CDN **Pyodide** with a **Package Manager** (330+ Pyodide libraries like `pandas`, `numpy`, `matplotlib`, `pillow`, `scipy`) and **Embedded Project Resources** (`resources.path()`, `resources.text()`, `resources.bytes()`) featuring a Google Drive-style **Browser Save Space** quota bar, **Browser Storage Manager**, interactive **Image/Audio Optimizer** (form-aware resize, crop, waveform trim, JPG/WebP/MP3 compression & live preview), and **Sound/Music Property Inspector previews** (with built-in **Piano** note/melody composer & copyable Python snippets). Uses clean `snake_case` properties, `@form.btn_add.on_click` decorators, reactive Python lists, `upload_file()` / `download_file()` + virtual disk I/O, unified media resolution for `Image`/`Sound`/`Canvas`, `async def` + `await sleep(...)`, multi-form navigation, and shared `.py` modules.
- **Beginner-Friendly Coding Habits**:
  - **Prompt-to-Name & Smart Rename Everywhere**: Prompts for meaningful `snake_case` names on placement and automatically refactors references when renaming Controls, Forms, Modules, or Project Resources (including code imports, `app.show(...)`, `resources.path(...)`, control `src` paths, and breakpoints).
  - **Format Document & Live IntelliSense**: Built-in PEP 8 Python formatter (`Shift+Alt+F`), Auto-Import, local variable/function & f-string `{...}` autocomplete, plus live `inspect`-backed completions for stdlib & installed packages (e.g. `import pandas as pd` → `pd.read_csv`).
- **Interactive Python Debugger**: Set red breakpoints directly in Monaco's gutter, pause execution, step line-by-line (`Continue`, `Step Over`, `Step Into`, `Step Out`), and inspect live **Local Variables** & **Call Stack** — working 100% statically on GitHub Pages.
- **Start Window, Multi-Slot Storage & Single-HTML Export**:
  - Word/PowerPoint-style **Start Window** with named browser save slots (`localStorage`), duplicate-name & unsaved-changes protection, and **9 balanced `.vpproj` starter templates** covering **100% of all 25 controls** (including **Daily Habit Journal** with `TabControl` + scrollable `Panel`, **Mochi Pet Care** with embedded SVG+WAV resources + `Sound` + `Music`, **Mini Paint Studio** with PNG export, and **CSV Data Studio** using `pandas` + `FilePicker`).
  - Portable `.vpproj` download/upload bundling UI, embedded resources, forms, modules & package dependencies.
  - **Export Standalone `.html`** — double-click the exported file to run in any browser (complete with auto-loading project packages and a toggleable `>_ Console` drawer).

---

## Quick Start (Local Development)

```bash
npm install
npm run dev                   # Start local dev server (http://localhost:5173)
npm test                      # Run Vitest unit & layout consistency tests
npx playwright install chromium  # One-time browser setup for E2E tests
npm run test:e2e              # Run Playwright Designer vs Run/Debug layout parity E2E tests
npm run build                 # Type-check and build static dist/
```

### GitHub Pages Deployment
This repo includes `.github/workflows/deploy.yml` (`vite.config.ts` uses `base: './'`).  
In GitHub: **Settings → Pages → Build and deployment → Source → GitHub Actions** to auto-deploy on every push to `main`.

---

## Project Architecture (Maintainer Guide)

### High-Level Overview

```mermaid
flowchart TB
    subgraph IDE["IDE Shell (React 19 + TS + Tailwind + Zustand)"]
        UI["Toolbox / FormDesigner / Monaco CodeEditor\nProjectExplorer / PropertyInspector / ConsolePanel"]
        Store[("useProjectStore\n(VPProject + Undo/Redo + Debug State)")]
        Storage["storageService.ts\n(localStorage Slots + .vpproj)"]
        Exporter["htmlExporter.ts\n(Bundles Project + ?raw Runtime)"]
    end

    subgraph Runtime["Unified Runtime (Zero-React, Shared by IDE & Exported HTML)"]
        Engine["runtimeEngine.js + runtimeStyles.css"]
        Pyodide["Pyodide CPython 3.12 (jsDelivr CDN)"]
        SDK["vpSdk.py (`vp` module)"]
        Dbg["vpDebugger.py (AST Async Debugger)"]
    end

    UI <--> Store
    Store <--> Storage
    Store --> Exporter
    Store -- "Run / Debug" --> Engine
    Exporter -- "Embeds inline" --> Engine
    Engine <--> Pyodide
    Pyodide --> SDK
    Pyodide --> Dbg
```

### Key Technical Decisions

1. **Main-Thread Pyodide via CDN (`src/runtime/pyodideManager.ts`)**:
   - GitHub Pages cannot serve custom `COOP`/`COEP` headers required for `SharedArrayBuffer`, and double-clicked local `file://` HTML files cannot spawn cross-origin workers reliably.
   - Running Pyodide on the main thread works identically on GitHub Pages and exported `file://` HTML files, enables instant synchronous DOM updates (`form.lbl_1.text = "Hi"`), supports synchronous `alert()`/`confirm()`/`prompt()`, and supports `async def` handlers via Python's `asyncio`.
   - In the IDE, Pyodide initializes once in the background; subsequent **Run** clicks reset `/vp_workspace` + `sys.modules` and mount in < 50ms.
2. **Single Source of Truth Between IDE Run & Exported `.html`**:
   - `src/runtime/runtimeEngine.js`, `src/runtime/runtimeStyles.css`, and `src/runtime/vpSdk.py` have **zero React dependencies**.
   - The IDE imports `mountVpApp` directly from `runtimeEngine.js`, while `htmlExporter.ts` imports the exact same files via Vite's `?raw` suffix and inlines them into the exported `.html` file.
3. **AST Async-Instrumentation Debugger (`src/runtime/vpDebugger.py`)**:
   - When **Debug** mode is active, `compile_instrumented()` parses each form with CPython's built-in `ast` module, converts eligible `def` functions into `async def` (skipping functions passed as bare sync callbacks), rewrites direct calls to `await`, and injects `await __vp_dbg__.step(file, func, lineno, locals())` while preserving original line numbers.
   - Pausing awaits an `asyncio.Future`, keeping the browser UI responsive for stepping and inspecting locals without `SharedArrayBuffer`.
4. **Multi-Form Isolation**:
   - Before `exec()`ing each form's code in its own module namespace, `vp._set_current_form(form_id)` sets `vp.form` to that form's `FormProxy`, so `from vp import form` cleanly binds each form to its own proxy without collisions.

### Folder Map

```text
src/
├── types/project.ts            # Versioned VPProject, FormDef, ControlDef (parentId/tabIndex), ModuleDef, ResourceDef
├── controls/
│   ├── registry.ts             # Single metadata source for all 25 controls (props, events, methods)
│   └── renderPreview.tsx       # Design-time visual rendering inside FormDesigner
├── runtime/
│   ├── vpSdk.py                # Python `vp` module (form, app, resources, Controls, Sound/Music, upload/download_file)
│   ├── vpDebugger.py           # AST async-instrumentation debugger
│   ├── runtimeEngine.js (+d.ts)# Zero-React DOM/Canvas/SVG/WebAudio runtime & Pyodide FS bridge
│   ├── runtimeStyles.css       # Scoped styles shared by IDE Preview & Exported HTML
│   ├── pyodideManager.ts       # Singleton CDN Pyodide loader
│   ├── packageManager.ts       # Pyodide lock catalog fetcher, pre-loader & live `inspect` introspection
│   └── htmlExporter.ts         # Single-file standalone .html builder (with toggleable console & packages)
├── store/
│   ├── useProjectStore.ts      # Zustand store (forms, modules, packages, resources, undo/redo, rename, debug state)
│   └── storageService.ts       # Multi-slot localStorage CRUD & .vpproj JSON import/export
├── templates/
│   ├── index.ts                # Loads built-in starter templates via Vite `?raw`
│   └── projects/*.vpproj       # Editable starter templates stored as real .vpproj files
├── utils/
│   ├── codeGen.ts              # Identifier validation, auto-import, event scaffolder, smart rename
│   ├── pythonFormatter.ts      # Safe PEP 8 Python formatter (Shift+Alt+F & Format button)
│   ├── storageQuota.ts         # Browser localStorage quota breakdown, fit checks & cleanup helpers
│   ├── mediaOptimizer.ts       # Client-side image crop/resize/JPG/WebP & lazy MP3 audio trim/encoder
│   └── monacoConfig.ts         # CDN Monaco loader, Formatter & IntelliSense (form.*, locals, f-strings, pkgs, resources)
└── components/                 # IDE layout, Designer, Monaco host, Inspector (with Sound/Music Piano preview), Console, Resource/Storage/Optimize Modals
e2e/
└── layout-consistency.spec.ts  # Offline Playwright E2E verifying Designer vs Run/Debug coordinate parity across all controls
```

### How to Add a New Control

Adding a new control touches 4 well-scoped places:
1. **Schema & Metadata**: Add the new type union member in `src/types/project.ts` and register its defaults, properties, events, and methods in `src/controls/registry.ts` (this automatically wires Toolbox, NameControlModal, PropertyInspector, Monaco IntelliSense, and the registry-driven consistency tests).
2. **Toolbox Icon & Design Preview**: Add its icon in `src/components/Toolbox.tsx` and design-time preview in `src/controls/renderPreview.tsx`.
3. **Runtime Renderer**: Add its live DOM element creation and property update cases in `src/runtime/runtimeEngine.js` (and `callControlMethod` if it has custom methods).
4. **Python Proxy (if custom methods needed)**: Add a `ControlProxy` subclass in `src/runtime/vpSdk.py` and map it in `_create_control_proxy()`.

Run `npm test` and `npm run test:e2e` to automatically verify Designer vs. Run/Debug layout parity for the new control.
