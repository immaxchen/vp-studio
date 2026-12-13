export const PYODIDE_VERSION = '0.27.5';
export const PYODIDE_INDEX_URL = `https://cdn.jsdelivr.net/pyodide/v${PYODIDE_VERSION}/full/`;
export const PYODIDE_SCRIPT_URL = `${PYODIDE_INDEX_URL}pyodide.js`;

let pyodidePromise: Promise<any> | null = null;
let pyodideInstance: any = null;

function loadScript(src: string): Promise<void> {
  return new Promise((resolve, reject) => {
    const existing = document.querySelector(`script[src="${src}"]`);
    if (existing) {
      if ((window as any).loadPyodide) {
        resolve();
        return;
      }
      existing.addEventListener('load', () => resolve());
      existing.addEventListener('error', () => reject(new Error(`Failed to load ${src}`)));
      return;
    }
    const script = document.createElement('script');
    script.src = src;
    script.async = true;
    script.onload = () => resolve();
    script.onerror = () => reject(new Error(`Failed to load Pyodide from CDN (${src})`));
    document.head.appendChild(script);
  });
}

export async function getPyodide(
  onStatus?: (status: 'loading' | 'ready' | 'error', error?: string) => void
): Promise<any> {
  if (pyodideInstance) {
    onStatus?.('ready');
    return pyodideInstance;
  }

  if (!pyodidePromise) {
    onStatus?.('loading');
    pyodidePromise = (async () => {
      try {
        await loadScript(PYODIDE_SCRIPT_URL);
        const loadPyodide = (window as any).loadPyodide;
        if (typeof loadPyodide !== 'function') {
          throw new Error('window.loadPyodide is not available after script load.');
        }
        const instance = await loadPyodide({ indexURL: PYODIDE_INDEX_URL });
        pyodideInstance = instance;
        onStatus?.('ready');
        return instance;
      } catch (err: any) {
        pyodidePromise = null;
        const msg = err?.message || String(err);
        onStatus?.('error', msg);
        throw err;
      }
    })();
  } else {
    onStatus?.('loading');
  }

  return pyodidePromise;
}
