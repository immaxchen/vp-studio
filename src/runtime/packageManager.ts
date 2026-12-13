import { getPyodide, PYODIDE_INDEX_URL } from './pyodideManager';

export interface PackageCatalogItem {
  name: string;
  version: string;
  imports: string[];
  description: string;
  popular?: boolean;
  category?: string;
}

export interface IntrospectedMember {
  name: string;
  kind: 'function' | 'class' | 'module' | 'variable';
  detail: string;
}

export const POPULAR_PACKAGES: PackageCatalogItem[] = [
  {
    name: 'numpy',
    version: 'built-in',
    imports: ['numpy'],
    description: 'Fast numerical arrays, matrices, and math functions.',
    popular: true,
    category: 'Data & Math',
  },
  {
    name: 'pandas',
    version: 'built-in',
    imports: ['pandas'],
    description: 'DataFrames for reading CSV/JSON, filtering, grouping & analysis.',
    popular: true,
    category: 'Data & Math',
  },
  {
    name: 'matplotlib',
    version: 'built-in',
    imports: ['matplotlib'],
    description: 'Publication-quality charts and scientific plotting.',
    popular: true,
    category: 'Visualization',
  },
  {
    name: 'pillow',
    version: 'built-in',
    imports: ['PIL'],
    description: 'Image editing, resizing, filters, and drawing (`from PIL import Image`).',
    popular: true,
    category: 'Media',
  },
  {
    name: 'scipy',
    version: 'built-in',
    imports: ['scipy'],
    description: 'Scientific algorithms, statistics, optimization & signal processing.',
    popular: true,
    category: 'Data & Math',
  },
  {
    name: 'sympy',
    version: 'built-in',
    imports: ['sympy'],
    description: 'Symbolic algebra, equation solving, and calculus.',
    popular: true,
    category: 'Data & Math',
  },
  {
    name: 'scikit-learn',
    version: 'built-in',
    imports: ['sklearn'],
    description: 'Machine learning models, classification, regression & clustering.',
    popular: true,
    category: 'AI & ML',
  },
  {
    name: 'beautifulsoup4',
    version: 'built-in',
    imports: ['bs4'],
    description: 'Parse and extract data from HTML and XML documents (`from bs4 import BeautifulSoup`).',
    popular: true,
    category: 'Text & Web',
  },
  {
    name: 'networkx',
    version: 'built-in',
    imports: ['networkx'],
    description: 'Create, analyze, and traverse graphs and networks.',
    popular: true,
    category: 'Data & Math',
  },
  {
    name: 'pyyaml',
    version: 'built-in',
    imports: ['yaml'],
    description: 'Read and write YAML configuration files (`import yaml`).',
    popular: true,
    category: 'Text & Web',
  },
  {
    name: 'regex',
    version: 'built-in',
    imports: ['regex'],
    description: 'Enhanced regular expressions with full Unicode support.',
    popular: true,
    category: 'Text & Web',
  },
];

let cachedCatalog: PackageCatalogItem[] | null = null;
let catalogFetchPromise: Promise<PackageCatalogItem[]> | null = null;

const loadedPackagesSet = new Set<string>();
const inFlightPackageLoads = new Map<string, Promise<void>>();
const introspectedModules = new Map<string, IntrospectedMember[]>();

/**
 * Fetches Pyodide's official `pyodide-lock.json` catalog (~250+ built-in packages)
 * and merges it with curated descriptions for popular libraries.
 */
export async function fetchPyodidePackageCatalog(): Promise<PackageCatalogItem[]> {
  if (cachedCatalog) return cachedCatalog;
  if (catalogFetchPromise) return catalogFetchPromise;

  const popularMap = new Map(POPULAR_PACKAGES.map((p) => [p.name.toLowerCase(), p]));

  catalogFetchPromise = (async () => {
    try {
      const res = await fetch(`${PYODIDE_INDEX_URL}pyodide-lock.json`);
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      const lock = await res.json();
      const rawPkgs: Record<string, any> = lock?.packages ?? {};
      const items: PackageCatalogItem[] = [];

      for (const entry of Object.values(rawPkgs)) {
        if (!entry || !entry.name) continue;
        // Skip internal shared-library / non-python artifacts
        if (entry.package_type === 'shared_library' || entry.package_type === 'cpython_module') {
          continue;
        }
        const key = String(entry.name).toLowerCase();
        const pop = popularMap.get(key);
        const imports: string[] = Array.isArray(entry.imports) && entry.imports.length > 0
          ? entry.imports
          : [entry.name];
        items.push({
          name: entry.name,
          version: entry.version || 'built-in',
          imports,
          description: pop?.description || `Pyodide built-in Python package (${imports.slice(0, 2).join(', ')}).`,
          popular: Boolean(pop),
          category: pop?.category || 'Pyodide Library',
        });
      }

      // Sort: popular first, then alphabetical
      items.sort((a, b) => {
        if (a.popular && !b.popular) return -1;
        if (!a.popular && b.popular) return 1;
        return a.name.localeCompare(b.name);
      });

      cachedCatalog = items;
      return items;
    } catch {
      return POPULAR_PACKAGES;
    } finally {
      catalogFetchPromise = null;
    }
  })();

  return catalogFetchPromise;
}

