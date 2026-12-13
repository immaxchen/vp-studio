import { ExportHtmlOptions, VPProject } from '../types/project';
import { PYODIDE_INDEX_URL, PYODIDE_SCRIPT_URL } from './pyodideManager';
import runtimeEngineRaw from './runtimeEngine.js?raw';
import runtimeStylesRaw from './runtimeStyles.css?raw';
import vpSdkRaw from './vpSdk.py?raw';

function escapeForScriptTag(str: string): string {
  return str.replace(/<\/script/gi, '<\\/script');
}

function escapeHtml(str: string): string {
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

/**
 * Generates a single, self-contained HTML file that can be double-clicked locally
 * and executed directly in any modern browser (loading Pyodide from jsDelivr CDN).
 */
export function buildStandaloneHtml(project: VPProject, options: ExportHtmlOptions): string {
  const inlineRuntimeJs = runtimeEngineRaw.replace(/export\s*\{[^}]*\};?\s*$/, '');
  const projectJson = escapeForScriptTag(JSON.stringify(project));
  const vpSdkJson = escapeForScriptTag(JSON.stringify(vpSdkRaw));
  const pageTitle = escapeHtml(options.title || project.name || 'VP Studio App');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="UTF-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1.0" />
  <title>${pageTitle}</title>
  <style>
    * { box-sizing: border-box; }
    html, body {
      margin: 0;
      padding: 0;
      min-height: 100vh;
      font-family: "Segoe UI", -apple-system, BlinkMacSystemFont, Roboto, sans-serif;
      background: linear-gradient(135deg, #e2e8f0 0%, #f1f5f9 100%);
      color: #0f172a;
      display: flex;
      flex-direction: column;
      align-items: center;
      justify-content: center;
    }
    #vp-loader {
      display: flex;
      flex-direction: column;
      align-items: center;
      gap: 12px;
      padding: 28px 36px;
      background: #ffffff;
      border-radius: 12px;
      box-shadow: 0 12px 32px rgba(15, 23, 42, 0.14);
      font-size: 14px;
      color: #334155;
    }
    .vp-spinner {
      width: 30px;
      height: 30px;
      border: 3px solid #dbeafe;
      border-top-color: #2563eb;
      border-radius: 50%;
      animation: vp-spin 0.8s linear infinite;
    }
    @keyframes vp-spin { to { transform: rotate(360deg); } }
    #vp-app-mount {
      margin: 20px;
    }
    #vp-console-drawer {
      position: fixed;
      left: 0;
      right: 0;
      bottom: 0;
      background: #0f172a;
      color: #e2e8f0;
      font-family: Consolas, "Courier New", monospace;
      font-size: 12px;
      max-height: 220px;
      display: none;
      flex-direction: column;
      border-top: 2px solid #334155;
      z-index: 9999;
    }
    #vp-console-header {
      display: flex;
      justify-content: space-between;
      align-items: center;
      padding: 4px 10px;
      background: #1e293b;
      font-family: "Segoe UI", sans-serif;
      font-size: 12px;
    }
    #vp-console-body {
      padding: 8px 10px;
      overflow-y: auto;
      white-space: pre-wrap;
      line-height: 1.45;
    }
    .vp-log-err { color: #fca5a5; }
    .vp-footer-bar {
      position: fixed;
      right: 12px;
      bottom: 10px;
      display: flex;
      align-items: center;
      gap: 8px;
      z-index: 9998;
    }
    #vp-console-toggle {
      display: inline-flex;
      align-items: center;
      gap: 6px;
      padding: 5px 10px;
      border-radius: 999px;
      border: 1px solid #cbd5e1;
      background: rgba(255, 255, 255, 0.92);
      color: #334155;
      font-family: Consolas, "Courier New", monospace;
      font-size: 11px;
      font-weight: 600;
      cursor: pointer;
      box-shadow: 0 2px 8px rgba(15, 23, 42, 0.12);
      transition: background 0.15s ease;
    }
    #vp-console-toggle:hover {
      background: #ffffff;
      border-color: #94a3b8;
    }
    #vp-console-err-dot {
      display: none;
      width: 7px;
      height: 7px;
      border-radius: 50%;
      background: #ef4444;
    }
    .vp-badge {
      font-size: 11px;
      color: #64748b;
      opacity: 0.75;
    }
    ${runtimeStylesRaw}
  </style>
