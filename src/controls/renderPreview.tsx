import React from 'react';
import { useProjectStore } from '../store/useProjectStore';
import { ControlDef } from '../types/project';

const PREVIEW_PALETTE = ['#2563eb', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4'];

export const ControlDesignPreview: React.FC<{ control: ControlDef }> = ({ control }) => {
  const { type, props, width, height } = control;
  const projectResources = useProjectStore((s) => s.project.resources ?? []);

  const resolvePreviewImageSrc = (raw: string): string => {
    if (!raw) return '';
    const s = String(raw).trim();
    if (s.startsWith('http://') || s.startsWith('https://') || s.startsWith('data:')) return s;
    const stripped = s.replace(/^\/vp_resources\//, '');
    const match = projectResources.find((r) => r.name === stripped || r.name === s);
    return match ? match.dataUrl : '';
  };

  switch (type) {
    case 'Button':
      return (
        <div
          className="w-full h-full rounded-[5px] flex items-center justify-center font-medium shadow-xs pointer-events-none select-none overflow-hidden px-2"
          style={{
            backgroundColor: props.bg_color ?? '#2563eb',
            color: props.text_color ?? '#ffffff',
            fontSize: `${props.font_size ?? 13}px`,
            opacity: props.enabled === false ? 0.5 : 1,
          }}
        >
          {props.text ?? 'Button'}
        </div>
      );

    case 'Label':
      return (
        <div
          className="w-full h-full flex items-center px-1 pointer-events-none select-none overflow-hidden whitespace-pre-wrap"
          style={{
            fontSize: `${props.font_size ?? 14}px`,
            color: props.text_color ?? '#111827',
            backgroundColor: props.bg_color ?? 'transparent',
            fontWeight: props.bold ? 700 : 400,
            fontStyle: props.italic ? 'italic' : 'normal',
            justifyContent:
              props.align === 'center' ? 'center' : props.align === 'right' ? 'flex-end' : 'flex-start',
            textAlign: props.align ?? 'left',
          }}
        >
          {props.text ?? 'Label'}
        </div>
      );

    case 'TextBox':
      return (
        <div
          className="w-full h-full bg-white border border-slate-300 rounded-[5px] px-2 flex items-center pointer-events-none select-none overflow-hidden"
          style={{ fontSize: `${props.font_size ?? 13}px` }}
        >
          <span className={props.value ? 'text-slate-900' : 'text-slate-400'}>
            {props.value
              ? props.password
                ? '•'.repeat(String(props.value).length)
                : String(props.value)
              : props.placeholder || 'TextBox'}
          </span>
        </div>
      );

    case 'TextArea':
      return (
        <div
          className="w-full h-full bg-white border border-slate-300 rounded-[5px] p-2 pointer-events-none select-none overflow-hidden whitespace-pre-wrap"
          style={{ fontSize: `${props.font_size ?? 13}px` }}
        >
          <span className={props.value ? 'text-slate-900' : 'text-slate-400'}>
            {props.value || props.placeholder || 'TextArea'}
          </span>
        </div>
      );

    case 'CheckBox':
      return (
        <div
          className="w-full h-full flex items-center gap-1.5 px-1 pointer-events-none select-none"
          style={{ fontSize: `${props.font_size ?? 13}px`, color: props.text_color ?? '#111827' }}
        >
          <input type="checkbox" checked={Boolean(props.checked)} readOnly className="pointer-events-none" />
          <span className="truncate">{props.text ?? 'CheckBox'}</span>
        </div>
      );

    case 'RadioButton':
      return (
        <div
          className="w-full h-full flex items-center gap-1.5 px-1 pointer-events-none select-none"
          style={{ fontSize: `${props.font_size ?? 13}px`, color: props.text_color ?? '#111827' }}
        >
          <input type="radio" checked={Boolean(props.checked)} readOnly className="pointer-events-none" />
          <span className="truncate">{props.text ?? 'Option'}</span>
        </div>
      );

    case 'ComboBox': {
      const items: string[] = Array.isArray(props.items) ? props.items : [];
      const selIdx = Number(props.selected_index ?? 0);
      const label = items[selIdx] ?? items[0] ?? 'Select...';
      return (
        <div className="w-full h-full bg-white border border-slate-300 rounded-[5px] px-2 flex items-center justify-between text-slate-800 text-[13px] pointer-events-none select-none">
          <span className="truncate">{label}</span>
          <span className="text-slate-400 text-[10px]">▼</span>
        </div>
      );
    }

    case 'ListBox': {
      const items: string[] = Array.isArray(props.items) ? props.items : [];
      return (
        <div
          className="w-full h-full bg-white border border-slate-300 rounded-[5px] overflow-hidden py-0.5 pointer-events-none select-none"
          style={{ fontSize: `${props.font_size ?? 13}px` }}
        >
          {items.length === 0 ? (
            <div className="px-2 py-1 text-slate-400 italic">ListBox (empty)</div>
          ) : (
            items.slice(0, 8).map((item, idx) => (
              <div
                key={idx}
                className={`px-2 py-0.5 truncate ${
                  idx === props.selected_index ? 'bg-blue-600 text-white' : 'text-slate-800'
                }`}
              >
                {String(item)}
              </div>
            ))
          )}
        </div>
      );
    }

    case 'NumberInput':
      return (
        <div className="w-full h-full bg-white border border-slate-300 rounded-[5px] px-2 flex items-center justify-between text-slate-800 text-[13px] pointer-events-none select-none">
          <span>{props.value ?? 0}</span>
          <span className="text-[9px] text-slate-400 leading-tight flex flex-col">
            <span>▲</span>
            <span>▼</span>
          </span>
        </div>
      );

    case 'Slider': {
      const min = Number(props.min ?? 0);
      const max = Number(props.max ?? 100);
      const val = Number(props.value ?? 50);
      const pct = Math.max(0, Math.min(100, ((val - min) / Math.max(1, max - min)) * 100));
      return (
        <div className="w-full h-full flex items-center px-1 pointer-events-none select-none">
          <div className="relative w-full h-1.5 bg-slate-300 rounded-full">
            <div className="h-full bg-blue-600 rounded-full" style={{ width: `${pct}%` }} />
            <div
              className="w-3.5 h-3.5 rounded-full bg-blue-600 border-2 border-white shadow absolute top-1/2 -translate-y-1/2 -translate-x-1/2"
              style={{ left: `${pct}%` }}
            />
          </div>
        </div>
      );
    }

    case 'ProgressBar': {
      const max = Math.max(1, Number(props.max ?? 100));
      const val = Math.max(0, Math.min(max, Number(props.value ?? 40)));
      const pct = Math.round((val / max) * 100);
      return (
        <div className="w-full h-full bg-slate-200 rounded-full overflow-hidden relative pointer-events-none select-none">
          <div
            className="h-full"
            style={{ width: `${pct}%`, backgroundColor: props.color ?? '#2563eb' }}
          />
          {props.show_text !== false && (
            <div className="absolute inset-0 flex items-center justify-center text-[11px] font-semibold text-slate-900">
              {pct}%
            </div>
          )}
        </div>
      );
    }

    case 'DatePicker':
      return (
        <div className="w-full h-full bg-white border border-slate-300 rounded-[5px] px-2 flex items-center justify-between text-slate-800 text-[12px] pointer-events-none select-none">
          <span>{props.value || 'YYYY-MM-DD'}</span>
          <span className="text-slate-400">📅</span>
        </div>
      );

    case 'ColorPicker':
      return (
        <div className="w-full h-full bg-white border border-slate-300 rounded-[5px] p-1 flex items-center gap-1.5 pointer-events-none select-none">
          <div
            className="w-full h-full rounded-[3px] border border-black/15"
            style={{ backgroundColor: props.value ?? '#2563eb' }}
          />
        </div>
      );

    case 'FilePicker':
      return (
        <div className="w-full h-full bg-white border border-slate-300 rounded-[5px] px-1.5 flex items-center gap-2 text-[12px] pointer-events-none select-none overflow-hidden">
          <span className="px-2 py-0.5 rounded bg-slate-100 border border-slate-300 text-slate-700 font-medium flex-shrink-0">
            {props.text || 'Choose File...'}
          </span>
          <span className="text-slate-400 truncate text-[11px]">No file chosen</span>
        </div>
      );

    case 'Image': {
      const resolvedSrc = resolvePreviewImageSrc(props.src);
      return resolvedSrc ? (
        <img
          src={resolvedSrc}
          alt={control.name}
          className="w-full h-full pointer-events-none select-none"
          style={{ objectFit: props.fit || 'contain' }}
        />
      ) : (
        <div className="w-full h-full border border-dashed border-slate-400 bg-slate-100/80 rounded flex flex-col items-center justify-center text-slate-500 text-[11px] pointer-events-none select-none">
          <span>🖼 Image</span>
          <span className="text-[10px] opacity-75">{control.name}</span>
        </div>
      );
    }

    case 'Canvas':
      return (
        <div
          className="w-full h-full rounded flex flex-col items-center justify-center pointer-events-none select-none border border-slate-600/40"
          style={{ backgroundColor: props.bg_color ?? '#0f172a' }}
        >
          <span className="text-xs font-mono text-slate-300/80">
            Canvas ({width}×{height})
          </span>
          <span className="text-[10px] text-slate-400/80 mt-0.5">{control.name}</span>
        </div>
      );

    case 'GroupBox':
      return (
        <div
          className="w-full h-full rounded-[6px] border relative pointer-events-none select-none"
          style={{
            backgroundColor: props.bg_color ?? 'transparent',
            borderColor: props.border_color ?? '#9ca3af',
            opacity: props.enabled === false ? 0.55 : 1,
          }}
        >
          <span className="absolute -top-2.5 left-2.5 px-1 text-[11px] font-semibold text-slate-700 bg-slate-50">
            {props.title ?? 'Group'}
          </span>
        </div>
      );

    case 'Panel':
      return (
        <div
          className="w-full h-full pointer-events-none select-none"
          style={{
            backgroundColor: props.bg_color ?? '#f1f5f9',
            border: `1px solid ${props.border_color ?? '#cbd5e1'}`,
            opacity: props.enabled === false ? 0.55 : 1,
          }}
        />
      );

    case 'TabControl': {
      const tabs: string[] = Array.isArray(props.tabs) && props.tabs.length > 0 ? props.tabs : ['Tab 1', 'Tab 2'];
      const selIdx = Math.max(0, Math.min(tabs.length - 1, Number(props.selected_index ?? 0)));
      return (
        <div
          className="w-full h-full rounded-[6px] border border-slate-300 flex flex-col overflow-hidden pointer-events-none select-none"
          style={{
            backgroundColor: props.bg_color ?? '#ffffff',
            opacity: props.enabled === false ? 0.55 : 1,
          }}
        >
          <div className="h-8 bg-slate-100 border-b border-slate-300 flex items-end gap-0.5 px-1.5 pt-1 flex-shrink-0">
            {tabs.map((t, i) => (
              <span
                key={i}
                className={`px-2.5 py-1 text-[11px] rounded-t border border-b-0 ${
                  i === selIdx
                    ? 'bg-white text-blue-700 font-semibold border-slate-300 -mb-px'
                    : 'text-slate-600 border-transparent'
                }`}
              >
                {t}
              </span>
            ))}
          </div>
          <div className="flex-1" />
        </div>
      );
    }

    case 'Table': {
      const cols: string[] = Array.isArray(props.columns) ? props.columns : ['Col 1', 'Col 2'];
      const rows: any[][] = Array.isArray(props.rows) ? props.rows : [];
      return (
        <div className="w-full h-full bg-white border border-slate-300 rounded-[5px] overflow-hidden pointer-events-none select-none">
          <table className="w-full border-collapse text-[11px] text-slate-800">
            <thead>
              <tr className="bg-slate-100 border-b border-slate-300">
                {cols.map((c, idx) => (
                  <th key={idx} className="text-left px-2 py-1 font-semibold truncate">
                    {c}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.slice(0, 5).map((r, rIdx) => (
                <tr key={rIdx} className="border-b border-slate-100">
                  {cols.map((_, cIdx) => (
                    <td key={cIdx} className="px-2 py-1 truncate">
                      {Array.isArray(r) && r[cIdx] !== undefined ? String(r[cIdx]) : ''}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      );
    }

    case 'Chart': {
      const raw = props.data;
      const entries: [string, number][] =
        raw && typeof raw === 'object' && !Array.isArray(raw)
          ? Object.entries(raw).map(([k, v]) => [k, Number(v) || 0])
          : [
              ['A', 30],
              ['B', 55],
              ['C', 25],
            ];
      const maxVal = Math.max(...entries.map(([, v]) => v), 1);
      return (
        <div className="w-full h-full bg-white border border-slate-300 rounded-[6px] p-2 flex flex-col pointer-events-none select-none overflow-hidden">
          <div className="text-[11px] font-semibold text-slate-700 text-center truncate mb-1">
            {props.title || 'Chart'} ({props.chart_type || 'bar'})
          </div>
          {props.chart_type === 'pie' ? (
            <div className="flex-1 flex items-center justify-center">
              <div
                className="w-16 h-16 rounded-full border-2 border-white shadow-xs"
                style={{
                  background: `conic-gradient(${PREVIEW_PALETTE[0]} 0% 35%, ${PREVIEW_PALETTE[1]} 35% 75%, ${PREVIEW_PALETTE[2]} 75% 100%)`,
                }}
              />
            </div>
          ) : (
            <div className="flex-1 flex items-end justify-around gap-1.5 px-2 pb-1 border-l border-b border-slate-300">
              {entries.slice(0, 6).map(([k, v], i) => (
                <div key={i} className="flex flex-col items-center flex-1 h-full justify-end">
                  <div
                    className="w-full max-w-[26px] rounded-t"
                    style={{
                      height: `${Math.max(10, (v / maxVal) * 100)}%`,
                      backgroundColor: PREVIEW_PALETTE[i % PREVIEW_PALETTE.length],
                    }}
                  />
                  <span className="text-[9px] text-slate-500 truncate max-w-full mt-0.5">{k}</span>
                </div>
              ))}
            </div>
          )}
        </div>
      );
    }

    default:
      return (
        <div className="w-full h-full border border-slate-300 bg-white flex items-center justify-center text-xs text-slate-600 pointer-events-none">
          {type}
        </div>
      );
  }
};
