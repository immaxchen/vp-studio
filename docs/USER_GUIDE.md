# VP Studio — User Guide

Welcome to **VP Studio (Visual Python Studio)**! Design form-based apps with drag-and-drop and bring them to life with real, idiomatic **Python 3.12** — 100% in your browser.

---

## 1. Quick Start

1. **Choose how to begin**: When VP Studio opens, the **Start Window** lets you pick one of **9 built-in Starter Templates**, open a saved browser slot, import a `.vpproj` file, or close the dialog to continue with your current project.
2. **Design your Form**: Drag controls from the left **Toolbox** onto the Form Designer (or click a control in the Toolbox, then click on the Form).
3. **Name every control clearly**: A **Name New Control** prompt appears when you place a control so you can give it a meaningful Python `snake_case` name (e.g. `btn_submit`, `txt_name`, `lbl_score`).
4. **Add Python code**: **Double-click** any control on the Form (or use the **Events** tab in Properties) to automatically generate its `@form.<name>.on_<event>` handler in the Code Editor.
5. **Run or Debug**: Press **Run (`F5`)** to test your app immediately, or **Debug (`Shift+F5`)** to step through breakpoints line by line.

> **Tip — Smart Rename Everywhere**: Renaming a **Control**, **Form**, **Python Module**, or **Project Resource** automatically updates all matching references across your forms, modules, control properties, and debugger breakpoints (`form.<name>`, `app.show(...)`, `app.forms[...]`, `import` / `from ... import`, `resources.path(...)`, and `/vp_resources/...`)!

---

## 2. Pythonic Programming Basics (`vp` Module)

Every form automatically imports helpers from `vp`:

```python
from vp import form, app, resources, alert, confirm, prompt, sleep, upload_file, download_file
```

### Form Properties & Events
Access the current form through `form`:

| Member | Type | Description |
| :--- | :--- | :--- |
| `form.title` | `str` | Window title bar caption |
| `form.width` / `form.height` | `int` | Form dimensions in pixels |
| `form.bg_color` | `str` | Form background color (hex or CSS color) |
| `@form.on_load` | event | Runs whenever this form is shown |
| `@form.on_close` | event | Runs right before switching away from or closing this form |
| `@form.on_key_down` | event `(key)` | Runs when a key is pressed (e.g. `"ArrowLeft"`, `"Enter"`, `"a"`) |

