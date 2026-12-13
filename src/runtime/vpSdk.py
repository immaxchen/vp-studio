"""VP Studio Python SDK (`vp` module).

Provides clean, Pythonic form controls, decorators, reactive collections,
multi-form navigation, and dialog helpers backed by the JS runtime bridge.
"""

import asyncio
import base64
import inspect
import json
import os
import traceback

_bridge = None
_forms = {}
form = None


def _init_bridge(js_bridge):
    global _bridge, _forms, form
    _bridge = js_bridge
    _forms = {}
    form = None


def _to_plain(val):
    if isinstance(val, ReactiveList):
        return [_to_plain(x) for x in val]
    if isinstance(val, list):
        return [_to_plain(x) for x in val]
    if isinstance(val, tuple):
        return [_to_plain(x) for x in val]
    if isinstance(val, dict):
        return {str(k): _to_plain(v) for k, v in val.items()}
    return val


class ReactiveList(list):
    """A standard Python list that syncs UI automatically on mutation."""

    def __init__(self, iterable=(), on_change=None):
        super().__init__(iterable)
        self._on_change = on_change

    def _notify(self):
        if self._on_change is not None:
            self._on_change(self)

    def append(self, item):
        super().append(item)
        self._notify()

    def extend(self, iterable):
        super().extend(iterable)
        self._notify()

    def insert(self, index, item):
        super().insert(index, item)
        self._notify()

    def pop(self, index=-1):
        val = super().pop(index)
        self._notify()
        return val

    def remove(self, value):
        super().remove(value)
        self._notify()

    def clear(self):
        super().clear()
        self._notify()

    def reverse(self):
        super().reverse()
        self._notify()

    def sort(self, *, key=None, reverse=False):
        super().sort(key=key, reverse=reverse)
        self._notify()

    def __setitem__(self, index, value):
        super().__setitem__(index, value)
        self._notify()

    def __delitem__(self, index):
        super().__delitem__(index)
        self._notify()

    def __iadd__(self, other):
        res = super().__iadd__(other)
        self._notify()
        return res


def _report_exception(exc):
    # Silently ignore debugger stop signal
    if exc.__class__.__name__ == "_VpDebugStop":
        return
    tb_str = "".join(traceback.format_exception(type(exc), exc, exc.__traceback__))
    # Extract deepest user file & line if available
    file_name = ""
    line_no = 0
    tb = exc.__traceback__
    while tb is not None:
        fname = tb.tb_frame.f_code.co_filename
        if fname.endswith(".py") and fname not in ("vp.py", "vp_debugger.py") and not fname.startswith("/lib/"):
            file_name = fname.split("/")[-1]
            line_no = tb.tb_lineno
        tb = tb.tb_next
    if _bridge is not None:
        _bridge.logError(tb_str, file_name, line_no)


def _schedule_callback(fn, *args):
    try:
        sig = inspect.signature(fn)
        params = list(sig.parameters.values())
        has_varargs = any(p.kind == inspect.Parameter.VAR_POSITIONAL for p in params)
        call_args = args if has_varargs else args[: len(params)]
        result = fn(*call_args)
        if inspect.isawaitable(result):
            async def _runner():
                try:
                    await result
                except BaseException as exc:
                    _report_exception(exc)

            asyncio.ensure_future(_runner())
    except BaseException as exc:
        _report_exception(exc)


class ControlProxy:
    """Base Pythonic proxy for a UI or System control."""

    def __init__(self, form_id, ctrl_id, name, ctrl_type, initial_props):
        object.__setattr__(self, "_form_id", form_id)
        object.__setattr__(self, "_id", ctrl_id)
        object.__setattr__(self, "_name", name)
        object.__setattr__(self, "_type", ctrl_type)
        object.__setattr__(self, "_props", dict(initial_props))
        object.__setattr__(self, "_handlers", {})

    @property
    def name(self):
        return self._name

    def _sync(self, key, value):
        self._props[key] = value
        if _bridge is not None:
            _bridge.setControlProp(self._form_id, self._id, key, json.dumps(_to_plain(value)))

    def _sync_from_dom(self, key, value):
        self._props[key] = value

    def _register(self, event_name, fn):
        self._handlers.setdefault(event_name, []).append(fn)
        return fn

    def _emit(self, event_name, *args):
        for fn in list(self._handlers.get(event_name, [])):
            _schedule_callback(fn, *args)

    def _make_decorator(self, event_name):
        def decorator(fn):
            return self._register(event_name, fn)
        return decorator

    def __getattr__(self, key):
        if key.startswith("on_"):
            return self._make_decorator(key)
        props = object.__getattribute__(self, "_props")
        if key in props:
            return props[key]
        raise AttributeError(f"Control '{self._name}' ({self._type}) has no attribute '{key}'")

    def __setattr__(self, key, value):
        if key.startswith("_"):
            object.__setattr__(self, key, value)
            return
        self._sync(key, value)


