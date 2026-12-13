import { DebugPauseState, VPProject } from '../types/project';

export interface MountVpAppOptions {
  mountEl: HTMLElement;
  project: VPProject;
  pyodide: any;
  vpSdkSource: string;
  vpDebuggerSource?: string | null;
  windowStyle?: 'desktop' | 'card';
  debugMode?: boolean;
  breakpoints?: Record<string, number[]>;
  onStdout?: (text: string) => void;
  onError?: (text: string, fileName: string, lineNumber: number) => void;
  onClose?: () => void;
  onDebugPause?: (pause: DebugPauseState) => void;
  onDebugResume?: () => void;
}

export interface VpAppInstance {
  destroy: () => void;
  debugResume: (action: 'continue' | 'step_over' | 'step_into' | 'step_out' | 'stop') => void;
  updateBreakpoints: (bpMap: Record<string, number[]>) => void;
}

export declare function mountVpApp(options: MountVpAppOptions): Promise<VpAppInstance>;