</head>
<body>
  <div id="vp-loader">
    <div class="vp-spinner"></div>
    <div id="vp-loader-text">Loading Python runtime...</div>
  </div>
  <div id="vp-app-mount" style="display:none;"></div>

  <div id="vp-console-drawer">
    <div id="vp-console-header">
      <span>Python Output Console</span>
      <button id="vp-console-close" title="Minimize Console" style="background:none;border:none;color:#cbd5e1;cursor:pointer;font-size:15px;padding:0 4px;">×</button>
    </div>
    <div id="vp-console-body"></div>
  </div>
  <div class="vp-footer-bar">
    <span class="vp-badge">Built with VP Studio</span>
    <button id="vp-console-toggle" title="Show / Hide Python Output Console">
      <span>&gt;_ Console</span>
      <span id="vp-console-err-dot"></span>
    </button>
  </div>

  <script src="${PYODIDE_SCRIPT_URL}"></script>
  <script>
  (function() {
    const VP_PROJECT = ${projectJson};
    const VP_SDK_SOURCE = ${vpSdkJson};
    const WINDOW_STYLE = ${JSON.stringify(options.windowStyle)};
    const CONSOLE_MODE = ${JSON.stringify(options.consoleMode)};

    ${inlineRuntimeJs}

    const loaderEl = document.getElementById('vp-loader');
    const loaderText = document.getElementById('vp-loader-text');
    const mountEl = document.getElementById('vp-app-mount');
    const consoleDrawer = document.getElementById('vp-console-drawer');
    const consoleBody = document.getElementById('vp-console-body');
    const consoleClose = document.getElementById('vp-console-close');
    const consoleToggle = document.getElementById('vp-console-toggle');
    const consoleErrDot = document.getElementById('vp-console-err-dot');

    let consoleOpen = CONSOLE_MODE === 'always';
    function setConsoleOpen(open) {
      consoleOpen = open;
      consoleDrawer.style.display = open ? 'flex' : 'none';
      if (open) consoleErrDot.style.display = 'none';
    }
    setConsoleOpen(consoleOpen);

    consoleClose.onclick = () => setConsoleOpen(false);
    consoleToggle.onclick = () => setConsoleOpen(!consoleOpen);

    function appendLog(text, isError) {
      const line = document.createElement('div');
      if (isError) line.className = 'vp-log-err';
      line.textContent = text;
      consoleBody.appendChild(line);
      consoleBody.scrollTop = consoleBody.scrollHeight;

      if (isError) {
        if (CONSOLE_MODE === 'auto') {
          setConsoleOpen(true);
        } else if (!consoleOpen) {
          consoleErrDot.style.display = 'inline-block';
        }
      }
    }

    async function boot() {
      try {
        if (typeof window.loadPyodide !== 'function') {
          throw new Error('Could not load Pyodide from CDN. Please check your internet connection.');
        }
        const pyodide = await window.loadPyodide({ indexURL: ${JSON.stringify(PYODIDE_INDEX_URL)} });
        const pkgs = Array.isArray(VP_PROJECT.packages) ? VP_PROJECT.packages : [];
        if (pkgs.length > 0) {
          loaderText.textContent = 'Installing Python packages (' + pkgs.join(', ') + ')...';
          await pyodide.loadPackage(pkgs);
        }
        loaderEl.style.display = 'none';
        mountEl.style.display = 'block';
        await mountVpApp({
          mountEl,
          project: VP_PROJECT,
          pyodide,
          vpSdkSource: VP_SDK_SOURCE,
          windowStyle: WINDOW_STYLE,
          onStdout: (msg) => appendLog(msg, false),
          onError: (msg) => appendLog(msg, true),
          onClose: () => {
            mountEl.innerHTML = '<div style="padding:24px;background:#fff;border-radius:10px;box-shadow:0 6px 20px rgba(0,0,0,0.1);text-align:center;"><p style="margin:0 0 12px;font-weight:600;">Application Closed</p><button onclick="location.reload()" style="padding:6px 14px;background:#2563eb;color:#fff;border:none;border-radius:6px;cursor:pointer;">Restart App</button></div>';
          },
        });
      } catch (err) {
        loaderText.textContent = 'Failed to start: ' + (err && err.message ? err.message : String(err));
        loaderText.style.color = '#dc2626';
        appendLog(String(err), true);
      }
    }

    boot();
  })();
  </script>
</body>
</html>
`;
}

export function downloadStandaloneHtml(project: VPProject, options: ExportHtmlOptions): void {
  const html = buildStandaloneHtml(project, options);
  const blob = new Blob([html], { type: 'text/html;charset=utf-8' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  const safeName =
    (options.title || project.name).replace(/[^a-zA-Z0-9_-]+/g, '_').replace(/^_+|_+$/g, '') ||
    'vp_app';
  a.href = url;
  a.download = `${safeName}.html`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}