class TextControlProxy(ControlProxy):
    def focus(self):
        if _bridge is not None:
            _bridge.callControlMethod(self._form_id, self._id, "focus", "[]")


class ListControlProxy(ControlProxy):
    def __init__(self, form_id, ctrl_id, name, ctrl_type, initial_props):
        super().__init__(form_id, ctrl_id, name, ctrl_type, initial_props)
        raw_items = list(initial_props.get("items", []))
        rlist = ReactiveList(raw_items, on_change=lambda lst: self._sync("items", lst))
        self._props["items"] = rlist

    @property
    def items(self):
        return self._props["items"]

    @items.setter
    def items(self, new_items):
        rlist = ReactiveList(list(new_items), on_change=lambda lst: self._sync("items", lst))
        self._props["items"] = rlist
        self._sync("items", rlist)

    @property
    def selected(self):
        idx = self._props.get("selected_index", -1)
        items = self._props["items"]
        if isinstance(idx, int) and 0 <= idx < len(items):
            return items[idx]
        return None

    @selected.setter
    def selected(self, value):
        items = self._props["items"]
        if value in items:
            self.selected_index = items.index(value)
        else:
            self.selected_index = -1

    def __setattr__(self, key, value):
        if key in ("items", "selected"):
            getattr(type(self), key).fset(self, value)
            return
        super().__setattr__(key, value)


class TableControlProxy(ControlProxy):
    def __init__(self, form_id, ctrl_id, name, ctrl_type, initial_props):
        super().__init__(form_id, ctrl_id, name, ctrl_type, initial_props)
        self._props["columns"] = ReactiveList(
            list(initial_props.get("columns", [])),
            on_change=lambda lst: self._sync("columns", lst),
        )
        self._props["rows"] = ReactiveList(
            list(initial_props.get("rows", [])),
            on_change=lambda lst: self._sync("rows", lst),
        )
        self._props.setdefault("selected_index", -1)

    @property
    def columns(self):
        return self._props["columns"]

    @columns.setter
    def columns(self, cols):
        rlist = ReactiveList(list(cols), on_change=lambda lst: self._sync("columns", lst))
        self._props["columns"] = rlist
        self._sync("columns", rlist)

    @property
    def rows(self):
        return self._props["rows"]

    @rows.setter
    def rows(self, new_rows):
        rlist = ReactiveList(list(new_rows), on_change=lambda lst: self._sync("rows", lst))
        self._props["rows"] = rlist
        self._sync("rows", rlist)

    @property
    def selected_row(self):
        idx = self._props.get("selected_index", -1)
        rows = self._props["rows"]
        if isinstance(idx, int) and 0 <= idx < len(rows):
            return rows[idx]
        return None

    def append_row(self, row):
        self.rows.append(list(row))

    def clear(self):
        self.rows.clear()
        self._props["selected_index"] = -1

    def __setattr__(self, key, value):
        if key in ("columns", "rows"):
            getattr(type(self), key).fset(self, value)
            return
        super().__setattr__(key, value)


class CanvasControlProxy(ControlProxy):
    def clear(self, color=None):
        if _bridge is not None:
            _bridge.callControlMethod(self._form_id, self._id, "clear", json.dumps([color]))

    def rect(self, x, y, w, h, fill="#3b82f6", stroke=None, line_width=2):
        if _bridge is not None:
            _bridge.callControlMethod(
                self._form_id, self._id, "rect",
                json.dumps([x, y, w, h, fill, stroke, line_width]),
            )

    def circle(self, x, y, r, fill="#facc15", stroke=None, line_width=2):
        if _bridge is not None:
            _bridge.callControlMethod(
                self._form_id, self._id, "circle",
                json.dumps([x, y, r, fill, stroke, line_width]),
            )

    def line(self, x1, y1, x2, y2, color="#ffffff", width=2):
        if _bridge is not None:
            _bridge.callControlMethod(
                self._form_id, self._id, "line",
                json.dumps([x1, y1, x2, y2, color, width]),
            )

    def text(self, x, y, text, color="#ffffff", size=16, align="left"):
        if _bridge is not None:
            _bridge.callControlMethod(
                self._form_id, self._id, "text",
                json.dumps([x, y, str(text), color, size, align]),
            )

    def image(self, x, y, w, h, src):
        if _bridge is not None:
            _bridge.callControlMethod(
                self._form_id, self._id, "image",
                json.dumps([x, y, w, h, str(src)]),
            )

    def set_pixel(self, x, y, color="#ffffff"):
        if _bridge is not None:
            _bridge.callControlMethod(
                self._form_id, self._id, "set_pixel",
                json.dumps([int(x), int(y), str(color)]),
            )

    def get_pixel(self, x, y):
        if _bridge is None:
            return "#000000"
        return str(_bridge.getCanvasPixelHex(self._form_id, self._id, int(x), int(y)))

    def to_bytes(self):
        if _bridge is None:
            return b""
        b64 = _bridge.getCanvasPngBase64(self._form_id, self._id)
        if not b64:
            return b""
        return base64.b64decode(b64)


