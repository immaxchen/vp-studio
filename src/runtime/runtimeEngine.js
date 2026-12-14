/**
 * VP Studio Unified Runtime Engine (Zero-React, Pure Browser JS)
 * Used identically by both the IDE Run Preview and Exported Standalone HTML files.
 */

const CHART_PALETTE = [
  '#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6',
  '#06b6d4', '#ec4899', '#84cc16', '#f97316', '#6366f1',
];

function createAudioSynth() {
  let ctx = null;
  function getCtx() {
    if (!ctx) {
      const AudioCtx = window.AudioContext || window.webkitAudioContext;
      if (AudioCtx) ctx = new AudioCtx();
    }
    if (ctx && ctx.state === 'suspended') {
      ctx.resume().catch(() => {});
    }
    return ctx;
  }

  function playTone(freq, durationMs, volume = 0.4, type = 'sine', delaySec = 0) {
    const audio = getCtx();
    if (!audio) return;
    const now = audio.currentTime + delaySec;
    const osc = audio.createOscillator();
    const gain = audio.createGain();
    osc.type = type;
    osc.frequency.setValueAtTime(Math.max(40, Number(freq) || 440), now);
    const vol = Math.max(0.01, Math.min(1, Number(volume) || 0.4)) * 0.3;
    gain.gain.setValueAtTime(vol, now);
    gain.gain.exponentialRampToValueAtTime(0.001, now + Math.max(0.03, durationMs / 1000));
    osc.connect(gain);
    gain.connect(audio.destination);
    osc.start(now);
    osc.stop(now + Math.max(0.04, durationMs / 1000) + 0.01);
  }

  function noteToFreq(note) {
    const m = String(note || 'C4').trim().match(/^([A-Ga-g])([#b]?)(-?\d)$/);
    if (!m) return 440;
    const semitones = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
    let semi = semitones[m[1].toUpperCase()];
    if (m[2] === '#') semi += 1;
    if (m[2] === 'b') semi -= 1;
    const octave = parseInt(m[3], 10);
    const midi = (octave + 1) * 12 + semi;
    return 440 * Math.pow(2, (midi - 69) / 12);
  }

  function playEffect(name, volume = 0.5) {
    switch (String(name || 'click').toLowerCase()) {
      case 'coin':
        playTone(988, 90, volume, 'square', 0);
        playTone(1319, 220, volume, 'square', 0.08);
        break;
      case 'win':
        playTone(523.25, 110, volume, 'triangle', 0);
        playTone(659.25, 110, volume, 'triangle', 0.11);
        playTone(783.99, 110, volume, 'triangle', 0.22);
        playTone(1046.5, 280, volume, 'triangle', 0.33);
        break;
      case 'lose':
        playTone(392, 160, volume, 'sawtooth', 0);
        playTone(311, 160, volume, 'sawtooth', 0.16);
        playTone(261.6, 320, volume, 'sawtooth', 0.32);
        break;
      default:
        playTone(700, 50, volume, 'triangle', 0);
        break;
    }
  }

  return { playTone, noteToFreq, playEffect };
}

function renderChartSvg(container, props, width, height) {
  const chartType = props.chart_type || 'bar';
  const title = props.title || '';
  const color = props.color || '#2563eb';
  const rawData = props.data;

  let entries = [];
  if (Array.isArray(rawData)) {
    entries = rawData.map((item, idx) =>
      Array.isArray(item)
        ? [String(item[0]), Number(item[1]) || 0]
        : [String(idx + 1), Number(item) || 0]
    );
  } else if (rawData && typeof rawData === 'object') {
    entries = Object.entries(rawData).map(([k, v]) => [String(k), Number(v) || 0]);
  }

  container.innerHTML = '';
  if (title) {
    const t = document.createElement('div');
    t.className = 'vp-ctrl-chart-title';
    t.textContent = title;
    container.appendChild(t);
  }

  const svgW = Math.max(120, width - 16);
  const svgH = Math.max(80, height - (title ? 34 : 16));
  const svgNS = 'http://www.w3.org/2000/svg';
  const svg = document.createElementNS(svgNS, 'svg');
  svg.setAttribute('width', '100%');
  svg.setAttribute('height', String(svgH));
  svg.setAttribute('viewBox', `0 0 ${svgW} ${svgH}`);

  if (entries.length === 0) {
    const txt = document.createElementNS(svgNS, 'text');
    txt.setAttribute('x', String(svgW / 2));
    txt.setAttribute('y', String(svgH / 2));
    txt.setAttribute('text-anchor', 'middle');
    txt.setAttribute('fill', '#94a3b8');
    txt.setAttribute('font-size', '12');
    txt.textContent = 'No data';
    svg.appendChild(txt);
    container.appendChild(svg);
    return;
  }

  if (chartType === 'pie') {
    const total = entries.reduce((acc, [, v]) => acc + Math.max(0, v), 0) || 1;
    const cx = Math.min(svgW * 0.36, svgH * 0.5);
    const cy = svgH / 2;
    const r = Math.max(20, Math.min(cx, cy) - 10);
    let angle = -Math.PI / 2;

    entries.forEach(([label, val], idx) => {
      const frac = Math.max(0, val) / total;
      const sliceAngle = frac * Math.PI * 2;
      const x1 = cx + r * Math.cos(angle);
      const y1 = cy + r * Math.sin(angle);
      const x2 = cx + r * Math.cos(angle + sliceAngle);
      const y2 = cy + r * Math.sin(angle + sliceAngle);
      const largeArc = sliceAngle > Math.PI ? 1 : 0;
      const sliceColor = CHART_PALETTE[idx % CHART_PALETTE.length];

      if (entries.length === 1 || frac >= 0.9999) {
        const c = document.createElementNS(svgNS, 'circle');
        c.setAttribute('cx', String(cx));
        c.setAttribute('cy', String(cy));
        c.setAttribute('r', String(r));
        c.setAttribute('fill', sliceColor);
        svg.appendChild(c);
      } else if (frac > 0) {
        const path = document.createElementNS(svgNS, 'path');
        const d = `M ${cx} ${cy} L ${x1} ${y1} A ${r} ${r} 0 ${largeArc} 1 ${x2} ${y2} Z`;
        path.setAttribute('d', d);
        path.setAttribute('fill', sliceColor);
        path.setAttribute('stroke', '#ffffff');
        path.setAttribute('stroke-width', '1.5');
        svg.appendChild(path);
      }
      angle += sliceAngle;

      // Legend item
      const lx = cx + r + 16;
      const ly = 16 + idx * 17;
      if (ly < svgH - 4 && lx + 30 < svgW) {
        const swatch = document.createElementNS(svgNS, 'rect');
        swatch.setAttribute('x', String(lx));
        swatch.setAttribute('y', String(ly - 9));
        swatch.setAttribute('width', '10');
        swatch.setAttribute('height', '10');
        swatch.setAttribute('rx', '2');
        swatch.setAttribute('fill', sliceColor);
        svg.appendChild(swatch);

        const lbl = document.createElementNS(svgNS, 'text');
        lbl.setAttribute('x', String(lx + 15));
        lbl.setAttribute('y', String(ly));
        lbl.setAttribute('font-size', '11');
        lbl.setAttribute('fill', '#334155');
        lbl.textContent = `${label} (${val})`;
        svg.appendChild(lbl);
      }
    });
  } else {
    const padL = 34;
    const padR = 12;
    const padT = 14;
    const padB = 24;
    const plotW = Math.max(40, svgW - padL - padR);
    const plotH = Math.max(30, svgH - padT - padB);
    const maxVal = Math.max(...entries.map(([, v]) => v), 1);

    // Axes
    const axis = document.createElementNS(svgNS, 'path');
    axis.setAttribute('d', `M ${padL} ${padT} L ${padL} ${padT + plotH} L ${padL + plotW} ${padT + plotH}`);
    axis.setAttribute('stroke', '#cbd5e1');
    axis.setAttribute('stroke-width', '1');
    axis.setAttribute('fill', 'none');
    svg.appendChild(axis);

    const maxLbl = document.createElementNS(svgNS, 'text');
    maxLbl.setAttribute('x', String(padL - 4));
    maxLbl.setAttribute('y', String(padT + 8));
    maxLbl.setAttribute('text-anchor', 'end');
    maxLbl.setAttribute('font-size', '10');
    maxLbl.setAttribute('fill', '#64748b');
    maxLbl.textContent = String(Math.round(maxVal * 10) / 10);
    svg.appendChild(maxLbl);

    const stepX = plotW / entries.length;

    if (chartType === 'line') {
      const pts = entries.map(([, v], idx) => {
        const px = padL + idx * stepX + stepX / 2;
        const py = padT + plotH - (Math.max(0, v) / maxVal) * plotH;
        return [px, py];
      });
      const poly = document.createElementNS(svgNS, 'polyline');
      poly.setAttribute('points', pts.map(([x, y]) => `${x},${y}`).join(' '));
      poly.setAttribute('fill', 'none');
      poly.setAttribute('stroke', color);
      poly.setAttribute('stroke-width', '2.5');
      svg.appendChild(poly);

      pts.forEach(([px, py], idx) => {
        const dot = document.createElementNS(svgNS, 'circle');
        dot.setAttribute('cx', String(px));
        dot.setAttribute('cy', String(py));
        dot.setAttribute('r', '4');
        dot.setAttribute('fill', color);
        dot.setAttribute('stroke', '#ffffff');
        dot.setAttribute('stroke-width', '1.5');
        svg.appendChild(dot);

        const lbl = document.createElementNS(svgNS, 'text');
        lbl.setAttribute('x', String(px));
        lbl.setAttribute('y', String(padT + plotH + 14));
        lbl.setAttribute('text-anchor', 'middle');
        lbl.setAttribute('font-size', '10');
        lbl.setAttribute('fill', '#475569');
        lbl.textContent = entries[idx][0].slice(0, 8);
        svg.appendChild(lbl);
      });
    } else {
      // Bar chart
      const barW = Math.max(8, Math.min(42, stepX * 0.62));
      entries.forEach(([label, v], idx) => {
        const barH = (Math.max(0, v) / maxVal) * plotH;
        const bx = padL + idx * stepX + (stepX - barW) / 2;
        const by = padT + plotH - barH;

        const rect = document.createElementNS(svgNS, 'rect');
        rect.setAttribute('x', String(bx));
        rect.setAttribute('y', String(by));
        rect.setAttribute('width', String(barW));
        rect.setAttribute('height', String(Math.max(1, barH)));
        rect.setAttribute('rx', '3');
        rect.setAttribute('fill', entries.length <= 1 ? color : CHART_PALETTE[idx % CHART_PALETTE.length]);
        svg.appendChild(rect);

        const valLbl = document.createElementNS(svgNS, 'text');
        valLbl.setAttribute('x', String(bx + barW / 2));
        valLbl.setAttribute('y', String(Math.max(10, by - 3)));
        valLbl.setAttribute('text-anchor', 'middle');
        valLbl.setAttribute('font-size', '10');
        valLbl.setAttribute('fill', '#334155');
        valLbl.textContent = String(v);
        svg.appendChild(valLbl);

        const xLbl = document.createElementNS(svgNS, 'text');
        xLbl.setAttribute('x', String(bx + barW / 2));
        xLbl.setAttribute('y', String(padT + plotH + 14));
        xLbl.setAttribute('text-anchor', 'middle');
        xLbl.setAttribute('font-size', '10');
        xLbl.setAttribute('fill', '#475569');
        xLbl.textContent = label.slice(0, 8);
        svg.appendChild(xLbl);
      });
    }
  }

  container.appendChild(svg);
}

/**
 * Mounts and executes a VP Studio project inside `mountEl` using an initialized `pyodide` instance.
 */
async function mountVpApp({
  mountEl,
  project,
  pyodide,
  vpSdkSource,
  vpDebuggerSource = null,
  windowStyle = 'desktop',
  debugMode = false,
  breakpoints = {},
  onStdout = () => {},
  onError = () => {},
  onClose = () => {},
  onDebugPause = () => {},
  onDebugResume = () => {},
}) {
  const synth = createAudioSynth();
  let destroyed = false;
  let activeFormId = null;

  // Map formId -> { formDef, rootEl, titleEl, surfaceEl, controls: Map<ctrlId, ctrlState>, timers: Map<ctrlId, intervalId> }
  const renderedForms = new Map();
  const formByName = new Map();
  const resourceDataUrlByPath = new Map();
  const createdBlobUrls = [];
  const activeAudios = new Map(); // ctrlId -> HTMLAudioElement
  let debugSession = null;

  function inferMime(pathStr) {
    const ext = String(pathStr || '').split('.').pop().toLowerCase();
    const map = {
      png: 'image/png',
      jpg: 'image/jpeg',
      jpeg: 'image/jpeg',
      gif: 'image/gif',
      svg: 'image/svg+xml',
      webp: 'image/webp',
      mp3: 'audio/mpeg',
      wav: 'audio/wav',
      ogg: 'audio/ogg',
      m4a: 'audio/mp4',
      txt: 'text/plain',
      csv: 'text/csv',
      json: 'application/json',
    };
    return map[ext] || 'application/octet-stream';
  }

  function resolveMediaSource(src) {
    if (!src) return '';
    const s = String(src).trim();
    if (!s) return '';
    if (
      s.startsWith('http://') ||
      s.startsWith('https://') ||
      s.startsWith('data:') ||
      s.startsWith('blob:')
    ) {
      return s;
    }

    // Check embedded resource map first (zero extra blob allocation)
    if (resourceDataUrlByPath.has(s)) {
      return resourceDataUrlByPath.get(s);
    }
    const asResPath = `/vp_resources/${s.replace(/^\/+/, '')}`;
    if (resourceDataUrlByPath.has(asResPath)) {
      return resourceDataUrlByPath.get(asResPath);
    }

    // Check Pyodide virtual filesystem (supports /vp_uploads/..., /vp_workspace/..., relative paths)
    const candidates = s.startsWith('/') ? [s] : [`/vp_workspace/${s}`, `/vp_resources/${s}`, `/vp_uploads/${s}`];
    for (const candidate of candidates) {
      try {
        const bytes = pyodide.FS.readFile(candidate);
        const blob = new Blob([bytes], { type: inferMime(candidate) });
        const url = URL.createObjectURL(blob);
        createdBlobUrls.push(url);
        return url;
      } catch {
        // try next candidate
      }
    }
    return s;
  }

  // Materialize embedded project resources to /vp_resources/ upfront (before building DOM)
  const resDir = '/vp_resources';
  try {
    pyodide.FS.mkdir(resDir);
  } catch {
    // already exists
  }
  try {
    // Clean stale resources from previous runs
    for (const entry of pyodide.FS.readdir(resDir)) {
      if (entry !== '.' && entry !== '..') {
        try { pyodide.FS.unlink(`${resDir}/${entry}`); } catch {}
      }
    }
  } catch {
    // ignore
  }
  for (const res of project.resources || []) {
    if (!res || !res.name || !res.dataUrl) continue;
    const safeName = res.name.replace(/[\\/]/g, '_');
    const resPath = `${resDir}/${safeName}`;
    resourceDataUrlByPath.set(resPath, res.dataUrl);
    resourceDataUrlByPath.set(safeName, res.dataUrl);
    try {
      const commaIdx = res.dataUrl.indexOf(',');
      if (commaIdx >= 0) {
        const meta = res.dataUrl.slice(0, commaIdx);
        const body = res.dataUrl.slice(commaIdx + 1);
        let bytes;
        if (meta.includes(';base64')) {
          const bin = atob(body);
          bytes = new Uint8Array(bin.length);
          for (let i = 0; i < bin.length; i++) bytes[i] = bin.charCodeAt(i);
        } else {
          bytes = new TextEncoder().encode(decodeURIComponent(body));
        }
        pyodide.FS.writeFile(resPath, bytes);
      }
    } catch {
      // ignore malformed resource dataUrl
    }
  }

  // Wrapper window chrome
  mountEl.innerHTML = '';
  const winEl = document.createElement('div');
  winEl.className = windowStyle === 'card' ? 'vp-rt-window vp-rt-card' : 'vp-rt-window';

  let titleBarEl = null;
  let titleTextEl = null;
  if (windowStyle === 'desktop') {
    titleBarEl = document.createElement('div');
    titleBarEl.className = 'vp-rt-titlebar';
    titleTextEl = document.createElement('span');
    titleBarEl.appendChild(titleTextEl);
    const closeBtn = document.createElement('button');
    closeBtn.className = 'vp-rt-titlebar-close';
    closeBtn.textContent = '×';
    closeBtn.title = 'Close App';
    closeBtn.onclick = () => {
      destroy();
      onClose();
    };
    titleBarEl.appendChild(closeBtn);
    winEl.appendChild(titleBarEl);
  }

  const hostEl = document.createElement('div');
  hostEl.style.position = 'relative';
  winEl.appendChild(hostEl);
  mountEl.appendChild(winEl);

  function dispatchFormEvent(formId, eventName, args = []) {
    if (destroyed) return;
    try {
      pyodide.globals.get('__vp_dispatch_form_event__')(formId, eventName, JSON.stringify(args));
    } catch (e) {
      onError(String(e), '', 0);
    }
  }

  function dispatchControlEvent(formId, ctrlId, eventName, args = []) {
    if (destroyed) return;
    try {
      pyodide.globals.get('__vp_dispatch_control_event__')(formId, ctrlId, eventName, JSON.stringify(args));
    } catch (e) {
      onError(String(e), '', 0);
    }
  }

  function syncControlToPython(formId, ctrlId, key, value) {
    if (destroyed) return;
    try {
      pyodide.globals.get('__vp_sync_control_from_dom__')(formId, ctrlId, key, JSON.stringify(value));
    } catch {
      // ignore if shutting down
    }
  }

  function stopFormTimers(formState) {
    if (!formState) return;
    for (const handle of formState.timers.values()) {
      clearInterval(handle);
    }
    formState.timers.clear();
  }

  function syncTimer(formState, ctrlState) {
    const existing = formState.timers.get(ctrlState.def.id);
    if (existing) {
      clearInterval(existing);
      formState.timers.delete(ctrlState.def.id);
    }
    if (!destroyed && activeFormId === formState.def.id && ctrlState.props.running) {
      const ms = Math.max(16, Number(ctrlState.props.interval_ms) || 1000);
      const handle = setInterval(() => {
        if (!destroyed && activeFormId === formState.def.id) {
          dispatchControlEvent(formState.def.id, ctrlState.def.id, 'on_tick', []);
        }
      }, ms);
      formState.timers.set(ctrlState.def.id, handle);
    }
  }

  function applyControlProps(formState, ctrlState) {
    const { def, el, props } = ctrlState;
    if (def.type === 'Timer') {
      syncTimer(formState, ctrlState);
      return;
    }
    if (!el) return;

    el.style.display = props.visible === false ? 'none' : '';
    if (props.x !== undefined) el.style.left = `${props.x}px`;
    if (props.y !== undefined) el.style.top = `${props.y}px`;
    if (props.width !== undefined) el.style.width = `${props.width}px`;
    if (props.height !== undefined) el.style.height = `${props.height}px`;

    switch (def.type) {
      case 'Button':
        el.textContent = props.text ?? '';
        el.style.backgroundColor = props.bg_color ?? '#2563eb';
        el.style.color = props.text_color ?? '#ffffff';
        el.style.fontSize = `${props.font_size ?? 13}px`;
        el.disabled = props.enabled === false;
        break;

      case 'Label':
        el.textContent = props.text ?? '';
        el.style.fontSize = `${props.font_size ?? 14}px`;
        el.style.color = props.text_color ?? '#111827';
        el.style.backgroundColor = props.bg_color ?? 'transparent';
        el.style.fontWeight = props.bold ? '700' : '400';
        el.style.fontStyle = props.italic ? 'italic' : 'normal';
        el.style.justifyContent =
          props.align === 'center' ? 'center' : props.align === 'right' ? 'flex-end' : 'flex-start';
        el.style.textAlign = props.align ?? 'left';
        break;

      case 'TextBox':
        el.type = props.password ? 'password' : 'text';
        if (el.value !== String(props.value ?? '')) el.value = String(props.value ?? '');
        el.placeholder = props.placeholder ?? '';
        el.readOnly = Boolean(props.readonly);
        el.disabled = props.enabled === false;
        el.style.fontSize = `${props.font_size ?? 13}px`;
        break;

      case 'TextArea':
        if (el.value !== String(props.value ?? '')) el.value = String(props.value ?? '');
        el.placeholder = props.placeholder ?? '';
        el.readOnly = Boolean(props.readonly);
        el.disabled = props.enabled === false;
        el.style.fontSize = `${props.font_size ?? 13}px`;
        break;

      case 'CheckBox': {
        const input = el.querySelector('input');
        const span = el.querySelector('span');
        input.checked = Boolean(props.checked);
        input.disabled = props.enabled === false;
        span.textContent = props.text ?? '';
        el.style.fontSize = `${props.font_size ?? 13}px`;
        el.style.color = props.text_color ?? '#111827';
        break;
      }

      case 'RadioButton': {
        const input = el.querySelector('input');
        const span = el.querySelector('span');
        const scopeId = def.parentId || formState.def.id;
        const grpKey = props.group && props.group !== 'default'
          ? `${formState.def.id}_${props.group}`
          : `${scopeId}_default`;
        input.name = `vp_radio_${grpKey}`;
        input.checked = Boolean(props.checked);
        input.disabled = props.enabled === false;
        span.textContent = props.text ?? '';
        el.style.fontSize = `${props.font_size ?? 13}px`;
        el.style.color = props.text_color ?? '#111827';
        break;
      }

      case 'ComboBox': {
        const items = Array.isArray(props.items) ? props.items : [];
        el.innerHTML = '';
        items.forEach((item, idx) => {
          const opt = document.createElement('option');
          opt.value = String(idx);
          opt.textContent = String(item);
          el.appendChild(opt);
        });
        const selIdx = Number(props.selected_index ?? 0);
        el.selectedIndex = selIdx >= 0 && selIdx < items.length ? selIdx : -1;
        el.disabled = props.enabled === false;
        break;
      }

      case 'ListBox': {
        const items = Array.isArray(props.items) ? props.items : [];
        const selIdx = Number(props.selected_index ?? -1);
        el.style.fontSize = `${props.font_size ?? 13}px`;
        el.innerHTML = '';
        items.forEach((item, idx) => {
          const row = document.createElement('div');
          row.className = 'vp-ctrl-listbox-item' + (idx === selIdx ? ' selected' : '');
          row.textContent = String(item);
          row.onclick = () => {
            if (props.enabled === false) return;
            props.selected_index = idx;
            syncControlToPython(formState.def.id, def.id, 'selected_index', idx);
            applyControlProps(formState, ctrlState);
            dispatchControlEvent(formState.def.id, def.id, 'on_select', []);
          };
          row.ondblclick = () => {
            if (props.enabled === false) return;
            dispatchControlEvent(formState.def.id, def.id, 'on_double_click', []);
          };
          el.appendChild(row);
        });
        break;
      }

      case 'NumberInput':
        el.min = String(props.min ?? '');
        el.max = String(props.max ?? '');
        el.step = String(props.step ?? 1);
        if (String(el.value) !== String(props.value ?? 0)) el.value = String(props.value ?? 0);
        el.disabled = props.enabled === false;
        break;

      case 'Slider':
        el.min = String(props.min ?? 0);
        el.max = String(props.max ?? 100);
        el.step = String(props.step ?? 1);
        el.value = String(props.value ?? 50);
        el.disabled = props.enabled === false;
        break;

      case 'ProgressBar': {
        const bar = el.querySelector('.vp-ctrl-progress-bar');
        const lbl = el.querySelector('.vp-ctrl-progress-label');
        const max = Math.max(1, Number(props.max) || 100);
        const val = Math.max(0, Math.min(max, Number(props.value) || 0));
        const pct = Math.round((val / max) * 100);
        bar.style.width = `${pct}%`;
        bar.style.backgroundColor = props.color ?? '#2563eb';
        lbl.textContent = props.show_text !== false ? `${pct}%` : '';
        break;
      }

      case 'DatePicker':
        el.value = String(props.value ?? '');
        el.disabled = props.enabled === false;
        break;

      case 'ColorPicker':
        el.value = String(props.value ?? '#2563eb');
        el.disabled = props.enabled === false;
        break;

      case 'FilePicker': {
        const btn = el.querySelector('.vp-ctrl-filepicker-btn');
        const nameSpan = el.querySelector('.vp-ctrl-filepicker-name');
        const fileInput = el.querySelector('input[type="file"]');
        btn.textContent = props.text ?? 'Choose File...';
        btn.disabled = props.enabled === false;
        fileInput.accept = props.accept ?? '';
        fileInput.disabled = props.enabled === false;
        nameSpan.textContent = props.file_name || 'No file chosen';
        break;
      }

      case 'Image': {
        const resolved = resolveMediaSource(props.src);
        el.src = resolved;
        el.style.objectFit = props.fit || 'contain';
        el.style.border = resolved ? 'none' : '1px dashed #cbd5e1';
        break;
      }

      case 'Canvas': {
        const w = Number(props.width ?? def.width) || 320;
        const h = Number(props.height ?? def.height) || 220;
        if (el.width !== w || el.height !== h) {
          el.width = w;
          el.height = h;
          const ctx = el.getContext('2d');
          ctx.fillStyle = props.bg_color ?? '#0f172a';
          ctx.fillRect(0, 0, w, h);
        }
        el.style.backgroundColor = props.bg_color ?? '#0f172a';
        break;
      }

      case 'GroupBox': {
        const titleNode = el.querySelector('.vp-ctrl-groupbox-title');
        titleNode.textContent = props.title ?? '';
        el.style.backgroundColor = props.bg_color ?? 'transparent';
        el.style.borderColor = props.border_color ?? '#9ca3af';
        el.style.opacity = props.enabled === false ? '0.55' : '1';
        el.style.pointerEvents = props.enabled === false ? 'none' : '';
        break;
      }

      case 'Panel':
        el.style.backgroundColor = props.bg_color ?? '#f1f5f9';
        el.style.borderColor = props.border_color ?? '#cbd5e1';
        el.style.overflow = props.auto_scroll ? 'auto' : 'hidden';
        el.style.opacity = props.enabled === false ? '0.55' : '1';
        el.style.pointerEvents = props.enabled === false ? 'none' : '';
        break;

      case 'TabControl': {
        const tabs = Array.isArray(props.tabs) && props.tabs.length > 0 ? props.tabs : ['Tab 1'];
        const selIdx = Math.max(0, Math.min(tabs.length - 1, Number(props.selected_index ?? 0)));
        props.selected_index = selIdx;
        const bar = el.querySelector('.vp-ctrl-tabs-bar');
        const pagesHost = el.querySelector('.vp-ctrl-tabs-pages');
        el.style.opacity = props.enabled === false ? '0.55' : '1';
        el.style.pointerEvents = props.enabled === false ? 'none' : '';
        pagesHost.style.backgroundColor = props.bg_color ?? '#ffffff';

        // Ensure enough page divs exist without destroying mounted child controls
        if (!ctrlState.tabPages) ctrlState.tabPages = [];
        while (ctrlState.tabPages.length < tabs.length) {
          const page = document.createElement('div');
          page.className = 'vp-ctrl-tabs-page';
          pagesHost.appendChild(page);
          ctrlState.tabPages.push(page);
        }
        ctrlState.tabPages.forEach((pageEl, idx) => {
          pageEl.style.display = idx === selIdx ? 'block' : 'none';
        });

        bar.innerHTML = '';
        tabs.forEach((tabTitle, idx) => {
          const btn = document.createElement('button');
          btn.type = 'button';
          btn.className = 'vp-ctrl-tab-btn' + (idx === selIdx ? ' active' : '');
          btn.textContent = String(tabTitle);
          btn.onclick = () => {
            if (props.enabled === false || props.selected_index === idx) return;
            props.selected_index = idx;
            syncControlToPython(formState.def.id, def.id, 'selected_index', idx);
            applyControlProps(formState, ctrlState);
            dispatchControlEvent(formState.def.id, def.id, 'on_change', []);
          };
          bar.appendChild(btn);
        });
        break;
      }

      case 'Table': {
        const cols = Array.isArray(props.columns) ? props.columns : [];
        const rows = Array.isArray(props.rows) ? props.rows : [];
        const selIdx = Number(props.selected_index ?? -1);
        const table = el.querySelector('table');
        table.innerHTML = '';
        const thead = document.createElement('thead');
        const hr = document.createElement('tr');
        cols.forEach((col) => {
          const th = document.createElement('th');
          th.textContent = String(col);
          hr.appendChild(th);
        });
        thead.appendChild(hr);
        table.appendChild(thead);

        const tbody = document.createElement('tbody');
        rows.forEach((rowVals, rIdx) => {
          const tr = document.createElement('tr');
          if (rIdx === selIdx) tr.className = 'selected';
          const arr = Array.isArray(rowVals) ? rowVals : [rowVals];
          for (let c = 0; c < Math.max(cols.length, arr.length); c++) {
            const td = document.createElement('td');
            td.textContent = arr[c] !== undefined && arr[c] !== null ? String(arr[c]) : '';
            tr.appendChild(td);
          }
          tr.onclick = () => {
            props.selected_index = rIdx;
            syncControlToPython(formState.def.id, def.id, 'selected_index', rIdx);
            applyControlProps(formState, ctrlState);
            dispatchControlEvent(formState.def.id, def.id, 'on_row_select', []);
          };
          tbody.appendChild(tr);
        });
        table.appendChild(tbody);
        break;
      }

      case 'Chart': {
        const w = Number(props.width ?? def.width) || 300;
        const h = Number(props.height ?? def.height) || 180;
        renderChartSvg(el, props, w, h);
        break;
      }
    }
  }

  function buildControlElement(formState, cdef) {
    const props = {
      ...JSON.parse(JSON.stringify(cdef.props || {})),
      x: cdef.x,
      y: cdef.y,
      width: cdef.width,
      height: cdef.height,
    };

    if (cdef.type === 'Timer' || cdef.type === 'Sound' || cdef.type === 'Music' || cdef.type === 'Storage') {
      return { def: cdef, el: null, props };
    }

    let el;
    switch (cdef.type) {
      case 'Button':
        el = document.createElement('button');
        el.className = 'vp-ctrl vp-ctrl-button';
        el.onclick = () => dispatchControlEvent(formState.def.id, cdef.id, 'on_click', []);
        break;

      case 'Label':
        el = document.createElement('div');
        el.className = 'vp-ctrl vp-ctrl-label';
        el.onclick = () => dispatchControlEvent(formState.def.id, cdef.id, 'on_click', []);
        break;

      case 'TextBox':
        el = document.createElement('input');
        el.className = 'vp-ctrl vp-ctrl-input';
        el.oninput = () => {
          props.value = el.value;
          syncControlToPython(formState.def.id, cdef.id, 'value', el.value);
          dispatchControlEvent(formState.def.id, cdef.id, 'on_change', []);
        };
        el.onkeydown = (e) => {
          if (e.key === 'Enter') {
            dispatchControlEvent(formState.def.id, cdef.id, 'on_enter', []);
          }
        };
        break;

      case 'TextArea':
        el = document.createElement('textarea');
        el.className = 'vp-ctrl vp-ctrl-textarea';
        el.oninput = () => {
          props.value = el.value;
          syncControlToPython(formState.def.id, cdef.id, 'value', el.value);
          dispatchControlEvent(formState.def.id, cdef.id, 'on_change', []);
        };
        break;

      case 'CheckBox': {
        el = document.createElement('label');
        el.className = 'vp-ctrl vp-ctrl-check';
        const input = document.createElement('input');
        input.type = 'checkbox';
        const span = document.createElement('span');
        el.appendChild(input);
        el.appendChild(span);
        input.onchange = () => {
          props.checked = input.checked;
          syncControlToPython(formState.def.id, cdef.id, 'checked', input.checked);
          dispatchControlEvent(formState.def.id, cdef.id, 'on_change', []);
        };
        break;
      }

      case 'RadioButton': {
        el = document.createElement('label');
        el.className = 'vp-ctrl vp-ctrl-check';
        const input = document.createElement('input');
        input.type = 'radio';
        const span = document.createElement('span');
        el.appendChild(input);
        el.appendChild(span);
        input.onchange = () => {
          const scopeId = cdef.parentId || formState.def.id;
          const grpKey = props.group && props.group !== 'default'
            ? `${formState.def.id}_${props.group}`
            : `${scopeId}_default`;
          for (const other of formState.controls.values()) {
            if (other.def.type === 'RadioButton') {
              const otherScope = other.def.parentId || formState.def.id;
              const otherKey = other.props.group && other.props.group !== 'default'
                ? `${formState.def.id}_${other.props.group}`
                : `${otherScope}_default`;
              if (otherKey === grpKey) {
                const isSelf = other.def.id === cdef.id;
                other.props.checked = isSelf;
                syncControlToPython(formState.def.id, other.def.id, 'checked', isSelf);
              }
            }
          }
          dispatchControlEvent(formState.def.id, cdef.id, 'on_change', []);
        };
        break;
      }

      case 'ComboBox':
        el = document.createElement('select');
        el.className = 'vp-ctrl vp-ctrl-select';
        el.onchange = () => {
          props.selected_index = el.selectedIndex;
          syncControlToPython(formState.def.id, cdef.id, 'selected_index', el.selectedIndex);
          dispatchControlEvent(formState.def.id, cdef.id, 'on_change', []);
        };
        break;

      case 'ListBox':
        el = document.createElement('div');
        el.className = 'vp-ctrl vp-ctrl-listbox';
        break;

      case 'NumberInput':
        el = document.createElement('input');
        el.type = 'number';
        el.className = 'vp-ctrl vp-ctrl-input';
        el.oninput = () => {
          const num = el.value === '' ? 0 : Number(el.value);
          props.value = num;
          syncControlToPython(formState.def.id, cdef.id, 'value', num);
          dispatchControlEvent(formState.def.id, cdef.id, 'on_change', []);
        };
        break;

      case 'Slider':
        el = document.createElement('input');
        el.type = 'range';
        el.className = 'vp-ctrl';
        el.oninput = () => {
          const num = Number(el.value);
          props.value = num;
          syncControlToPython(formState.def.id, cdef.id, 'value', num);
          dispatchControlEvent(formState.def.id, cdef.id, 'on_change', []);
        };
        break;

      case 'ProgressBar': {
        el = document.createElement('div');
        el.className = 'vp-ctrl vp-ctrl-progress';
        const bar = document.createElement('div');
        bar.className = 'vp-ctrl-progress-bar';
        const lbl = document.createElement('div');
        lbl.className = 'vp-ctrl-progress-label';
        el.appendChild(bar);
        el.appendChild(lbl);
        break;
      }

      case 'DatePicker':
        el = document.createElement('input');
        el.type = 'date';
        el.className = 'vp-ctrl vp-ctrl-input';
        el.onchange = () => {
          props.value = el.value;
          syncControlToPython(formState.def.id, cdef.id, 'value', el.value);
          dispatchControlEvent(formState.def.id, cdef.id, 'on_change', []);
        };
        break;

      case 'ColorPicker':
        el = document.createElement('input');
        el.type = 'color';
        el.className = 'vp-ctrl vp-ctrl-input';
        el.style.padding = '2px';
        el.oninput = () => {
          props.value = el.value;
          syncControlToPython(formState.def.id, cdef.id, 'value', el.value);
          dispatchControlEvent(formState.def.id, cdef.id, 'on_change', []);
        };
        break;

      case 'FilePicker': {
        el = document.createElement('div');
        el.className = 'vp-ctrl vp-ctrl-filepicker';
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.className = 'vp-ctrl-filepicker-btn';
        const nameSpan = document.createElement('span');
        nameSpan.className = 'vp-ctrl-filepicker-name';
        const fileInput = document.createElement('input');
        fileInput.type = 'file';
        fileInput.style.display = 'none';
        btn.onclick = () => {
          if (props.enabled === false) return;
          fileInput.value = '';
          fileInput.click();
        };
        fileInput.onchange = async () => {
          const file = fileInput.files && fileInput.files[0];
          if (!file) return;
          const meta = await writeUploadedFileToFs(file);
          props.file_name = meta.name;
          props.path = meta.path;
          props.size = meta.size;
          syncControlToPython(formState.def.id, cdef.id, 'file_name', meta.name);
          syncControlToPython(formState.def.id, cdef.id, 'path', meta.path);
          syncControlToPython(formState.def.id, cdef.id, 'size', meta.size);
          applyControlProps(formState, { def: cdef, el, props });
          dispatchControlEvent(formState.def.id, cdef.id, 'on_select', []);
        };
        el.appendChild(btn);
        el.appendChild(nameSpan);
        el.appendChild(fileInput);
        break;
      }

      case 'Image':
        el = document.createElement('img');
        el.className = 'vp-ctrl';
        el.alt = cdef.name;
        el.onclick = () => dispatchControlEvent(formState.def.id, cdef.id, 'on_click', []);
        break;

      case 'Canvas': {
        el = document.createElement('canvas');
        el.className = 'vp-ctrl';
        el.width = cdef.width || 320;
        el.height = cdef.height || 220;
        el.style.borderRadius = '4px';
        const ctx = el.getContext('2d');
        ctx.fillStyle = props.bg_color ?? '#0f172a';
        ctx.fillRect(0, 0, el.width, el.height);
        const getCanvasCoords = (e) => {
          const rect = el.getBoundingClientRect();
          return [Math.round(e.clientX - rect.left), Math.round(e.clientY - rect.top)];
        };
        el.onclick = (e) => {
          dispatchControlEvent(formState.def.id, cdef.id, 'on_click', getCanvasCoords(e));
        };
        el.onmousedown = (e) => {
          dispatchControlEvent(formState.def.id, cdef.id, 'on_mouse_down', getCanvasCoords(e));
        };
        el.onmousemove = (e) => {
          dispatchControlEvent(formState.def.id, cdef.id, 'on_mouse_move', getCanvasCoords(e));
        };
        el.onmouseup = (e) => {
          dispatchControlEvent(formState.def.id, cdef.id, 'on_mouse_up', getCanvasCoords(e));
        };
        el.onmouseleave = (e) => {
          dispatchControlEvent(formState.def.id, cdef.id, 'on_mouse_up', getCanvasCoords(e));
        };
        break;
      }

      case 'GroupBox': {
        el = document.createElement('div');
        el.className = 'vp-ctrl vp-ctrl-groupbox';
        const body = document.createElement('div');
        body.className = 'vp-ctrl-groupbox-body';
        const title = document.createElement('span');
        title.className = 'vp-ctrl-groupbox-title';
        el.appendChild(body);
        el.appendChild(title);
        break;
      }

      case 'Panel':
        el = document.createElement('div');
        el.className = 'vp-ctrl vp-ctrl-panel';
        el.onclick = (e) => {
          if (e.target === el) {
            dispatchControlEvent(formState.def.id, cdef.id, 'on_click', []);
          }
        };
        break;

      case 'TabControl': {
        el = document.createElement('div');
        el.className = 'vp-ctrl vp-ctrl-tabs';
        const bar = document.createElement('div');
        bar.className = 'vp-ctrl-tabs-bar';
        const pagesHost = document.createElement('div');
        pagesHost.className = 'vp-ctrl-tabs-pages';
        el.appendChild(bar);
        el.appendChild(pagesHost);
        break;
      }

      case 'Table': {
        el = document.createElement('div');
        el.className = 'vp-ctrl vp-ctrl-table-wrap';
        const table = document.createElement('table');
        table.className = 'vp-ctrl-table';
        el.appendChild(table);
        break;
      }

      case 'Chart':
        el = document.createElement('div');
        el.className = 'vp-ctrl vp-ctrl-chart';
        break;

      default:
        el = document.createElement('div');
        el.className = 'vp-ctrl';
    }

    el.dataset.vpCtrlName = cdef.name;
    el.dataset.vpCtrlType = cdef.type;
    el.style.zIndex = String(cdef.zIndex ?? 1);
    const state = { def: cdef, el, props };
    applyControlProps(formState, state);
    return state;
  }

  function showFormByNameOrId(key) {
    const nextState = renderedForms.get(key) || formByName.get(key);
    if (!nextState) {
      onError(`Form "${key}" not found.`, '', 0);
      return;
    }

    if (activeFormId && activeFormId !== nextState.def.id) {
      const prevState = renderedForms.get(activeFormId);
      if (prevState) {
        dispatchFormEvent(prevState.def.id, 'on_close', []);
        stopFormTimers(prevState);
        prevState.surfaceEl.style.display = 'none';
      }
    }

    activeFormId = nextState.def.id;
    nextState.surfaceEl.style.display = 'block';
    if (titleTextEl) {
      titleTextEl.textContent = nextState.props.title;
    }
    if (windowStyle === 'card' && typeof document !== 'undefined') {
      document.title = nextState.props.title;
    }

    // Start any auto-running timers on this form
    for (const cState of nextState.controls.values()) {
      if (cState.def.type === 'Timer' && cState.props.running) {
        syncTimer(nextState, cState);
      }
    }

    dispatchFormEvent(nextState.def.id, 'on_load', []);
  }

  // Build DOM surfaces for all forms upfront so cross-form state stays alive
  for (const fdef of project.forms) {
    const surfaceEl = document.createElement('div');
    surfaceEl.className = 'vp-rt-surface';
    surfaceEl.dataset.vpRuntimeSurface = fdef.name;
    surfaceEl.style.width = `${fdef.width}px`;
    surfaceEl.style.height = `${fdef.height}px`;
    surfaceEl.style.backgroundColor = fdef.bgColor || '#f8fafc';
    surfaceEl.style.display = 'none';
    surfaceEl.tabIndex = 0;

    const formState = {
      def: fdef,
      props: {
        title: fdef.title || fdef.name,
        width: fdef.width,
        height: fdef.height,
        bg_color: fdef.bgColor || '#f8fafc',
      },
      surfaceEl,
      controls: new Map(),
      timers: new Map(),
    };

    const sortedControls = [...(fdef.controls || [])].sort((a, b) => (a.zIndex ?? 0) - (b.zIndex ?? 0));
    for (const cdef of sortedControls) {
      const ctrlState = buildControlElement(formState, cdef);
      formState.controls.set(cdef.id, ctrlState);
    }

    // Mount visual controls into their parent container (or directly onto form surface)
    for (const cdef of sortedControls) {
      const ctrlState = formState.controls.get(cdef.id);
      if (!ctrlState || !ctrlState.el) continue;
      let targetContainer = surfaceEl;
      if (cdef.parentId) {
        const parentState = formState.controls.get(cdef.parentId);
        if (parentState && parentState.el) {
          if (parentState.def.type === 'GroupBox') {
            targetContainer = parentState.el.querySelector('.vp-ctrl-groupbox-body') || parentState.el;
          } else if (parentState.def.type === 'Panel') {
            targetContainer = parentState.el;
          } else if (parentState.def.type === 'TabControl' && parentState.tabPages) {
            const tIdx = Math.max(0, Math.min(parentState.tabPages.length - 1, Number(cdef.tabIndex ?? 0)));
            targetContainer = parentState.tabPages[tIdx] || surfaceEl;
          }
        }
      }
      targetContainer.appendChild(ctrlState.el);
    }

    hostEl.appendChild(surfaceEl);
    renderedForms.set(fdef.id, formState);
    formByName.set(fdef.name, formState);
  }

  // Global keyboard forwarding to active form's on_key_down
  const keyHandler = (e) => {
    if (destroyed || !activeFormId) return;
    const tag = (e.target && e.target.tagName) || '';
    if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') return;
    dispatchFormEvent(activeFormId, 'on_key_down', [e.key]);
  };
  window.addEventListener('keydown', keyHandler);

  // JS bridge exposed to Python `vp` SDK
  const jsBridge = {
    setFormProp(formId, key, valJson) {
      const formState = renderedForms.get(formId);
      if (!formState) return;
      const val = JSON.parse(valJson);
      formState.props[key] = val;
      if (key === 'title' && activeFormId === formId && titleTextEl) {
        titleTextEl.textContent = String(val);
      } else if (key === 'bg_color') {
        formState.surfaceEl.style.backgroundColor = String(val);
      } else if (key === 'width') {
        formState.surfaceEl.style.width = `${Number(val)}px`;
      } else if (key === 'height') {
        formState.surfaceEl.style.height = `${Number(val)}px`;
      }
    },

    setControlProp(formId, ctrlId, key, valJson) {
      const formState = renderedForms.get(formId);
      if (!formState) return;
      const ctrlState = formState.controls.get(ctrlId);
      if (!ctrlState) return;
      ctrlState.props[key] = JSON.parse(valJson);
      applyControlProps(formState, ctrlState);
    },

    callControlMethod(formId, ctrlId, method, argsJson) {
      const formState = renderedForms.get(formId);
      if (!formState) return;
      const ctrlState = formState.controls.get(ctrlId);
      if (!ctrlState) return;
      const args = JSON.parse(argsJson);

      if (method === 'focus' && ctrlState.el && typeof ctrlState.el.focus === 'function') {
        ctrlState.el.focus();
        return;
      }

      if (ctrlState.def.type === 'Canvas' && ctrlState.el) {
        const ctx = ctrlState.el.getContext('2d');
        if (!ctx) return;
        if (method === 'clear') {
          ctx.fillStyle = args[0] || ctrlState.props.bg_color || '#0f172a';
          ctx.fillRect(0, 0, ctrlState.el.width, ctrlState.el.height);
        } else if (method === 'rect') {
          const [x, y, w, h, fill, stroke, lw] = args;
          if (fill) {
            ctx.fillStyle = fill;
            ctx.fillRect(x, y, w, h);
          }
          if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = lw || 2;
            ctx.strokeRect(x, y, w, h);
          }
        } else if (method === 'circle') {
          const [x, y, r, fill, stroke, lw] = args;
          ctx.beginPath();
          ctx.arc(x, y, Math.max(0, r), 0, Math.PI * 2);
          if (fill) {
            ctx.fillStyle = fill;
            ctx.fill();
          }
          if (stroke) {
            ctx.strokeStyle = stroke;
            ctx.lineWidth = lw || 2;
            ctx.stroke();
          }
        } else if (method === 'line') {
          const [x1, y1, x2, y2, color, width] = args;
          ctx.beginPath();
          ctx.moveTo(x1, y1);
          ctx.lineTo(x2, y2);
          ctx.strokeStyle = color || '#ffffff';
          ctx.lineWidth = width || 2;
          ctx.lineCap = 'round';
          ctx.lineJoin = 'round';
          ctx.stroke();
        } else if (method === 'text') {
          const [x, y, text, color, size, align] = args;
          ctx.fillStyle = color || '#ffffff';
          ctx.font = `${size || 16}px "Segoe UI", sans-serif`;
          ctx.textAlign = align || 'left';
          ctx.textBaseline = 'top';
          ctx.fillText(String(text), x, y);
        } else if (method === 'image') {
          const [x, y, w, h, src] = args;
          const resolved = resolveMediaSource(src);
          if (resolved) {
            const img = new window.Image();
            img.onload = () => {
              if (!destroyed) ctx.drawImage(img, x, y, w, h);
            };
            img.src = resolved;
          }
        } else if (method === 'set_pixel') {
          const [px, py, color] = args;
          ctx.fillStyle = color || '#ffffff';
          ctx.fillRect(Math.floor(px), Math.floor(py), 1, 1);
        }
        return;
      }

      if (ctrlState.def.type === 'Sound') {
        if (method === 'play') {
          const [source, vol, loop] = args;
          const prev = activeAudios.get(ctrlId);
          if (prev) {
            try { prev.pause(); prev.currentTime = 0; } catch {}
            activeAudios.delete(ctrlId);
          }
          const resolved = resolveMediaSource(source);
          if (resolved) {
            const audio = new window.Audio(resolved);
            audio.volume = Math.max(0, Math.min(1, Number(vol ?? 0.7)));
            audio.loop = Boolean(loop);
            activeAudios.set(ctrlId, audio);
            audio.onended = () => {
              if (!audio.loop) {
                activeAudios.delete(ctrlId);
                dispatchControlEvent(formId, ctrlId, 'on_end', []);
              }
            };
            audio.play().catch(() => activeAudios.delete(ctrlId));
          }
        } else if (method === 'stop') {
          const prev = activeAudios.get(ctrlId);
          if (prev) {
            try { prev.pause(); prev.currentTime = 0; } catch {}
            activeAudios.delete(ctrlId);
          }
        }
        return;
      }

      if (ctrlState.def.type === 'Music') {
        if (method === 'play_beep') {
          synth.playTone(args[0], args[1], args[2], args[3] || 'triangle');
        } else if (method === 'play_note') {
          synth.playTone(synth.noteToFreq(args[0]), args[1], args[2], args[3] || 'triangle');
        } else if (method === 'play_melody') {
          const [notes, tempo, vol, wave] = args;
          const beatMs = Math.max(80, Math.round(60000 / Math.max(30, Number(tempo) || 120)));
          const arr = Array.isArray(notes) ? notes : [];
          arr.forEach((n, idx) => {
            const token = String(n || '').trim();
            if (!token || token === '-' || token.toUpperCase() === 'R') return;
            synth.playTone(
              synth.noteToFreq(token),
              Math.round(beatMs * 0.85),
              vol,
              wave || 'triangle',
              (idx * beatMs) / 1000
            );
          });
        } else if (method === 'play_effect') {
          synth.playEffect(args[0], args[1]);
        }
      }
    },

    showForm(formName) {
      showFormByNameOrId(formName);
    },

    closeApp() {
      destroy();
      onClose();
    },

    alert(msg) {
      window.alert(msg);
    },

    confirm(msg) {
      return window.confirm(msg);
    },

    prompt(msg, def) {
      return window.prompt(msg, def);
    },

    storageGet(ns, key) {
      try {
        return localStorage.getItem(`vp_app_${ns}_${key}`);
      } catch {
        return null;
      }
    },

    storageSet(ns, key, val) {
      try {
        localStorage.setItem(`vp_app_${ns}_${key}`, val);
      } catch {
        // ignore storage quota errors
      }
    },

    storageRemove(ns, key) {
      try {
        localStorage.removeItem(`vp_app_${ns}_${key}`);
      } catch {
        // ignore
      }
    },

    storageKeys(ns) {
      try {
        const prefix = `vp_app_${ns}_`;
        const out = [];
        for (let i = 0; i < localStorage.length; i++) {
          const k = localStorage.key(i);
          if (k && k.startsWith(prefix)) out.push(k.slice(prefix.length));
        }
        return JSON.stringify(out);
      } catch {
        return '[]';
      }
    },

    pickUploadFile(accept) {
      return new Promise((resolve) => {
        const input = document.createElement('input');
        input.type = 'file';
        if (accept) input.accept = accept;
        input.style.display = 'none';
        let settled = false;
        const finish = (val) => {
          if (settled) return;
          settled = true;
          input.remove();
          resolve(val);
        };
        input.onchange = async () => {
          const file = input.files && input.files[0];
          if (!file) {
            finish(null);
            return;
          }
          const meta = await writeUploadedFileToFs(file);
          finish(JSON.stringify(meta));
        };
        input.addEventListener('cancel', () => finish(null));
        document.body.appendChild(input);
        input.click();
      });
    },

    downloadFile(filename, payload, isBinary) {
      let blob;
      if (isBinary) {
        const binStr = atob(payload);
        const bytes = new Uint8Array(binStr.length);
        for (let i = 0; i < binStr.length; i++) {
          bytes[i] = binStr.charCodeAt(i);
        }
        blob = new Blob([bytes], { type: 'application/octet-stream' });
      } else {
        blob = new Blob([payload], { type: 'text/plain;charset=utf-8' });
      }
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = filename || 'download.txt';
      document.body.appendChild(a);
      a.click();
      document.body.removeChild(a);
      URL.revokeObjectURL(url);
    },

    getCanvasPngBase64(formId, ctrlId) {
      const formState = renderedForms.get(formId);
      if (!formState) return '';
      const ctrlState = formState.controls.get(ctrlId);
      if (!ctrlState || !ctrlState.el || typeof ctrlState.el.toDataURL !== 'function') return '';
      const dataUrl = ctrlState.el.toDataURL('image/png');
      const idx = dataUrl.indexOf(',');
      return idx >= 0 ? dataUrl.slice(idx + 1) : '';
    },

    getCanvasPixelHex(formId, ctrlId, x, y) {
      const formState = renderedForms.get(formId);
      if (!formState) return '#000000';
      const ctrlState = formState.controls.get(ctrlId);
      if (!ctrlState || !ctrlState.el) return '#000000';
      const ctx = ctrlState.el.getContext('2d');
      if (!ctx) return '#000000';
      const px = Math.max(0, Math.min(ctrlState.el.width - 1, Math.floor(x)));
      const py = Math.max(0, Math.min(ctrlState.el.height - 1, Math.floor(y)));
      const data = ctx.getImageData(px, py, 1, 1).data;
      const toHex = (n) => n.toString(16).padStart(2, '0');
      return `#${toHex(data[0])}${toHex(data[1])}${toHex(data[2])}`;
    },

    logError(tbStr, fileName, lineNo) {
      onError(tbStr, fileName, lineNo);
    },
  };

  async function writeUploadedFileToFs(file) {
    const uploadDir = '/vp_uploads';
    try {
      pyodide.FS.mkdir(uploadDir);
    } catch {
      // already exists
    }
    const safeName = (file.name || 'upload.bin').replace(/[\\/]/g, '_');
    const path = `${uploadDir}/${safeName}`;
    const buf = await file.arrayBuffer();
    pyodide.FS.writeFile(path, new Uint8Array(buf));
    return { name: file.name, path, size: buf.byteLength };
  }

  // Wire stdout / stderr capture
  pyodide.setStdout({
    batched: (msg) => {
      if (!destroyed) onStdout(msg);
    },
  });
  pyodide.setStderr({
    batched: (msg) => {
      if (!destroyed) onError(msg, '', 0);
    },
  });

  // Prepare clean virtual workspace & uploads directories in Pyodide FS
  const workDir = '/vp_workspace';
  const uploadDir = '/vp_uploads';
  try {
    pyodide.FS.mkdir(workDir);
  } catch {
    // already exists
  }
  try {
    pyodide.FS.mkdir(uploadDir);
  } catch {
    // already exists
  }

  // Write vp.py SDK & optional vp_debugger.py
  pyodide.FS.writeFile(`${workDir}/vp.py`, vpSdkSource, { encoding: 'utf8' });
  if (vpDebuggerSource) {
    pyodide.FS.writeFile(`${workDir}/vp_debugger.py`, vpDebuggerSource, { encoding: 'utf8' });
  }

  // Write user shared Python modules
  const moduleNames = [];
  for (const mod of project.modules || []) {
    const fname = mod.name.endsWith('.py') ? mod.name : `${mod.name}.py`;
    pyodide.FS.writeFile(`${workDir}/${fname}`, mod.code || '', { encoding: 'utf8' });
    moduleNames.push(fname.replace(/\.py$/, ''));
  }

  // Bootstrap Python sys.path, working directory & purge old user modules from sys.modules
  pyodide.globals.set('__vp_js_bridge__', jsBridge);
  pyodide.globals.set('__vp_user_mod_names__', JSON.stringify(moduleNames));
  pyodide.runPython(`
import os, sys, json
os.chdir('/vp_workspace')
if '/vp_workspace' not in sys.path:
    sys.path.insert(0, '/vp_workspace')
for _m in ['vp', 'vp_debugger'] + json.loads(__vp_user_mod_names__):
    if _m in sys.modules:
        del sys.modules[_m]
import vp
vp._init_bridge(__vp_js_bridge__)
__vp_dispatch_form_event__ = vp._dispatch_form_event
__vp_dispatch_control_event__ = vp._dispatch_control_event
__vp_sync_control_from_dom__ = vp._sync_control_from_dom
`);

  // Initialize debugger session if debugMode is enabled
  if (debugMode && vpDebuggerSource) {
    const jsDbgCb = {
      onPause(payloadJson) {
        if (!destroyed) {
          onDebugPause(JSON.parse(payloadJson));
        }
      },
      onResume() {
        if (!destroyed) {
          onDebugResume();
        }
      },
    };
    pyodide.globals.set('__vp_js_dbg_cb__', jsDbgCb);
    pyodide.globals.set('__vp_bp_json__', JSON.stringify(breakpoints || {}));
    pyodide.runPython(`
import vp_debugger
__vp_dbg__ = vp_debugger._DebugSession(__vp_js_dbg_cb__)
__vp_dbg__.set_breakpoints(__vp_bp_json__)
`);
    debugSession = pyodide.globals.get('__vp_dbg__');
  }

  // Register and execute each form's Python code in its own isolated module namespace
  for (const fdef of project.forms) {
    pyodide.globals.set('__vp_form_json__', JSON.stringify(fdef));
    pyodide.globals.set('__vp_form_id__', fdef.id);
    pyodide.globals.set('__vp_form_file__', `${fdef.name}.py`);
    pyodide.globals.set('__vp_form_code__', fdef.code || '');
    pyodide.globals.set('__vp_use_debug__', Boolean(debugMode && vpDebuggerSource));

    try {
      pyodide.runPython(`
import vp
vp._register_form(__vp_form_json__)
vp._set_current_form(__vp_form_id__)
_form_ns = {'__name__': __vp_form_file__[:-3], '__file__': __vp_form_file__}
if __vp_use_debug__:
    import vp_debugger
    _form_ns['__vp_dbg__'] = __vp_dbg__
    _compiled = vp_debugger.compile_instrumented(__vp_form_code__, __vp_form_file__)
else:
    _compiled = compile(__vp_form_code__, __vp_form_file__, 'exec')
exec(_compiled, _form_ns)
`);
    } catch (err) {
      // Extract user line number from syntax/runtime errors during form load
      const text = String(err);
      const match = text.match(/File "([^"]+\.py)", line (\d+)/);
      onError(text, match ? match[1] : `${fdef.name}.py`, match ? parseInt(match[2], 10) : 1);
    }
  }

  // Show startup form
  const startup = project.forms.find((f) => f.id === project.startupFormId) || project.forms[0];
  if (startup) {
    showFormByNameOrId(startup.id);
  }

  function destroy() {
    if (destroyed) return;
    destroyed = true;
    window.removeEventListener('keydown', keyHandler);
    for (const fState of renderedForms.values()) {
      stopFormTimers(fState);
    }
    for (const audio of activeAudios.values()) {
      try { audio.pause(); } catch {}
    }
    activeAudios.clear();
    for (const url of createdBlobUrls) {
      try { URL.revokeObjectURL(url); } catch {}
    }
    createdBlobUrls.length = 0;
    if (debugSession) {
      try {
        debugSession.resume('stop');
      } catch {
        // ignore
      }
      debugSession = null;
    }
  }

  return {
    destroy,
    debugResume(action) {
      if (debugSession && !destroyed) {
        debugSession.resume(action);
      }
    },
    updateBreakpoints(bpMap) {
      if (debugSession && !destroyed) {
        debugSession.set_breakpoints(JSON.stringify(bpMap || {}));
      }
    },
  };
}

export { mountVpApp };
