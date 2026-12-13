import React, { useEffect, useState } from 'react';
import {
  Zap,
  Sliders,
  Trash2,
  ArrowUpToLine,
  ArrowDownToLine,
  Upload,
  CheckCircle2,
} from 'lucide-react';
import { CONTROL_REGISTRY, FORM_EVENTS } from '../controls/registry';
import { useProjectStore } from '../store/useProjectStore';
import { PropertySchema } from '../types/project';
import { validatePythonIdentifier } from '../utils/codeGen';

export const PropertyInspector: React.FC = () => {
  const activeForm = useProjectStore((s) => s.getActiveForm());
  const projectResources = useProjectStore((s) => s.project.resources ?? []);
  const selectedControlIds = useProjectStore((s) => s.selectedControlIds);
  const setSelectedControlIds = useProjectStore((s) => s.setSelectedControlIds);
  const updateFormProps = useProjectStore((s) => s.updateFormProps);
  const updateControl = useProjectStore((s) => s.updateControl);
  const updateControlProp = useProjectStore((s) => s.updateControlProp);
  const renameControl = useProjectStore((s) => s.renameControl);
  const deleteControls = useProjectStore((s) => s.deleteControls);
  const bringToFront = useProjectStore((s) => s.bringToFront);
  const sendToBack = useProjectStore((s) => s.sendToBack);
  const openOrCreateEventHandler = useProjectStore((s) => s.openOrCreateEventHandler);

  const [tab, setTab] = useState<'properties' | 'events'>('properties');
  const [sortMode, setSortMode] = useState<'categorized' | 'alphabetic'>('categorized');
  const [focusedDesc, setFocusedDesc] = useState<{ title: string; text: string; type?: string }>({
    title: 'Properties',
    text: 'Select a form or control to view and edit its Pythonic properties.',
  });

  // Controlled state for smart renaming
  const selectedCtrl =
    activeForm && selectedControlIds.length === 1
      ? activeForm.controls.find((c) => c.id === selectedControlIds[0]) ?? null
      : null;

  const [nameDraft, setNameDraft] = useState('');
  const [nameError, setNameError] = useState<string | null>(null);
  const [renameToast, setRenameToast] = useState<string | null>(null);

  useEffect(() => {
    if (selectedCtrl) {
      setNameDraft(selectedCtrl.name);
      setNameError(null);
    }
  }, [selectedCtrl?.id, selectedCtrl?.name]);

  if (!activeForm) {
    return (
      <div className="flex-1 p-3 text-xs" style={{ color: 'var(--ide-text-muted)' }}>
        Open a Form to inspect its properties and events.
      </div>
    );
  }

  const handleCommitRename = () => {
    if (!selectedCtrl) return;
    const trimmed = nameDraft.trim();
    if (trimmed === selectedCtrl.name) {
      setNameError(null);
      return;
    }
    const existing = activeForm.controls
      .filter((c) => c.id !== selectedCtrl.id)
      .map((c) => c.name);
    const res = validatePythonIdentifier(trimmed, existing);
    if (!res.valid) {
      setNameError(res.error || 'Invalid Python identifier');
      return;
    }
    const { renamedCount } = renameControl(selectedCtrl.id, trimmed);
    setNameError(null);
    setRenameToast(
      renamedCount > 0
        ? `Renamed & updated ${renamedCount} code reference${renamedCount > 1 ? 's' : ''}`
        : `Renamed to ${trimmed}`
    );
    setTimeout(() => setRenameToast(null), 3200);
  };

  const renderPropEditor = (schema: PropertySchema, value: any, onChange: (val: any) => void) => {
    switch (schema.kind) {
      case 'boolean':
        return (
          <label className="flex items-center gap-2 cursor-pointer">
            <input
              type="checkbox"
              checked={Boolean(value)}
              onChange={(e) => onChange(e.target.checked)}
            />
            <span className="font-mono text-[11px]">{value ? 'True' : 'False'}</span>
          </label>
        );

      case 'number':
        return (
          <input
            type="number"
            value={value ?? 0}
            min={schema.min}
            max={schema.max}
            step={schema.step ?? 1}
            onChange={(e) => onChange(e.target.value === '' ? 0 : Number(e.target.value))}
            className="w-full px-1.5 py-0.5 text-xs font-mono rounded border outline-none"
            style={{
              backgroundColor: 'var(--ide-surface)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          />
        );

      case 'color':
        return (
          <div className="flex items-center gap-1.5">
            <input
              type="color"
              value={value && value !== 'transparent' ? value : '#ffffff'}
              onChange={(e) => onChange(e.target.value)}
              className="w-6 h-5 p-0 border rounded cursor-pointer flex-shrink-0"
            />
            <input
              type="text"
              value={value ?? ''}
              onChange={(e) => onChange(e.target.value)}
              className="w-full px-1.5 py-0.5 text-xs font-mono rounded border outline-none"
              style={{
                backgroundColor: 'var(--ide-surface)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
          </div>
        );

      case 'select':
        return (
          <select
            value={value ?? schema.options?.[0] ?? ''}
            onChange={(e) => onChange(e.target.value)}
            className="w-full px-1.5 py-0.5 text-xs rounded border outline-none"
            style={{
              backgroundColor: 'var(--ide-surface)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          >
            {(schema.options ?? []).map((opt) => (
              <option key={opt} value={opt}>
                {opt}
              </option>
            ))}
          </select>
        );

      case 'stringList':
        return (
          <textarea
            rows={3}
            value={Array.isArray(value) ? value.join('\n') : ''}
            onChange={(e) =>
              onChange(
                e.target.value
                  .split('\n')
                  .map((line) => line.trim())
                  .filter((line, idx, arr) => line !== '' || idx < arr.length - 1)
              )
            }
            placeholder="One item per line..."
            className="w-full px-1.5 py-1 text-xs font-mono rounded border outline-none resize-y"
            style={{
              backgroundColor: 'var(--ide-surface)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          />
        );

      case 'image': {
        const imageResources = projectResources.filter(
          (r) => r.mimeType.startsWith('image/') || /\.(png|jpe?g|gif|svg|webp)$/i.test(r.name)
        );
        return (
          <div className="space-y-1.5">
            <input
              type="text"
              value={typeof value === 'string' && value.startsWith('data:') ? '[Embedded Image]' : value ?? ''}
              onChange={(e) => onChange(e.target.value)}
              placeholder="URL, /vp_resources/..., or upload"
              className="w-full px-1.5 py-0.5 text-xs font-mono rounded border outline-none"
              style={{
                backgroundColor: 'var(--ide-surface)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            {imageResources.length > 0 && (
              <select
                value={
                  typeof value === 'string' && value.startsWith('/vp_resources/')
                    ? value
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value) onChange(e.target.value);
                }}
                className="w-full px-1.5 py-0.5 text-[11px] font-mono rounded border outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              >
                <option value="">Pick from Resources...</option>
                {imageResources.map((r) => (
                  <option key={r.id} value={`/vp_resources/${r.name}`}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}
            <label className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border cursor-pointer hover:bg-blue-500/10"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              <Upload className="w-3 h-3" />
              <span>Upload from PC</span>
              <input
                type="file"
                accept="image/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') onChange(reader.result);
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
          </div>
        );
      }

      case 'audio': {
        const audioResources = projectResources.filter(
          (r) => r.mimeType.startsWith('audio/') || /\.(mp3|wav|ogg|m4a)$/i.test(r.name)
        );
        return (
          <div className="space-y-1.5">
            <input
              type="text"
              value={typeof value === 'string' && value.startsWith('data:') ? '[Embedded Audio]' : value ?? ''}
              onChange={(e) => onChange(e.target.value)}
              placeholder="URL, /vp_resources/..., or upload"
              className="w-full px-1.5 py-0.5 text-xs font-mono rounded border outline-none"
              style={{
                backgroundColor: 'var(--ide-surface)',
                borderColor: 'var(--ide-border)',
                color: 'var(--ide-text)',
              }}
            />
            {audioResources.length > 0 && (
              <select
                value={
                  typeof value === 'string' && value.startsWith('/vp_resources/')
                    ? value
                    : ''
                }
                onChange={(e) => {
                  if (e.target.value) onChange(e.target.value);
                }}
                className="w-full px-1.5 py-0.5 text-[11px] font-mono rounded border outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              >
                <option value="">Pick from Resources...</option>
                {audioResources.map((r) => (
                  <option key={r.id} value={`/vp_resources/${r.name}`}>
                    {r.name}
                  </option>
                ))}
              </select>
            )}
            <label className="inline-flex items-center gap-1 px-2 py-0.5 text-[11px] rounded border cursor-pointer hover:bg-blue-500/10"
              style={{ borderColor: 'var(--ide-border)' }}
            >
              <Upload className="w-3 h-3" />
              <span>Upload from PC</span>
              <input
                type="file"
                accept="audio/*"
                className="hidden"
                onChange={(e) => {
                  const file = e.target.files?.[0];
                  if (!file) return;
                  const reader = new FileReader();
                  reader.onload = () => {
                    if (typeof reader.result === 'string') onChange(reader.result);
                  };
                  reader.readAsDataURL(file);
                }}
              />
            </label>
          </div>
        );
      }

      case 'json':
        return (
          <JsonPropEditor value={value} onChange={onChange} />
        );

      default:
        return (
          <input
            type="text"
            value={value ?? ''}
            onChange={(e) => onChange(e.target.value)}
            className="w-full px-1.5 py-0.5 text-xs rounded border outline-none"
            style={{
              backgroundColor: 'var(--ide-surface)',
              borderColor: 'var(--ide-border)',
              color: 'var(--ide-text)',
            }}
          />
        );
    }
  };

  const ctrlDef = selectedCtrl ? CONTROL_REGISTRY[selectedCtrl.type] : null;
  const eventList = selectedCtrl && ctrlDef ? ctrlDef.events : FORM_EVENTS;

  return (
    <div className="flex-1 flex flex-col overflow-hidden">
      {/* Header */}
      <div
        className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide border-b flex items-center justify-between flex-shrink-0"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border-subtle)',
          color: 'var(--ide-text-muted)',
        }}
      >
        <span>Properties — {selectedCtrl ? selectedCtrl.name : activeForm.name}</span>
        {selectedCtrl && (
          <div className="flex items-center gap-0.5">
            {!ctrlDef?.isNonVisual && (
              <>
                <button
                  title="Bring to Front"
                  onClick={() => bringToFront(selectedCtrl.id)}
                  className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10"
                >
                  <ArrowUpToLine className="w-3.5 h-3.5" />
                </button>
                <button
                  title="Send to Back"
                  onClick={() => sendToBack(selectedCtrl.id)}
                  className="p-0.5 rounded hover:bg-black/10 dark:hover:bg-white/10"
                >
                  <ArrowDownToLine className="w-3.5 h-3.5" />
                </button>
              </>
            )}
            <button
              title="Delete Control"
              onClick={() => deleteControls([selectedCtrl.id])}
              className="p-0.5 rounded hover:bg-red-500 hover:text-white"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>
        )}
      </div>

      {/* Control Picker Dropdown */}
      <div className="p-1.5 border-b flex items-center gap-1.5 flex-shrink-0" style={{ borderColor: 'var(--ide-border-subtle)' }}>
        <select
          value={selectedCtrl ? selectedCtrl.id : '__form__'}
          onChange={(e) => {
            if (e.target.value === '__form__') setSelectedControlIds([]);
            else setSelectedControlIds([e.target.value]);
          }}
          className="flex-1 px-2 py-1 text-xs font-mono rounded border outline-none"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border)',
            color: 'var(--ide-text)',
          }}
        >
          <option value="__form__">{activeForm.name} (Form)</option>
          {activeForm.controls.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} ({c.type})
            </option>
          ))}
        </select>
      </div>

      {/* Properties / Events Tabs */}
      <div
        className="flex items-center justify-between px-1.5 py-1 border-b text-xs flex-shrink-0"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border-subtle)',
        }}
      >
        <div className="flex items-center gap-1">
          <button
            onClick={() => setTab('properties')}
            className={`px-2 py-0.5 rounded flex items-center gap-1 text-[11px] font-medium ${
              tab === 'properties'
                ? 'bg-blue-600 text-white'
                : 'hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <Sliders className="w-3 h-3" />
            <span>Properties</span>
          </button>
          <button
            onClick={() => setTab('events')}
            className={`px-2 py-0.5 rounded flex items-center gap-1 text-[11px] font-medium ${
              tab === 'events'
                ? 'bg-amber-500 text-white'
                : 'hover:bg-black/5 dark:hover:bg-white/10'
            }`}
          >
            <Zap className="w-3 h-3" />
            <span>Events ({eventList.length})</span>
          </button>
        </div>

        {tab === 'properties' && (
          <button
            onClick={() => setSortMode(sortMode === 'categorized' ? 'alphabetic' : 'categorized')}
            className="text-[10px] px-1.5 py-0.5 rounded border hover:bg-black/5 dark:hover:bg-white/10"
            style={{ borderColor: 'var(--ide-border)', color: 'var(--ide-text-muted)' }}
          >
            {sortMode === 'categorized' ? 'A-Z' : 'Grouped'}
          </button>
        )}
      </div>

      {/* Rename Refactor Toast */}
      {renameToast && (
        <div className="px-2.5 py-1.5 bg-emerald-500/15 border-b border-emerald-500/30 text-emerald-700 dark:text-emerald-300 text-[11px] flex items-center gap-1.5">
          <CheckCircle2 className="w-3.5 h-3.5 flex-shrink-0" />
          <span>{renameToast}</span>
        </div>
      )}

      {/* Body */}
      <div className="flex-1 overflow-y-auto p-2 space-y-2 text-xs">
        {tab === 'events' ? (
          <div className="space-y-1.5">
            {eventList.length === 0 ? (
              <div className="text-xs italic p-2" style={{ color: 'var(--ide-text-muted)' }}>
                This control has no events.
              </div>
            ) : (
              eventList.map((ev) => {
                const decorator = selectedCtrl
                  ? `@form.${selectedCtrl.name}.${ev.name}`
                  : `@form.${ev.name}`;
                const isBound = activeForm.code.includes(decorator);
                return (
                  <div
                    key={ev.name}
                    onMouseEnter={() =>
                      setFocusedDesc({ title: decorator, text: ev.description, type: 'event' })
                    }
                    className="p-2 rounded border flex items-center justify-between gap-2"
                    style={{
                      backgroundColor: 'var(--ide-surface-alt)',
                      borderColor: isBound ? '#f59e0b' : 'var(--ide-border-subtle)',
                    }}
                  >
                    <div className="min-w-0">
                      <div className="font-mono text-[11px] font-semibold truncate">{ev.name}</div>
                      <div className="text-[10px] truncate" style={{ color: 'var(--ide-text-muted)' }}>
                        {ev.description}
                      </div>
                    </div>
                    <button
                      onClick={() =>
                        openOrCreateEventHandler(
                          selectedCtrl
                            ? { kind: 'control', controlId: selectedCtrl.id }
                            : { kind: 'form' },
                          ev.name
                        )
                      }
                      className={`px-2 py-1 rounded text-[11px] font-semibold flex-shrink-0 border transition-colors ${
                        isBound
                          ? 'bg-amber-100 text-amber-900 border-amber-300 hover:bg-amber-200 dark:bg-amber-500/20 dark:text-amber-300 dark:border-amber-500/40 dark:hover:bg-amber-500/30'
                          : 'bg-blue-600 text-white border-blue-600 hover:bg-blue-700'
                      }`}
                    >
                      {isBound ? 'Go to Code' : '+ Add'}
                    </button>
                  </div>
                );
              })
            )}
          </div>
        ) : !selectedCtrl ? (
          /* Form Properties */
          <div className="space-y-2">
            <PropRow
              label="title"
              onFocus={() =>
                setFocusedDesc({
                  title: 'form.title',
                  text: 'Window title bar caption.',
                  type: 'str',
                })
              }
            >
              <input
                type="text"
                value={activeForm.title}
                onChange={(e) => updateFormProps(activeForm.id, { title: e.target.value })}
                className="w-full px-1.5 py-0.5 text-xs rounded border outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
            </PropRow>
            <PropRow
              label="width"
              onFocus={() =>
                setFocusedDesc({ title: 'form.width', text: 'Form width in pixels.', type: 'int' })
              }
            >
              <input
                type="number"
                min={260}
                max={1200}
                value={activeForm.width}
                onChange={(e) =>
                  updateFormProps(activeForm.id, { width: Math.max(260, Number(e.target.value) || 560) })
                }
                className="w-full px-1.5 py-0.5 text-xs font-mono rounded border outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
            </PropRow>
            <PropRow
              label="height"
              onFocus={() =>
                setFocusedDesc({ title: 'form.height', text: 'Form height in pixels.', type: 'int' })
              }
            >
              <input
                type="number"
                min={200}
                max={900}
                value={activeForm.height}
                onChange={(e) =>
                  updateFormProps(activeForm.id, { height: Math.max(200, Number(e.target.value) || 400) })
                }
                className="w-full px-1.5 py-0.5 text-xs font-mono rounded border outline-none"
                style={{
                  backgroundColor: 'var(--ide-surface)',
                  borderColor: 'var(--ide-border)',
                  color: 'var(--ide-text)',
                }}
              />
            </PropRow>
            <PropRow
              label="bg_color"
              onFocus={() =>
                setFocusedDesc({
                  title: 'form.bg_color',
                  text: 'Form canvas background color.',
                  type: 'str',
                })
              }
            >
              <div className="flex items-center gap-1.5">
                <input
                  type="color"
                  value={activeForm.bgColor || '#f8fafc'}
                  onChange={(e) => updateFormProps(activeForm.id, { bgColor: e.target.value })}
                  className="w-6 h-5 p-0 border rounded cursor-pointer"
                />
                <input
                  type="text"
                  value={activeForm.bgColor}
                  onChange={(e) => updateFormProps(activeForm.id, { bgColor: e.target.value })}
                  className="w-full px-1.5 py-0.5 text-xs font-mono rounded border outline-none"
                  style={{
                    backgroundColor: 'var(--ide-surface)',
                    borderColor: 'var(--ide-border)',
                    color: 'var(--ide-text)',
                  }}
                />
              </div>
            </PropRow>
          </div>
        ) : (
          /* Control Properties */
          <div className="space-y-2.5">
            {/* Smart Rename (Name) field */}
            <div
              className="p-2 rounded border space-y-1"
              style={{
                backgroundColor: 'var(--ide-surface-alt)',
                borderColor: nameError ? '#ef4444' : 'var(--ide-border-subtle)',
              }}
              onMouseEnter={() =>
                setFocusedDesc({
                  title: '(Name) — Smart Rename',
                  text: 'Renaming this control automatically updates all form.<name> references in your Python code!',
                  type: 'identifier',
                })
              }
            >
              <div className="flex items-center justify-between text-[11px] font-semibold">
                <span>(Name)</span>
                <span className="text-[10px] font-normal text-blue-600 dark:text-blue-400">
                  Auto-updates code
                </span>
              </div>
              <div className="flex gap-1">
                <input
                  type="text"
                  value={nameDraft}
                  onChange={(e) => {
                    setNameDraft(e.target.value);
                    setNameError(null);
                  }}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter') handleCommitRename();
                  }}
                  onBlur={handleCommitRename}
                  className="flex-1 px-1.5 py-1 text-xs font-mono rounded border outline-none"
                  style={{
                    backgroundColor: 'var(--ide-surface)',
                    borderColor: nameError ? '#ef4444' : 'var(--ide-border)',
                    color: 'var(--ide-text)',
                  }}
                />
                {nameDraft.trim() !== selectedCtrl.name && (
                  <button
                    onClick={handleCommitRename}
                    className="px-2 py-0.5 text-[11px] rounded bg-blue-600 text-white font-medium hover:bg-blue-700"
                  >
                    Rename
                  </button>
                )}
              </div>
              {nameError && <div className="text-[10px] text-red-500">{nameError}</div>}
            </div>

            {/* Dynamic Control Properties */}
            {ctrlDef &&
              (() => {
                const propsList =
                  sortMode === 'alphabetic'
                    ? [...ctrlDef.properties].sort((a, b) => a.label.localeCompare(b.label))
                    : ctrlDef.properties;

                return propsList.map((schema) => (
                  <PropRow
                    key={schema.key}
                    label={schema.label}
                    onFocus={() =>
                      setFocusedDesc({
                        title: `form.${selectedCtrl.name}.${schema.key}`,
                        text: schema.description,
                        type: schema.pythonType,
                      })
                    }
                  >
                    {renderPropEditor(schema, selectedCtrl.props[schema.key], (val) =>
                      updateControlProp(selectedCtrl.id, schema.key, val)
                    )}
                  </PropRow>
                ));
              })()}

            {/* Layout Geometry for visual controls */}
            {ctrlDef && !ctrlDef.isNonVisual && (
              <div className="pt-2 border-t space-y-1.5" style={{ borderColor: 'var(--ide-border-subtle)' }}>
                <div className="text-[10px] font-semibold uppercase" style={{ color: 'var(--ide-text-muted)' }}>
                  Layout
                </div>
                <div className="grid grid-cols-2 gap-1.5">
                  {(['x', 'y', 'width', 'height'] as const).map((dim) => (
                    <div key={dim} className="flex items-center gap-1">
                      <span className="w-10 text-[11px] font-mono opacity-70">{dim}</span>
                      <input
                        type="number"
                        value={selectedCtrl[dim]}
                        onChange={(e) =>
                          updateControl(selectedCtrl.id, {
                            [dim]: Math.max(dim === 'width' || dim === 'height' ? 18 : 0, Number(e.target.value) || 0),
                          })
                        }
                        className="w-full px-1.5 py-0.5 text-xs font-mono rounded border outline-none"
                        style={{
                          backgroundColor: 'var(--ide-surface)',
                          borderColor: 'var(--ide-border)',
                          color: 'var(--ide-text)',
                        }}
                      />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      {/* Bottom Property Description Pane */}
      <div
        className="px-2.5 py-2 border-t text-[11px] flex-shrink-0"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border)',
        }}
      >
        <div className="flex items-center justify-between gap-2">
          <span className="font-mono font-semibold truncate">{focusedDesc.title}</span>
          {focusedDesc.type && (
            <span className="text-[10px] px-1.5 py-0.5 rounded bg-blue-500/10 text-blue-600 dark:text-blue-400 font-mono">
              {focusedDesc.type}
            </span>
          )}
        </div>
        <p className="mt-0.5 leading-snug" style={{ color: 'var(--ide-text-muted)' }}>
          {focusedDesc.text}
        </p>
      </div>
    </div>
  );
};

const PropRow: React.FC<{
  label: string;
  onFocus: () => void;
  children: React.ReactNode;
}> = ({ label, onFocus, children }) => (
  <div
    className="grid grid-cols-[92px_1fr] items-start gap-2"
    onMouseEnter={onFocus}
    onFocus={onFocus}
  >
    <span className="font-mono text-[11px] pt-1 truncate" style={{ color: 'var(--ide-text-muted)' }}>
      {label}
    </span>
    <div className="min-w-0">{children}</div>
  </div>
);

const JsonPropEditor: React.FC<{ value: any; onChange: (v: any) => void }> = ({ value, onChange }) => {
  const [text, setText] = useState(() => JSON.stringify(value ?? {}, null, 2));
  const [err, setErr] = useState(false);

  useEffect(() => {
    setText(JSON.stringify(value ?? {}, null, 2));
    setErr(false);
  }, [value]);

  return (
    <div>
      <textarea
        rows={4}
        value={text}
        onChange={(e) => {
          setText(e.target.value);
          try {
            const parsed = JSON.parse(e.target.value);
            setErr(false);
            onChange(parsed);
          } catch {
            setErr(true);
          }
        }}
        className="w-full px-1.5 py-1 text-[11px] font-mono rounded border outline-none resize-y"
        style={{
          backgroundColor: 'var(--ide-surface)',
          borderColor: err ? '#ef4444' : 'var(--ide-border)',
          color: 'var(--ide-text)',
        }}
      />
      {err && <div className="text-[10px] text-red-500">Invalid JSON</div>}
    </div>
  );
};