class TabControlProxy(ControlProxy):
    def __init__(self, form_id, ctrl_id, name, ctrl_type, initial_props):
        super().__init__(form_id, ctrl_id, name, ctrl_type, initial_props)
        raw_tabs = list(initial_props.get("tabs", ["Tab 1", "Tab 2"]))
        self._props["tabs"] = ReactiveList(raw_tabs, on_change=lambda lst: self._sync("tabs", lst))
        self._props.setdefault("selected_index", 0)

    @property
    def tabs(self):
        return self._props["tabs"]

    @tabs.setter
    def tabs(self, new_tabs):
        rlist = ReactiveList(list(new_tabs), on_change=lambda lst: self._sync("tabs", lst))
        self._props["tabs"] = rlist
        self._sync("tabs", rlist)

    @property
    def selected_tab(self):
        idx = self._props.get("selected_index", 0)
        tabs = self._props["tabs"]
        if isinstance(idx, int) and 0 <= idx < len(tabs):
            return tabs[idx]
        return None

    @selected_tab.setter
    def selected_tab(self, title):
        tabs = self._props["tabs"]
        if title in tabs:
            self.selected_index = tabs.index(title)

    def __setattr__(self, key, value):
        if key in ("tabs", "selected_tab"):
            getattr(type(self), key).fset(self, value)
            return
        super().__setattr__(key, value)


class TimerControlProxy(ControlProxy):
    def start(self):
        self._sync("running", True)

    def stop(self):
        self._sync("running", False)


class SoundControlProxy(ControlProxy):
    """Audio file player (MP3/WAV/OGG from Resources, PC upload, virtual disk, or URL)."""

    def play(self, source=None):
        if _bridge is None:
            return
        target = self._props.get("src", "") if source is None else str(source)
        if not target:
            return
        _bridge.callControlMethod(
            self._form_id, self._id, "play",
            json.dumps([target, self._props.get("volume", 0.7), bool(self._props.get("loop", False))]),
        )

    def stop(self):
        if _bridge is not None:
            _bridge.callControlMethod(self._form_id, self._id, "stop", "[]")


class MusicControlProxy(ControlProxy):
    """Synthesizer for musical notes, melodies, beeps, and retro game SFX."""

    def play_beep(self, freq=440, duration_ms=150):
        if _bridge is not None:
            _bridge.callControlMethod(
                self._form_id, self._id, "play_beep",
                json.dumps([freq, duration_ms, self._props.get("volume", 0.5), self._props.get("waveform", "triangle")]),
            )

    def play_note(self, note="C4", duration_ms=200):
        if _bridge is not None:
            _bridge.callControlMethod(
                self._form_id, self._id, "play_note",
                json.dumps([str(note), duration_ms, self._props.get("volume", 0.5), self._props.get("waveform", "triangle")]),
            )

    def play_melody(self, notes, tempo=120):
        if _bridge is not None:
            _bridge.callControlMethod(
                self._form_id, self._id, "play_melody",
                json.dumps([list(notes), tempo, self._props.get("volume", 0.5), self._props.get("waveform", "triangle")]),
            )

    def play_effect(self, name="coin"):
        if _bridge is not None:
            _bridge.callControlMethod(
                self._form_id, self._id, "play_effect",
                json.dumps([str(name), self._props.get("volume", 0.5)]),
            )


class StorageControlProxy(ControlProxy):
    def get(self, key, default=None):
        if _bridge is None:
            return default
        ns = self._props.get("namespace", "my_app")
        raw = _bridge.storageGet(ns, str(key))
        if raw is None:
            return default
        try:
            return json.loads(raw)
        except Exception:
            return raw

    def set(self, key, value):
        if _bridge is not None:
            ns = self._props.get("namespace", "my_app")
            _bridge.storageSet(ns, str(key), json.dumps(_to_plain(value)))

    def remove(self, key):
        if _bridge is not None:
            ns = self._props.get("namespace", "my_app")
            _bridge.storageRemove(ns, str(key))

    def keys(self):
        if _bridge is None:
            return []
        ns = self._props.get("namespace", "my_app")
        raw = _bridge.storageKeys(ns)
        return json.loads(raw)