### Built-in Dialogs, File I/O & Async Sleep
- `alert(message, title="Message")` — Show a popup message box.
- `confirm(message, title="Confirm") -> bool` — Ask an OK/Cancel question (`True` / `False`).
- `prompt(message, default="") -> str | None` — Ask the user to type a value.
- `await sleep(seconds)` — Non-blocking pause inside an `async def` event handler.
- `await upload_file(accept="") -> UploadedFile | None` — Open the browser file picker; returns an object with `.name`, `.text`, `.bytes`, `.size`, and `.path` (mirrored on Pyodide's virtual disk for `open()` or `pandas.read_csv()`).
- `download_file(filename, content=None)` — Download text/bytes directly to the user's computer, OR omit `content` (`download_file("summary.csv")`) to download a file previously written to the virtual disk via `open()` or `df.to_csv()`.

```python
# Standard Python virtual-disk temp files + browser download:
with open("notes.txt", "w") as f:
    f.write("Hello from VP Studio!")
download_file("notes.txt")

# Or download text directly:
download_file("hello.txt", "Direct text download!")

# Or trigger upload inside an async handler:
@form.btn_import.on_click
async def import_text():
    f = await upload_file(".txt,.csv")
    if f:
        form.txa_notes.value = f.text
```

### Project Resources (`resources`)
Add images (`.png`, `.jpg`, `.webp`, `.svg`), audio clips (`.mp3`, `.wav`), or data files (`.csv`, `.json`, `.txt`) under **Project Explorer → Resources** — or click **Upload from PC** directly in an `Image` or `Sound` control's Properties panel (which automatically adds the file to Project Resources and selects it for you). All project resources are stored in one place (Browser Storage, `.vpproj`, and Exported `.html`) and automatically mounted on the virtual disk at `/vp_resources/`:

```python
from vp import form, resources

# One unified path model — works everywhere!
form.img_pet.src = resources.path("pet_happy.svg")       # Dynamic image swap
form.snd_chime.play(resources.path("chime.wav"))         # Custom audio clip (or set snd.src & call snd.play())
form.cvs_stage.image(10, 10, 80, 80, resources.path("hero.png"))
tips = resources.text("tip.txt")                         # Read embedded text
# Also works directly with open(resources.path(...)) or pandas.read_csv(resources.path(...))!
```

> **Unified Media Sources**: `Image.src`, `Sound.src` / `Sound.play(...)`, and `Canvas.image(...)` all accept **Project Resources** (`resources.path("...")` / `/vp_resources/...`), runtime uploaded files (`form.fpc_file.path`), virtual-disk files (`"chart.png"`), or external `https://` URLs!

> **Note — Save Space Limit & Media Optimization**: Browser storage has a limited total quota (**~4.5 MB** shared across all saved projects and app data in your browser), so embedded files cannot be too large — if the space meter reaches 100%, new uploads are paused until you free up space. Every image or audio upload opens the interactive **Media Optimizer**, where you can preview, **crop/resize images**, or **trim audio** — we strongly recommend using the default auto-optimization options for large files (compact JPG/WebP/MP3 sized to fit your form), while already-compact files default to **Upload As-Is**. Click **Manage** on the space bar (or **Browser Storage** in **Projects**) anytime to inspect saved project sizes or clear old `Storage` app data.

### Third-Party Packages (Package Manager)
Click the **Package icon** in the **Project Explorer** header (or `+ Add packages...`) to search and add any of the 330+ official Pyodide libraries (`pandas`, `numpy`, `matplotlib`, `pillow`, `scipy`, `sympy`, `scikit-learn`, `beautifulsoup4`, etc.).
- Packages are saved with your project (in Browser Storage, `.vpproj`, and Exported `.html`).
- Saving in the Package Manager immediately pre-loads packages in the background and enables live Monaco autocomplete (including `as` aliases like `import pandas as pd` → `pd.read_csv`).

### Multi-Form Apps & Shared `.py` Modules
Click **`+`** or the **file icon** in **Project Explorer** to add extra Forms or shared `.py` modules (e.g. `helpers.py`):

```python
# Share data across forms & navigate:
app.state["player"] = form.txt_name.value
app.state["score"] = 0
app.show("quiz_form")   # Switches to quiz_form and triggers its @form.on_load

# Close the running app:
app.close()

# Import functions/data from a shared module (e.g. helpers.py):
from helpers import calculate_grade
```

---

## 3. Controls Reference (All 25 Controls)

All visual controls share common geometry/visibility properties (`x`, `y`, `width`, `height`, `visible`).

### Common Controls

| Control | Prefix | Properties | Methods | Events |
| :--- | :--- | :--- | :--- | :--- |
| **Button** | `btn_` | `text` (`str`), `bg_color` (`str`), `text_color` (`str`), `font_size` (`int`), `enabled` (`bool`), `visible` (`bool`) | — | `on_click` |
| **Label** | `lbl_` | `text` (`str`), `font_size` (`int`), `text_color` (`str`), `bg_color` (`str`), `align` (`"left"\|"center"\|"right"`), `bold` (`bool`), `italic` (`bool`), `visible` (`bool`) | — | `on_click` |
| **TextBox** | `txt_` | `value` (`str`), `placeholder` (`str`), `password` (`bool`), `readonly` (`bool`), `font_size` (`int`), `enabled` (`bool`), `visible` (`bool`) | `focus()` | `on_change`, `on_enter` |
| **TextArea** | `txa_` | `value` (`str`), `placeholder` (`str`), `readonly` (`bool`), `font_size` (`int`), `enabled` (`bool`), `visible` (`bool`) | `focus()` | `on_change` |
| **CheckBox** | `chk_` | `text` (`str`), `checked` (`bool`), `font_size` (`int`), `text_color` (`str`), `enabled` (`bool`), `visible` (`bool`) | — | `on_change` |
| **RadioButton** | `rad_` | `text` (`str`), `group` (`str`), `checked` (`bool`), `font_size` (`int`), `text_color` (`str`), `enabled` (`bool`), `visible` (`bool`) | — | `on_change` |

```python
@form.btn_greet.on_click
@form.txt_name.on_enter
def greet():
    name = form.txt_name.value.strip()
    if form.chk_shout.checked:
        name = name.upper()
    form.lbl_greeting.text = f"Hello, {name}!"
```

---

### Input Controls

| Control | Prefix | Properties | Methods | Events |
| :--- | :--- | :--- | :--- | :--- |
| **ComboBox** | `cmb_` | `items` (`list[str]`), `selected` (`str \| None`), `selected_index` (`int`), `enabled` (`bool`), `visible` (`bool`) | Standard list methods on `.items` | `on_change` |
| **ListBox** | `lst_` | `items` (`list[str]`), `selected` (`str \| None`), `selected_index` (`int`), `font_size` (`int`), `enabled` (`bool`), `visible` (`bool`) | Standard list methods on `.items` (`.append()`, `.pop()`, `.clear()`, `.sort()`, etc.) | `on_select`, `on_double_click` |
| **NumberInput** | `num_` | `value` (`float`), `min` (`float`), `max` (`float`), `step` (`float`), `enabled` (`bool`), `visible` (`bool`) | — | `on_change` |
| **Slider** | `sld_` | `value` (`float`), `min` (`float`), `max` (`float`), `step` (`float`), `enabled` (`bool`), `visible` (`bool`) | — | `on_change` |
| **ProgressBar** | `prg_` | `value` (`float`), `max` (`float`), `color` (`str`), `show_text` (`bool`), `visible` (`bool`) | — | — |
| **DatePicker** | `dtp_` | `value` (`str`, `"YYYY-MM-DD"`), `enabled` (`bool`), `visible` (`bool`) | — | `on_change` |
| **ColorPicker** | `clr_` | `value` (`str`, `"#rrggbb"`), `enabled` (`bool`), `visible` (`bool`) | — | `on_change` |
| **FilePicker** | `fpc_` | `text` (`str`), `accept` (`str`, e.g. `".csv,.txt"`), `enabled` (`bool`), `visible` (`bool`), plus read-only `.file_name`, `.text`, `.bytes`, `.size`, `.path` | — | `on_select` |

```python
# Reactive Python lists update the UI automatically!
form.lst_tasks.items.append("Buy milk")
if form.lst_tasks.selected_index >= 0:
    form.lst_tasks.items.pop(form.lst_tasks.selected_index)

@form.sld_progress.on_change
def sync_bar():
    form.prg_meter.value = form.sld_progress.value
```

---

### Visual & Layout Controls

| Control | Prefix | Properties | Methods | Events |
| :--- | :--- | :--- | :--- | :--- |
| **Image** | `img_` | `src` (`str` — `/vp_resources/...`, virtual disk path, or URL), `fit` (`"contain"\|"cover"\|"fill"`), `visible` (`bool`) | — | `on_click` |
| **Canvas** | `cvs_` | `bg_color` (`str`), `width` (`int`), `height` (`int`), `visible` (`bool`) | `clear(color=None)`<br>`rect(x, y, w, h, fill="#3b82f6", stroke=None, line_width=2)`<br>`circle(x, y, r, fill="#facc15", stroke=None, line_width=2)`<br>`line(x1, y1, x2, y2, color="#ffffff", width=2)`<br>`text(x, y, text, color="#ffffff", size=16, align="left")`<br>`image(x, y, w, h, src)`<br>`set_pixel(x, y, color)` / `get_pixel(x, y) -> str`<br>`to_bytes() -> bytes` (PNG image) | `on_click(x, y)`, `on_mouse_down(x, y)`, `on_mouse_move(x, y)`, `on_mouse_up(x, y)` |
| **GroupBox** | `grp_` | `title` (`str`), `bg_color` (`str`), `border_color` (`str`), `enabled` (`bool`), `visible` (`bool`) | True container: moves/hides children together & auto-groups child `RadioButton`s | — |
| **Panel** | `pnl_` | `bg_color` (`str`), `border_color` (`str`), `auto_scroll` (`bool`), `enabled` (`bool`), `visible` (`bool`) | True container with optional scrollbars (`auto_scroll = True`) | `on_click` |
| **TabControl** | `tab_` | `tabs` (`list[str]`), `selected_index` (`int`), `selected_tab` (`str`), `bg_color` (`str`), `enabled` (`bool`), `visible` (`bool`) | True multi-page container: click tabs in Designer to place controls per page | `on_change` |

```python
@form.cvs_board.on_click
def draw_dot(x, y):
    form.cvs_board.circle(x, y, 12, fill=form.clr_brush.value)
```

---

### Data Controls

| Control | Prefix | Properties | Methods | Events |
| :--- | :--- | :--- | :--- | :--- |
| **Table** | `tbl_` | `columns` (`list[str]`), `rows` (`list[list]`), `selected_row` (`list \| None`), `selected_index` (`int`), `visible` (`bool`) | `append_row(row)`, `clear()` | `on_row_select` |
| **Chart** | `cht_` | `chart_type` (`"bar"\|"line"\|"pie"`), `title` (`str`), `data` (`dict[str, float]` or `list[tuple]`), `color` (`str`), `visible` (`bool`) | — | — |

```python
form.tbl_scores.append_row(["2026-12-13", "Math", 95])
form.cht_summary.chart_type = "pie"
form.cht_summary.data = {"Math": 95, "Science": 88, "Art": 92}
```

---

### System Controls (Non-Visual Tray)
System controls appear in the **System Tray** below the Form Designer and have no visual rectangle on the form.

| Control | Prefix | Properties | Methods | Events |
| :--- | :--- | :--- | :--- | :--- |
| **Timer** | `tmr_` | `interval_ms` (`int`, min `16`), `running` (`bool`) | `start()`, `stop()` | `on_tick` |
| **Sound** | `snd_` | `src` (`str` — `/vp_resources/...`, virtual disk path, or URL), `volume` (`float`, `0.0`–`1.0`), `loop` (`bool`) | `play(source=None)`<br>`stop()` | `on_end` |
| **Music** | `mus_` | `volume` (`float`, `0.0`–`1.0`), `waveform` (`"triangle"\|"sine"\|"square"\|"sawtooth"`) | `play_beep(freq=440, duration_ms=150)`<br>`play_note(note="C4", duration_ms=200)`<br>`play_melody(notes, tempo=120)`<br>`play_effect(name="coin")` (`"click"`, `"coin"`, `"win"`, `"lose"`) | — |
| **Storage** | `stg_` | `namespace` (`str`) | `get(key, default=None)`, `set(key, value)`, `remove(key)`, `keys()` | — |

```python
# Save a high score that persists even in exported standalone HTML files:
best = form.stg_save.get("high_score", 0)
if score > best:
    form.stg_save.set("high_score", score)
    form.mus_fx.play_effect("win")
```

> **Tip — Instant Audio & Music Preview**: Select any **`Sound`** or **`Music`** control in the **Properties Inspector** to preview audio directly without writing code! For **`Music`**, choose `play_note`, `play_melody`, `play_beep`, or `play_effect`, open the built-in **Piano** keyboard to pick notes or compose melodies, click **Play Preview**, and **Copy** the ready-to-use Python snippet straight into your code.

---

## 4. Debugging Your Python Code

1. **Set a Breakpoint**: Click in the left margin next to any line number in the Code Editor to place a red dot.
2. **Start Debugging**: Click **Debug** (`Shift+F5`) in the top toolbar. The app opens on the right so your code stays visible.
3. **Inspect & Step**: When your event handler reaches the breakpoint, the active line highlights in yellow and the **Debug Inspector** displays live **Local Variables** and **Call Stack**:
   - **Continue (`F5`)** — Resume until the next breakpoint.
   - **Step Over (`F10`)** — Execute the current line and pause on the next.
   - **Step Into (`F11`)** — Enter a called Python function.
   - **Step Out (`Shift+F11`)** — Finish the current function and return to its caller.

---

## 5. Saving, Sharing & Exporting

- **Browser Storage (`Save` / `Save As...`)**: Saves named project slots inside your browser's `localStorage` (up to **~4.5 MB** total across all saved slots and browser data). Manage slots (open, rename, duplicate, delete) from **Projects** (`Start Window`), or open the **Browser Storage Manager** (via **Browser Storage** in **Projects** or **Manage** in **Project Resources**) to inspect each slot's size and clean up hidden `vp_app_*` or other domain storage keys.
- **Download / Upload `.vpproj`**: Downloads your entire project (forms, nested containers, embedded resources, Python code, shared modules, and package dependencies) as a portable JSON file that can be uploaded on another computer.
- **Export Standalone `.html`**: Click **Export HTML** to download a single self-contained `.html` file. Double-click it anywhere to run your app directly in a web browser (loads Pyodide and any project packages from CDN). You can choose between **Desktop Window** or **Borderless Card** presentation and configure the **Output Console** initial state (`Auto`, `Always Open`, or `Hidden`) — in all modes, the bottom-right **`>_ Console`** button lets you toggle the Console open or closed anytime.

---

## 6. Keyboard Shortcuts

| Shortcut | Action |
| :--- | :--- |
| `F5` | Run app (or **Continue** while paused in Debug mode) |
| `Shift + F5` | Start Debug mode (or **Stop** when running) |
| `F10` / `F11` / `Shift + F11` | Step Over / Step Into / Step Out (when paused) |
| `Ctrl + S` | Save to Browser Storage |
| `Shift + Alt + F` | Format Python Document |
| `Ctrl + Z` / `Ctrl + Y` | Undo / Redo |
| `Ctrl + C` / `Ctrl + V` | Copy / Paste selected controls in Designer |
| `Arrow Keys` / `Shift + Arrow` | Nudge selected controls (grid step / 1px) |
| `Delete` | Delete selected control(s) |
