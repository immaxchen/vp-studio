import React, { useEffect, useRef, useState } from 'react';
import { Sparkles, X } from 'lucide-react';
import { CONTROL_REGISTRY } from '../controls/registry';
import { useProjectStore } from '../store/useProjectStore';
import { validatePythonIdentifier } from '../utils/codeGen';

export const NameControlModal: React.FC = () => {
  const pendingPlacement = useProjectStore((s) => s.pendingPlacement);
  const setPendingPlacement = useProjectStore((s) => s.setPendingPlacement);
  const addControl = useProjectStore((s) => s.addControl);
  const activeForm = useProjectStore((s) => s.getActiveForm());

  const [name, setName] = useState('');
  const [caption, setCaption] = useState('');
  const [touched, setTouched] = useState(false);
  const nameInputRef = useRef<HTMLInputElement>(null);

  const def = pendingPlacement ? CONTROL_REGISTRY[pendingPlacement.type] : null;

  useEffect(() => {
    if (pendingPlacement && def) {
      setName(def.prefix);
      setCaption(def.captionProp ? String(def.defaultProps[def.captionProp] ?? '') : '');
      setTouched(false);
      // Focus input and place caret right after prefix (e.g. "btn_|")
      setTimeout(() => {
        const el = nameInputRef.current;
        if (el) {
          el.focus();
          el.setSelectionRange(def.prefix.length, def.prefix.length);
        }
      }, 20);
    }
  }, [pendingPlacement, def]);

  if (!pendingPlacement || !def || !activeForm) return null;

  const existingNames = activeForm.controls.map((c) => c.name);
  const validation = validatePythonIdentifier(name, existingNames);

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!validation.valid) return;
    addControl(
      pendingPlacement.type,
      name.trim(),
      pendingPlacement.x,
      pendingPlacement.y,
      def.captionProp ? caption : undefined,
      pendingPlacement.parentId ?? null,
      pendingPlacement.tabIndex
    );
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/45 backdrop-blur-[1px]"
      onKeyDown={(e) => {
        if (e.key === 'Escape') setPendingPlacement(null);
      }}
    >
      <div
        className="w-[410px] rounded-xl shadow-2xl border overflow-hidden"
        style={{
          backgroundColor: 'var(--ide-surface)',
          borderColor: 'var(--ide-border)',
          color: 'var(--ide-text)',
        }}
      >
        <div
          className="px-4 py-3 border-b flex items-center justify-between"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border-subtle)',
          }}
        >
          <div className="flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-blue-600" />
            <h3 className="font-semibold text-sm">Name New {def.label}</h3>
          </div>
          <button
            onClick={() => setPendingPlacement(null)}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-4 space-y-3.5">
          <p className="text-xs leading-relaxed" style={{ color: 'var(--ide-text-muted)' }}>
            Give your <strong>{def.label}</strong> a clear Python <code className="px-1 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400">snake_case</code> name so your code is easy to read (e.g.{' '}
            <button
              type="button"
              onClick={() => {
                setName(def.placeholderName);
                setTouched(true);
                nameInputRef.current?.focus();
              }}
              className="underline text-blue-600 dark:text-blue-400 hover:opacity-80"
            >
              {def.placeholderName}
            </button>
            ).
          </p>

          <div>
            <label className="block text-xs font-medium mb-1">
              Control Name (Python identifier)
            </label>
            <div className="flex items-center rounded-md border focus-within:ring-2 focus-within:ring-blue-500 overflow-hidden"
              style={{
                backgroundColor: 'var(--ide-surface-alt)',
                borderColor: touched && !validation.valid ? '#ef4444' : 'var(--ide-border)',
              }}
            >
              <span
                className="px-2.5 py-1.5 text-xs font-mono border-r select-none"
                style={{
                  borderColor: 'var(--ide-border-subtle)',
                  color: 'var(--ide-text-muted)',
                }}
              >
                form.
              </span>
              <input
                ref={nameInputRef}
                type="text"
                value={name}
                onChange={(e) => {
                  setName(e.target.value);
                  setTouched(true);
                }}
                placeholder={def.placeholderName}
                className="flex-1 px-2.5 py-1.5 text-sm font-mono bg-transparent outline-none"
                style={{ color: 'var(--ide-text)' }}
                autoComplete="off"
                spellCheck={false}
              />
            </div>
            {touched && !validation.valid ? (
              <p className="text-[11px] text-red-500 mt-1">{validation.error}</p>
            ) : (
              <p className="text-[11px] mt-1" style={{ color: 'var(--ide-text-muted)' }}>
                You will access it in Python as <code className="font-mono">form.{name || def.placeholderName}</code>
              </p>
            )}
          </div>

          {def.captionProp && (
            <div>
              <label className="block text-xs font-medium mb-1">
                {def.captionLabel || 'Text'} <span className="font-normal opacity-60">(optional)</span>
              </label>
              <input
                type="text"
                value={caption}
                onChange={(e) => setCaption(e.target.value)}
                className="w-full px-2.5 py-1.5 text-sm rounded-md border outline-none focus:ring-2 focus:ring-blue-500"
                style={{
                  backgroundColor: 'var(--ide-surface-alt)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
            </div>
          )}

          <div className="flex items-center justify-end gap-2 pt-2 border-t" style={{ borderColor: 'var(--ide-border-subtle)' }}>
            <button
              type="button"
              onClick={() => setPendingPlacement(null)}
              className="px-3 py-1.5 rounded-md text-xs font-medium border hover:bg-black/5 dark:hover:bg-white/5"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={!validation.valid}
              className="px-4 py-1.5 rounded-md text-xs font-semibold bg-blue-600 text-white hover:bg-blue-700 disabled:opacity-45 disabled:cursor-not-allowed"
            >
              Add {def.label}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
};
