import React, { useEffect, useMemo, useState } from 'react';
import { Package, Search, X, Plus, Check, Loader2, Trash2 } from 'lucide-react';
import {
  ensurePackagesLoaded,
  fetchPyodidePackageCatalog,
  PackageCatalogItem,
  POPULAR_PACKAGES,
} from '../runtime/packageManager';
import { useProjectStore } from '../store/useProjectStore';

export const PackageManagerModal: React.FC = () => {
  const showPackageModal = useProjectStore((s) => s.showPackageModal);
  const setShowPackageModal = useProjectStore((s) => s.setShowPackageModal);
  const projectPackages = useProjectStore((s) => s.project.packages ?? []);
  const setProjectPackages = useProjectStore((s) => s.setProjectPackages);
  const packageLoadStatus = useProjectStore((s) => s.packageLoadStatus);
  const setPackageLoadStatus = useProjectStore((s) => s.setPackageLoadStatus);
  const appendConsole = useProjectStore((s) => s.appendConsole);

  const [catalog, setCatalog] = useState<PackageCatalogItem[]>(POPULAR_PACKAGES);
  const [loadingCatalog, setLoadingCatalog] = useState(false);
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<string[]>([]);

  useEffect(() => {
    if (!showPackageModal) return;
    setSelected([...projectPackages]);
    setQuery('');
    setLoadingCatalog(true);
    fetchPyodidePackageCatalog()
      .then((items) => setCatalog(items))
      .finally(() => setLoadingCatalog(false));
  }, [showPackageModal, projectPackages]);

  const filtered = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return catalog.slice(0, 40);
    }
    return catalog
      .filter(
        (item) =>
          item.name.toLowerCase().includes(q) ||
          item.description.toLowerCase().includes(q) ||
          item.imports.some((imp) => imp.toLowerCase().includes(q))
      )
      .slice(0, 60);
  }, [catalog, query]);

  if (!showPackageModal) return null;

  const togglePackage = (name: string) => {
    setSelected((prev) =>
      prev.includes(name) ? prev.filter((p) => p !== name) : [...prev, name]
    );
  };

  const handleSave = () => {
    setProjectPackages(selected);
    setShowPackageModal(false);

    if (selected.length > 0) {
      appendConsole({
        level: 'info',
        text: `Pre-loading Python package(s): ${selected.join(', ')} (for runtime & autocomplete)...`,
      });
      ensurePackagesLoaded(selected, (st) => setPackageLoadStatus(st))
        .then(() => {
          appendConsole({
            level: 'info',
            text: `Packages ready: ${selected.join(', ')} — autocomplete enabled!`,
          });
        })
        .catch((err) => {
          appendConsole({
            level: 'error',
            text: `Failed to load package(s): ${err?.message || err}`,
          });
        });
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setShowPackageModal(false);
      }}
    >
      <div
        className="w-full max-w-2xl max-h-[85vh] rounded-xl shadow-2xl border flex flex-col overflow-hidden"
        style={{
          backgroundColor: 'var(--ide-surface)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text)',
        }}
      >
        {/* Header */}
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <div className="flex items-center gap-2">
            <Package className="w-4 h-4 text-purple-600 dark:text-purple-400" />
            <div>
              <h3 className="font-semibold text-sm">Python Package Manager (Pyodide)</h3>
              <p className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
                Select third-party packages for this project. Saved in .vpproj & loaded automatically for autocomplete and runtime.
              </p>
            </div>
          </div>
          <button
            onClick={() => setShowPackageModal(false)}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Selected Packages Pills */}
        <div className="px-4 py-2.5 border-b space-y-1.5" style={{ borderColor: 'var(--ide-border-subtle)' }}>
          <div className="text-[11px] font-semibold" style={{ color: 'var(--ide-text-muted)' }}>
            Selected for this project ({selected.length}):
          </div>
          {selected.length === 0 ? (
            <div className="text-xs italic" style={{ color: 'var(--ide-text-muted)' }}>
              No external packages selected (Python standard library is always available).
            </div>
          ) : (
            <div className="flex flex-wrap gap-1.5">
              {selected.map((pkg) => {
                const isLoaded = packageLoadStatus.loaded.includes(pkg);
                const isLoading = packageLoadStatus.loading.includes(pkg);
                return (
                  <span
                    key={pkg}
                    className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full text-xs font-mono border bg-purple-50 text-purple-800 border-purple-300 dark:bg-purple-500/20 dark:text-purple-200 dark:border-purple-500/40"
                  >
                    {isLoading ? (
                      <Loader2 className="w-3 h-3 animate-spin" />
                    ) : isLoaded ? (
                      <Check className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                    ) : null}
                    <span>{pkg}</span>
                    <button
                      onClick={() => togglePackage(pkg)}
                      title={`Remove ${pkg}`}
                      className="hover:text-red-600"
                    >
                      <Trash2 className="w-3 h-3" />
                    </button>
                  </span>
                );
              })}
            </div>
          )}
        </div>

        {/* Search Input */}
        <div className="px-4 py-2.5 border-b" style={{ borderColor: 'var(--ide-border-subtle)' }}>
          <div
            className="flex items-center gap-2 px-2.5 py-1.5 rounded-md border"
            style={{
              backgroundColor: 'var(--ide-surface-alt)',
              borderColor: 'var(--ide-border)',
            }}
          >
            <Search className="w-4 h-4 opacity-60" />
            <input
              autoFocus
              type="text"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder={`Search ${catalog.length} Pyodide packages (e.g. pandas, numpy, matplotlib, pillow)...`}
              className="flex-1 bg-transparent outline-none text-xs"
              style={{ color: 'var(--ide-text)' }}
            />
            {loadingCatalog && <Loader2 className="w-3.5 h-3.5 animate-spin opacity-60" />}
          </div>
        </div>

        {/* Package List */}
        <div className="flex-1 overflow-y-auto divide-y" style={{ borderColor: 'var(--ide-border-subtle)' }}>
          {filtered.length === 0 ? (
            <div className="p-6 text-center text-xs" style={{ color: 'var(--ide-text-muted)' }}>
              No matching Pyodide packages found for "{query}".
            </div>
          ) : (
            filtered.map((item) => {
              const isAdded = selected.includes(item.name);
              const primaryImport = item.imports[0];
              const showImportHint = primaryImport && primaryImport.toLowerCase() !== item.name.toLowerCase();
              return (
                <div
                  key={item.name}
                  className="px-4 py-2.5 flex items-center justify-between gap-3 hover:bg-black/3 dark:hover:bg-white/5"
                >
                  <div className="min-w-0">
                    <div className="flex items-center gap-2 flex-wrap">
                      <span className="font-mono font-semibold text-xs">{item.name}</span>
                      <span className="text-[10px] font-mono opacity-60">v{item.version}</span>
                      {item.popular && (
                        <span className="text-[10px] px-1.5 py-0.2 rounded-full bg-blue-100 text-blue-800 dark:bg-blue-500/20 dark:text-blue-300 font-medium">
                          {item.category || 'Popular'}
                        </span>
                      )}
                      {showImportHint && (
                        <span className="text-[10px] font-mono px-1.5 py-0.2 rounded bg-slate-100 text-slate-700 dark:bg-slate-700 dark:text-slate-200">
                          import {primaryImport}
                        </span>
                      )}
                    </div>
                    <p className="text-[11px] mt-0.5 truncate" style={{ color: 'var(--ide-text-muted)' }}>
                      {item.description}
                    </p>
                  </div>

                  <button
                    onClick={() => togglePackage(item.name)}
                    className={`px-2.5 py-1 rounded-md text-xs font-medium flex items-center gap-1 flex-shrink-0 border transition-colors ${
                      isAdded
                        ? 'bg-emerald-100 text-emerald-800 border-emerald-300 hover:bg-red-100 hover:text-red-700 hover:border-red-300 dark:bg-emerald-500/20 dark:text-emerald-300 dark:border-emerald-500/40'
                        : 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                    }`}
                  >
                    {isAdded ? (
                      <>
                        <Check className="w-3.5 h-3.5" />
                        <span>Added</span>
                      </>
                    ) : (
                      <>
                        <Plus className="w-3.5 h-3.5" />
                        <span>Add</span>
                      </>
                    )}
                  </button>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div
          className="px-4 py-3 border-t flex items-center justify-between text-xs"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <span className="text-[11px]" style={{ color: 'var(--ide-text-muted)' }}>
            Tip: Heavy packages like pandas/numpy take ~3–8s to download on first use, then cache in browser.
          </span>
          <div className="flex items-center gap-2">
            <button
              onClick={() => setShowPackageModal(false)}
              className="px-3 py-1.5 rounded-md border font-medium hover:bg-black/5 dark:hover:bg-white/10"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              Cancel
            </button>
            <button
              onClick={handleSave}
              className="px-4 py-1.5 rounded-md bg-purple-600 hover:bg-purple-700 text-white font-semibold"
            >
              Save &amp; Load Packages
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};
