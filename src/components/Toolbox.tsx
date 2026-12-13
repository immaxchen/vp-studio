import React, { useState } from 'react';
import {
  MousePointer2,
  Square,
  Type,
  TextCursorInput,
  AlignLeft,
  CheckSquare,
  CircleDot,
  ChevronDownSquare,
  List,
  Hash,
  SlidersHorizontal,
  Loader,
  Calendar,
  Palette,
  FileUp,
  Image as ImageIcon,
  Paintbrush,
  Box,
  LayoutPanelTop,
  PanelsTopLeft,
  Table2,
  BarChart3,
  Timer,
  Volume2,
  Music2,
  Database,
  ChevronRight,
  ChevronDown,
  Search,
} from 'lucide-react';
import { CONTROL_CATEGORIES, getControlsByCategory } from '../controls/registry';
import { useProjectStore } from '../store/useProjectStore';
import { ControlCategory, ControlType } from '../types/project';

const CONTROL_ICONS: Record<ControlType, React.ReactNode> = {
  Button: <Square className="w-3.5 h-3.5" />,
  Label: <Type className="w-3.5 h-3.5" />,
  TextBox: <TextCursorInput className="w-3.5 h-3.5" />,
  TextArea: <AlignLeft className="w-3.5 h-3.5" />,
  CheckBox: <CheckSquare className="w-3.5 h-3.5" />,
  RadioButton: <CircleDot className="w-3.5 h-3.5" />,
  ComboBox: <ChevronDownSquare className="w-3.5 h-3.5" />,
  ListBox: <List className="w-3.5 h-3.5" />,
  NumberInput: <Hash className="w-3.5 h-3.5" />,
  Slider: <SlidersHorizontal className="w-3.5 h-3.5" />,
  ProgressBar: <Loader className="w-3.5 h-3.5" />,
  DatePicker: <Calendar className="w-3.5 h-3.5" />,
  ColorPicker: <Palette className="w-3.5 h-3.5" />,
  FilePicker: <FileUp className="w-3.5 h-3.5" />,
  Image: <ImageIcon className="w-3.5 h-3.5" />,
  Canvas: <Paintbrush className="w-3.5 h-3.5" />,
  GroupBox: <Box className="w-3.5 h-3.5" />,
  Panel: <LayoutPanelTop className="w-3.5 h-3.5" />,
  TabControl: <PanelsTopLeft className="w-3.5 h-3.5" />,
  Table: <Table2 className="w-3.5 h-3.5" />,
  Chart: <BarChart3 className="w-3.5 h-3.5" />,
  Timer: <Timer className="w-3.5 h-3.5" />,
  Sound: <Volume2 className="w-3.5 h-3.5" />,
  Music: <Music2 className="w-3.5 h-3.5" />,
  Storage: <Database className="w-3.5 h-3.5" />,
};

