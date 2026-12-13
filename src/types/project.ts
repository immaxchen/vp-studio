export type ControlCategory = 'Common' | 'Input' | 'Visual' | 'Data' | 'System';

export type ControlType =
  | 'Button'
  | 'Label'
  | 'TextBox'
  | 'TextArea'
  | 'CheckBox'
  | 'RadioButton'
  | 'ComboBox'
  | 'ListBox'
  | 'NumberInput'
  | 'Slider'
  | 'ProgressBar'
  | 'DatePicker'
  | 'ColorPicker'
  | 'FilePicker'
  | 'Image'
  | 'Canvas'
  | 'GroupBox'
  | 'Panel'
  | 'TabControl'
  | 'Table'
  | 'Chart'
  | 'Timer'
  | 'Sound'
  | 'Music'
  | 'Storage';

export interface ControlDef {
  id: string;
  type: ControlType;
  name: string;
  parentId?: string | null;
  tabIndex?: number;
  x: number;
  y: number;
  width: number;
  height: number;
  zIndex: number;
  props: Record<string, any>;
}

export interface FormDef {
  id: string;
  name: string;
  title: string;
  width: number;
  height: number;
  bgColor: string;
  controls: ControlDef[];
  code: string;
}

export interface ModuleDef {
  id: string;
  name: string; // e.g. "helpers.py"
  code: string;
}

export interface ResourceDef {
  id: string;
  name: string; // e.g. "cat_happy.svg"
  mimeType: string; // e.g. "image/svg+xml", "audio/mpeg", "text/plain"
  size: number; // original byte size
  dataUrl: string; // data:<mime>;base64,...
}

export interface VPProject {
  schemaVersion: 1;
  id: string;
  name: string;
  startupFormId: string;
  forms: FormDef[];
  modules: ModuleDef[];
  packages?: string[];
  resources?: ResourceDef[];
  updatedAt: string;
}

export interface SavedProjectSlot {
  id: string;
  name: string;
  updatedAt: string;
  formCount: number;
  moduleCount: number;
  project: VPProject;
}

export type PropertyEditorKind =
  | 'string'
  | 'number'
  | 'boolean'
  | 'color'
  | 'select'
  | 'stringList'
  | 'image'
  | 'audio'
  | 'json';

export interface PropertySchema {
  key: string;
  label: string;
  category: 'Appearance' | 'Behavior' | 'Data' | 'Layout';
  kind: PropertyEditorKind;
  description: string;
  options?: string[];
  min?: number;
  max?: number;
  step?: number;
  pythonType: string;
}

export interface EventSchema {
  name: string; // e.g. "on_click"
  params: string[]; // e.g. [] or ["x", "y"]
  description: string;
}

export interface MethodSchema {
  name: string;
  signature: string;
  description: string;
}

export interface ControlTypeDef {
  type: ControlType;
  label: string;
  category: ControlCategory;
  prefix: string;
  placeholderName: string;
  captionProp?: string; // optional quick-caption property shown in New Control modal
  captionLabel?: string;
  isNonVisual?: boolean;
  isContainer?: boolean;
  defaultWidth: number;
  defaultHeight: number;
  defaultProps: Record<string, any>;
  defaultEvent?: string;
  description: string;
  properties: PropertySchema[];
  events: EventSchema[];
  methods: MethodSchema[];
}

export interface ConsoleEntry {
  id: string;
  level: 'stdout' | 'stderr' | 'info' | 'error';
  text: string;
  timestamp: string;
  fileName?: string;
  lineNumber?: number;
}

export interface DebugVariable {
  name: string;
  type: string;
  value: string;
}

export interface DebugFrame {
  fileName: string;
  funcName: string;
  lineNumber: number;
}

export interface DebugPauseState {
  fileName: string;
  lineNumber: number;
  variables: DebugVariable[];
  callStack: DebugFrame[];
}

export interface ExportHtmlOptions {
  title: string;
  windowStyle: 'desktop' | 'card';
  consoleMode: 'auto' | 'always' | 'hidden';
}