class UploadedFile:
    """Represents a file uploaded from the user's computer and mirrored to virtual disk."""

    def __init__(self, name, path, size):
        self.name = name
        self.path = path
        self.size = size

    @property
    def bytes(self):
        with open(self.path, "rb") as fp:
            return fp.read()

    @property
    def text(self):
        with open(self.path, "r", encoding="utf-8", errors="replace") as fp:
            return fp.read()

    def __repr__(self):
        return f"UploadedFile(name={self.name!r}, size={self.size}, path={self.path!r})"


class FilePickerControlProxy(ControlProxy):
    def __init__(self, form_id, ctrl_id, name, ctrl_type, initial_props):
        super().__init__(form_id, ctrl_id, name, ctrl_type, initial_props)
        self._props.setdefault("file_name", "")
        self._props.setdefault("path", "")
        self._props.setdefault("size", 0)

    @property
    def file_name(self):
        return self._props.get("file_name", "")

    @property
    def path(self):
        return self._props.get("path", "")

    @property
    def size(self):
        return self._props.get("size", 0)

    @property
    def bytes(self):
        p = self._props.get("path", "")
        if not p or not os.path.exists(p):
            return b""
        with open(p, "rb") as fp:
            return fp.read()

    @property
    def text(self):
        p = self._props.get("path", "")
        if not p or not os.path.exists(p):
            return ""
        with open(p, "r", encoding="utf-8", errors="replace") as fp:
            return fp.read()


def _create_control_proxy(form_id, cdef):
    ctype = cdef["type"]
    props = dict(cdef.get("props", {}))
    props["width"] = cdef.get("width", 0)
    props["height"] = cdef.get("height", 0)
    props["x"] = cdef.get("x", 0)
    props["y"] = cdef.get("y", 0)

    if ctype in ("TextBox", "TextArea"):
        return TextControlProxy(form_id, cdef["id"], cdef["name"], ctype, props)
    if ctype in ("ListBox", "ComboBox"):
        return ListControlProxy(form_id, cdef["id"], cdef["name"], ctype, props)
    if ctype == "Table":
        return TableControlProxy(form_id, cdef["id"], cdef["name"], ctype, props)
    if ctype == "Canvas":
        return CanvasControlProxy(form_id, cdef["id"], cdef["name"], ctype, props)
    if ctype == "TabControl":
        return TabControlProxy(form_id, cdef["id"], cdef["name"], ctype, props)
    if ctype == "Timer":
        return TimerControlProxy(form_id, cdef["id"], cdef["name"], ctype, props)
    if ctype == "Sound":
        return SoundControlProxy(form_id, cdef["id"], cdef["name"], ctype, props)
    if ctype == "Music":
        return MusicControlProxy(form_id, cdef["id"], cdef["name"], ctype, props)
    if ctype == "Storage":
        return StorageControlProxy(form_id, cdef["id"], cdef["name"], ctype, props)
    if ctype == "FilePicker":
        return FilePickerControlProxy(form_id, cdef["id"], cdef["name"], ctype, props)
    return ControlProxy(form_id, cdef["id"], cdef["name"], ctype, props)


class FormProxy:
    """Pythonic representation of a Visual Python Form."""

    def __init__(self, fdef):
        object.__setattr__(self, "_id", fdef["id"])
        object.__setattr__(self, "_name", fdef["name"])
        object.__setattr__(
            self,
            "_props",
            {
                "title": fdef.get("title", fdef["name"]),
                "width": fdef.get("width", 560),
                "height": fdef.get("height", 400),
                "bg_color": fdef.get("bgColor", "#f8fafc"),
            },
        )
        object.__setattr__(self, "_controls", {})
        object.__setattr__(self, "_controls_by_id", {})
        object.__setattr__(self, "_handlers", {})

        for cdef in fdef.get("controls", []):
            proxy = _create_control_proxy(fdef["id"], cdef)
            self._controls[cdef["name"]] = proxy
            self._controls_by_id[cdef["id"]] = proxy

    @property
    def name(self):
        return self._name

    def _emit(self, event_name, *args):
        for fn in list(self._handlers.get(event_name, [])):
            _schedule_callback(fn, *args)

    def _make_decorator(self, event_name):
        def decorator(fn):
            self._handlers.setdefault(event_name, []).append(fn)
            return fn
        return decorator

    def __getattr__(self, key):
        if key in ("on_load", "on_close", "on_key_down"):
            return self._make_decorator(key)
        controls = object.__getattribute__(self, "_controls")
        if key in controls:
            return controls[key]
        props = object.__getattribute__(self, "_props")
        if key in props:
            return props[key]
        raise AttributeError(f"Form '{self._name}' has no control or property named '{key}'")

    def __setattr__(self, key, value):
        if key.startswith("_"):
            object.__setattr__(self, key, value)
            return
        self._props[key] = value
        if _bridge is not None:
            _bridge.setFormProp(self._id, key, json.dumps(_to_plain(value)))


