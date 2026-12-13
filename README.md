# VP Studio — Visual Python Studio

A 100% browser-based visual Python IDE inspired by **Visual Studio** and **[WebVB Studio](https://app.webvbstudio.com/)**, built for creating form-based applications in real, idiomatic **Python 3.12** — zero installation, zero login, hostable directly on GitHub Pages.

**Live Site (GitHub Pages)**: https://immaxchen.github.io/vp_studio/  
**User Documentation**: [User Guide & Controls Reference](docs/USER_GUIDE.md)

![VP Studio IDE](docs/screenshot.png)

---

## Major Features

- **Visual Form Designer**: Drag-and-drop **22 controls** across Common, Input, Visual/Layout, Data (`Table`, live SVG `Chart`, 2D `Canvas`), and System (`Timer`, Web Audio `Sound`, `Storage`) categories, complete with dot grid, snap-to-grid, smart alignment guides, 8-handle resize, multi-select, and zoom/fit controls.
- **Idiomatic Python 3.12 (`vp` SDK)**: Runs full CPython via CDN **Pyodide**. Uses clean `snake_case` properties, `@form.btn_add.on_click` decorators, reactive Python lists (`form.lst_tasks.items.append(...)`), `async def` + `await sleep(...)`, multi-form navigation (`app.show("quiz_form")`), and shared `.py` modules.
- **Beginner-Friendly Coding Habits**:
  - **Prompt-to-Name**: Prompts for a meaningful `snake_case` name when placing a control (with live Python identifier validation) instead of `Button1`/`TextBox1`.
  - **Smart Rename Refactoring**: Renaming a control in Properties automatically updates `form.<name>` references and generated handler names in code (integrated with Undo/Redo).
  - **Auto-Import & Monaco IntelliSense**: CDN Monaco Editor with live autocomplete for `form.<control>.<prop>`, `@form.<control>.on_<event>`, and `app.*`.
- **Interactive Python Debugger**: Set red breakpoints directly in Monaco's gutter, pause execution, step line-by-line (`Continue`, `Step Over`, `Step Into`, `Step Out`), and inspect live **Local Variables** & **Call Stack** — working 100% statically on GitHub Pages.
- **Start Window, Multi-Slot Storage & Single-HTML Export**:
  - Word/PowerPoint-style **Start Window** with named browser save slots (`localStorage`) and **6 built-in starter templates**.
  - Portable `.vpproj` download/upload bundling UI, base64 images, forms, and `.py` modules.
  - **Export Standalone `.html`** — double-click the exported file to run the app directly in any browser.

---

## Quick Start (Local Development)

```bash
npm install
npm run dev       # Start local dev server (http://localhost:5173)
npm test          # Run Vitest unit tests
npm run build     # Type-check and build static dist/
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
├── types/project.ts            # Versioned VPProject, FormDef, ControlDef, ModuleDef schemas
├── controls/
│   ├── registry.ts             # Single metadata source for all 22 controls (props, events, methods)
│   └── renderPreview.tsx       # Design-time visual rendering inside FormDesigner
├── runtime/
│   ├── vpSdk.py                # Python `vp` module (FormProxy, AppProxy, ControlProxy, ReactiveList)
│   ├── vpDebugger.py           # AST async-instrumentation debugger
│   ├── runtimeEngine.js (+d.ts)# Zero-React DOM/Canvas/SVG/WebAudio runtime & Pyodide bridge
│   ├── runtimeStyles.css       # Scoped styles shared by IDE Preview & Exported HTML
│   ├── pyodideManager.ts       # Singleton CDN Pyodide loader
│   └── htmlExporter.ts         # Single-file standalone .html builder
├── store/
│   ├── useProjectStore.ts      # Zustand store (forms, modules, undo/redo, rename refactor, debug state)
│   └── storageService.ts       # Multi-slot localStorage CRUD & .vpproj JSON import/export
├── templates/index.ts          # 6 built-in Pythonic starter templates
├── utils/
│   ├── codeGen.ts              # Identifier validation, auto-import, event scaffolder, smart rename
│   └── monacoConfig.ts         # CDN Monaco loader & VP Studio Python IntelliSense provider
└── components/                 # IDE layout, Designer, Monaco host, Inspector, Console & Modals
```

### How to Add a New Control

Adding a new control touches 4 well-scoped places:
1. **Schema & Metadata**: Add the new type union member in `src/types/project.ts` and register its defaults, properties, events, and methods in `src/controls/registry.ts` (this automatically wires Toolbox, NameControlModal, PropertyInspector, and Monaco IntelliSense).
2. **Toolbox Icon & Design Preview**: Add its icon in `src/components/Toolbox.tsx` and design-time preview in `src/controls/renderPreview.tsx`.
3. **Runtime Renderer**: Add its live DOM element creation and property update cases in `src/runtime/runtimeEngine.js` (and `callControlMethod` if it has custom methods).
4. **Python Proxy (if custom methods needed)**: Add a `ControlProxy` subclass in `src/runtime/vpSdk.py` and map it in `_create_control_proxy()`.