export function getLoadedPackages(): string[] {
  return Array.from(loadedPackagesSet);
}

export function getIntrospectedMembers(importName: string): IntrospectedMember[] | null {
  return introspectedModules.get(importName) ?? null;
}

/**
 * Uses live Pyodide Python `inspect` + `dir()` to extract public members for a module
 * so Monaco Editor gets real autocomplete (e.g. `pd.read_csv`, `np.array`, `math.sqrt`).
 */
export function introspectPythonModule(pyodide: any, importName: string): IntrospectedMember[] {
  const existing = introspectedModules.get(importName);
  if (existing) return existing;

  try {
    pyodide.globals.set('__vp_inspect_mod__', importName);
    const jsonStr: string = pyodide.runPython(`
import importlib, inspect, json
_out = []
try:
    _mod = importlib.import_module(__vp_inspect_mod__)
    for _name in dir(_mod):
        if _name.startswith('_'):
            continue
        try:
            _obj = getattr(_mod, _name)
        except Exception:
            continue
        if inspect.isclass(_obj):
            _kind = 'class'
            _detail = f'class {_name}'
        elif callable(_obj):
            _kind = 'function'
            try:
                _sig = str(inspect.signature(_obj))
                if len(_sig) > 64:
                    _sig = _sig[:61] + '...)'
                _detail = f'{_name}{_sig}'
            except Exception:
                _detail = f'{_name}(...)'
        elif inspect.ismodule(_obj):
            _kind = 'module'
            _detail = f'module {_name}'
        else:
            _kind = 'variable'
            _detail = type(_obj).__name__
        _out.append({'name': _name, 'kind': _kind, 'detail': _detail})
        if len(_out) >= 260:
            break
except Exception:
    pass
json.dumps(_out)
`);
    const parsed: IntrospectedMember[] = JSON.parse(jsonStr);
    if (parsed.length > 0) {
      introspectedModules.set(importName, parsed);
    }
    return parsed;
  } catch {
    return [];
  }
}

/**
 * Ensures all specified Pyodide packages are loaded (deduplicating concurrent loads)
 * and introspects their top-level import modules for Monaco autocomplete.
 */
export async function ensurePackagesLoaded(
  packages: string[],
  onProgress?: (state: { loading: string[]; loaded: string[]; error: string | null }) => void
): Promise<void> {
  const clean = Array.from(new Set((packages || []).map((p) => p.trim()).filter(Boolean)));
  if (clean.length === 0) {
    onProgress?.({ loading: [], loaded: getLoadedPackages(), error: null });
    return;
  }

  const missing = clean.filter((p) => !loadedPackagesSet.has(p));
  if (missing.length === 0) {
    onProgress?.({ loading: [], loaded: getLoadedPackages(), error: null });
    return;
  }

  onProgress?.({ loading: missing, loaded: getLoadedPackages(), error: null });

  try {
    const pyodide = await getPyodide();
    const catalog = cachedCatalog ?? POPULAR_PACKAGES;
    const catMap = new Map(catalog.map((c) => [c.name.toLowerCase(), c]));

    // Wait on any already in-flight packages, and kick off new ones
    const toStart: string[] = [];
    const waitPromises: Promise<void>[] = [];

    for (const pkg of missing) {
      const existingPromise = inFlightPackageLoads.get(pkg);
      if (existingPromise) {
        waitPromises.push(existingPromise);
      } else {
        toStart.push(pkg);
      }
    }

    if (toStart.length > 0) {
      const batchPromise = (async () => {
        await pyodide.loadPackage(toStart);
        for (const pkg of toStart) {
          loadedPackagesSet.add(pkg);
          const meta = catMap.get(pkg.toLowerCase());
          const importNames = meta?.imports ?? [pkg.replace(/-/g, '_')];
          for (const imp of importNames.slice(0, 2)) {
            introspectPythonModule(pyodide, imp);
          }
        }
      })();

      for (const pkg of toStart) {
        inFlightPackageLoads.set(pkg, batchPromise);
      }
      waitPromises.push(batchPromise);
      try {
        await batchPromise;
      } finally {
        for (const pkg of toStart) {
          inFlightPackageLoads.delete(pkg);
        }
      }
    }

    await Promise.all(waitPromises);
    onProgress?.({ loading: [], loaded: getLoadedPackages(), error: null });
  } catch (err: any) {
    const msg = err?.message || String(err);
    onProgress?.({ loading: [], loaded: getLoadedPackages(), error: msg });
    throw err;
  }
}

/**
 * Introspects common Python standard library modules once Pyodide is warm
 * so `math.`, `random.`, `json.`, `datetime.`, `csv.`, `re.` have real autocomplete.
 */
export function warmStdlibIntrospection(pyodide: any): void {
  const stdlibs = ['math', 'random', 'json', 'datetime', 'csv', 're', 'os', 'statistics', 'pathlib'];
  for (const mod of stdlibs) {
    if (!introspectedModules.has(mod)) {
      introspectPythonModule(pyodide, mod);
    }
  }
}