export const Toolbox: React.FC = () => {
  const activeTool = useProjectStore((s) => s.activeTool);
  const setActiveTool = useProjectStore((s) => s.setActiveTool);
  const setPendingPlacement = useProjectStore((s) => s.setPendingPlacement);
  const activeDocument = useProjectStore((s) => s.activeDocument);

  const [query, setQuery] = useState('');
  const [collapsed, setCollapsed] = useState<Record<ControlCategory, boolean>>({
    Common: false,
    Input: false,
    Visual: false,
    Data: false,
    System: false,
  });

  const isFormActive = activeDocument.kind === 'form';

  const toggleCategory = (cat: ControlCategory) => {
    setCollapsed((prev) => ({ ...prev, [cat]: !prev[cat] }));
  };

  return (
    <aside
      className="w-[186px] flex-shrink-0 flex flex-col border-r h-full overflow-hidden"
      style={{
        backgroundColor: 'var(--ide-surface)',
        borderColor: 'var(--ide-border)',
      }}
    >
      <div
        className="px-2.5 py-1.5 text-[11px] font-semibold uppercase tracking-wide border-b flex items-center justify-between"
        style={{
          backgroundColor: 'var(--ide-surface-alt)',
          borderColor: 'var(--ide-border-subtle)',
          color: 'var(--ide-text-muted)',
        }}
      >
        <span>Toolbox</span>
      </div>

      {/* Filter input */}
      <div className="p-1.5 border-b" style={{ borderColor: 'var(--ide-border-subtle)' }}>
        <div
          className="flex items-center gap-1.5 px-2 py-1 rounded border text-xs"
          style={{
            backgroundColor: 'var(--ide-surface-alt)',
            borderColor: 'var(--ide-border)',
          }}
        >
          <Search className="w-3 h-3 opacity-60" />
          <input
            type="text"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            placeholder="Filter controls..."
            className="w-full bg-transparent outline-none text-xs"
            style={{ color: 'var(--ide-text)' }}
          />
        </div>
      </div>

      {/* Pointer + Categories */}
      <div className="flex-1 overflow-y-auto p-1">
        <button
          onClick={() => setActiveTool('Pointer')}
          className={`w-full flex items-center gap-2 px-2 py-1.5 rounded text-left text-xs mb-1 transition-colors ${
            activeTool === 'Pointer'
              ? 'bg-blue-600 text-white font-medium'
              : 'hover:bg-black/5 dark:hover:bg-white/10'
          }`}
        >
          <MousePointer2 className="w-3.5 h-3.5" />
          <span>Pointer</span>
        </button>

        {CONTROL_CATEGORIES.map((category) => {
          const controls = getControlsByCategory(category).filter(
            (c) =>
              !query.trim() ||
              c.label.toLowerCase().includes(query.trim().toLowerCase()) ||
              c.description.toLowerCase().includes(query.trim().toLowerCase())
          );
          if (controls.length === 0) return null;
          const isCollapsed = collapsed[category] && !query.trim();

          return (
            <div key={category} className="mb-1">
              <button
                onClick={() => toggleCategory(category)}
                className="w-full flex items-center gap-1 px-1.5 py-1 text-[11px] font-semibold rounded hover:bg-black/5 dark:hover:bg-white/5"
                style={{ color: 'var(--ide-text-muted)' }}
              >
                {isCollapsed ? (
                  <ChevronRight className="w-3 h-3" />
                ) : (
                  <ChevronDown className="w-3 h-3" />
                )}
                <span>{category}</span>
              </button>

              {!isCollapsed && (
                <div className="space-y-0.5 mt-0.5 pl-1">
                  {controls.map((def) => {
                    const isSelected = activeTool === def.type;
                    return (
                      <button
                        key={def.type}
                        draggable={isFormActive}
                        disabled={!isFormActive}
                        title={`${def.label}: ${def.description}\nDrag onto form or click to place`}
                        onDragStart={(e) => {
                          e.dataTransfer.setData('application/x-vp-control', def.type);
                          e.dataTransfer.effectAllowed = 'copy';
                        }}
                        onClick={() => {
                          if (!isFormActive) return;
                          if (def.isNonVisual) {
                            setPendingPlacement({ type: def.type, x: 0, y: 0 });
                          } else {
                            setActiveTool(isSelected ? 'Pointer' : def.type);
                          }
                        }}
                        onDoubleClick={() => {
                          if (!isFormActive) return;
                          setPendingPlacement({ type: def.type, x: 30, y: 30 });
                        }}
                        className={`w-full flex items-center gap-2 px-2 py-1 rounded text-left text-xs transition-colors ${
                          isSelected
                            ? 'bg-blue-600 text-white font-medium'
                            : 'hover:bg-blue-500/10 disabled:opacity-40'
                        }`}
                      >
                        <span className={isSelected ? 'text-white' : 'text-blue-600 dark:text-blue-400'}>
                          {CONTROL_ICONS[def.type]}
                        </span>
                        <span className="truncate">{def.label}</span>
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>

      <div
        className="px-2 py-1.5 border-t text-[10px] leading-snug"
        style={{
          borderColor: 'var(--ide-border-subtle)',
          color: 'var(--ide-text-muted)',
        }}
      >
        Drag onto the form, or click a control and click the form to place.
      </div>
    </aside>
  );
};