class AppProxy:
    """Multi-form navigation and shared application state."""

    def __init__(self):
        self.state = {}

    def show(self, form_name, **state_updates):
        if state_updates:
            self.state.update(state_updates)
        if _bridge is not None:
            _bridge.showForm(str(form_name))

    def close(self):
        if _bridge is not None:
            _bridge.closeApp()


app = AppProxy()


class ResourcesProxy:
    """Access embedded project resources mounted on virtual disk at /vp_resources/."""

    _DIR = "/vp_resources"

    def names(self):
        if not os.path.isdir(self._DIR):
            return []
        return sorted(os.listdir(self._DIR))

    def exists(self, name):
        return os.path.isfile(os.path.join(self._DIR, str(name)))

    def path(self, name):
        full = os.path.join(self._DIR, str(name))
        if not os.path.isfile(full):
            available = ", ".join(self.names()) or "(none)"
            raise FileNotFoundError(
                f"Resource '{name}' not found. Available resources: {available}"
            )
        return full

    def text(self, name, encoding="utf-8"):
        with open(self.path(name), "r", encoding=encoding, errors="replace") as fp:
            return fp.read()

    def bytes(self, name):
        with open(self.path(name), "rb") as fp:
            return fp.read()


resources = ResourcesProxy()


def _register_form(form_json):
    fdef = json.loads(form_json)
    fproxy = FormProxy(fdef)
    _forms[fdef["id"]] = fproxy
    _forms[fdef["name"]] = fproxy
    return fproxy


def _set_current_form(form_id):
    global form
    form = _forms[form_id]


def _dispatch_form_event(form_id, event_name, args_json="[]"):
    fproxy = _forms.get(form_id)
    if fproxy is None:
        return
    args = json.loads(args_json)
    fproxy._emit(event_name, *args)


def _dispatch_control_event(form_id, ctrl_id, event_name, args_json="[]"):
    fproxy = _forms.get(form_id)
    if fproxy is None:
        return
    ctrl = fproxy._controls_by_id.get(ctrl_id)
    if ctrl is None:
        return
    args = json.loads(args_json)
    ctrl._emit(event_name, *args)


def _sync_control_from_dom(form_id, ctrl_id, key, val_json):
    fproxy = _forms.get(form_id)
    if fproxy is None:
        return
    ctrl = fproxy._controls_by_id.get(ctrl_id)
    if ctrl is None:
        return
    ctrl._sync_from_dom(key, json.loads(val_json))


def alert(message, title="Message"):
    if _bridge is not None:
        _bridge.alert(str(message), str(title))


def confirm(message, title="Confirm"):
    if _bridge is not None:
        return bool(_bridge.confirm(str(message), str(title)))
    return False


def prompt(message, default=""):
    if _bridge is not None:
        res = _bridge.prompt(str(message), str(default))
        return None if res is None else str(res)
    return None


async def sleep(seconds):
    await asyncio.sleep(float(seconds))


async def upload_file(accept=""):
    """Open the browser file picker, mirror the file to virtual disk, and return UploadedFile or None."""
    if _bridge is None:
        return None
    raw_json = await _bridge.pickUploadFile(str(accept))
    if not raw_json:
        return None
    info = json.loads(raw_json)
    return UploadedFile(info["name"], info["path"], info["size"])


def download_file(filename, content=None):
    """Download a file to the user's computer.

    - `download_file("report.txt", "hello")` downloads text/bytes directly.
    - `download_file("summary.csv")` reads an existing file from the virtual disk and downloads it.
    """
    if _bridge is None:
        return
    if content is None:
        with open(filename, "rb") as fp:
            raw_bytes = fp.read()
        b64 = base64.b64encode(raw_bytes).decode("ascii")
        _bridge.downloadFile(os.path.basename(str(filename)), b64, True)
        return
    if isinstance(content, (bytes, bytearray)):
        b64 = base64.b64encode(bytes(content)).decode("ascii")
        _bridge.downloadFile(str(filename), b64, True)
        return
    _bridge.downloadFile(str(filename), str(content), False)
