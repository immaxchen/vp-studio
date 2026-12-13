import { parseProjectFile } from '../store/storageService';
import { createBlankProject } from '../store/useProjectStore';
import { VPProject } from '../types/project';

import calculatorRaw from './projects/calculator.vpproj?raw';
import catchTheStarRaw from './projects/catch_the_star.vpproj?raw';
import csvExplorerRaw from './projects/csv_data_explorer.vpproj?raw';
import habitJournalRaw from './projects/daily_habit_journal.vpproj?raw';
import miniPaintRaw from './projects/mini_paint.vpproj?raw';
import mochiPetRaw from './projects/mochi_pet_care.vpproj?raw';
import multiFormQuizRaw from './projects/multi_form_quiz.vpproj?raw';
import todoListRaw from './projects/todo_list.vpproj?raw';

export interface TemplateEntry {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
  build: () => VPProject;
}

export const STARTER_TEMPLATES: TemplateEntry[] = [
  {
    id: 'blank',
    title: 'Blank Project',
    subtitle: 'Start fresh with an empty main_form and build from scratch.',
    badge: 'Empty',
    accent: '#64748b',
    build: () => createBlankProject('Untitled Project'),
  },
  {
    id: 'todo',
    title: 'Simple To-Do List',
    subtitle: 'Classic form app with TextBox, Button, ListBox & Pythonic lists.',
    badge: 'Beginner',
    accent: '#2563eb',
    build: () => parseProjectFile(todoListRaw),
  },
  {
    id: 'calculator',
    title: 'Python Calculator',
    subtitle: 'Visual keypad grid with dynamic Python button event binding.',
    badge: 'Beginner',
    accent: '#0891b2',
    build: () => parseProjectFile(calculatorRaw),
  },
  {
    id: 'quiz',
    title: 'Multi-Form Python Quiz',
    subtitle: '3 Forms, shared quiz_data.py, GroupBox auto-grouped Radios & Music.',
    badge: 'Multi-Form',
    accent: '#7c3aed',
    build: () => parseProjectFile(multiFormQuizRaw),
  },
  {
    id: 'canvas_game',
    title: 'Catch the Star (Game)',
    subtitle: '2D Canvas graphics, Timer loop, keyboard/mouse & retro 8-bit Music.',
    badge: 'Canvas Game',
    accent: '#d97706',
    build: () => parseProjectFile(catchTheStarRaw),
  },
  {
    id: 'mini_paint',
    title: 'Mini Paint Studio',
    subtitle: 'Freehand drawing with Canvas, ColorPicker, Slider & Save PNG.',
    badge: 'Paint + PNG',
    accent: '#ec4899',
    build: () => parseProjectFile(miniPaintRaw),
  },
  {
    id: 'habit_journal',
    title: 'Daily Habit Journal',
    subtitle: 'TabControl pages, scrollable Panel, DatePicker, TextArea & Storage.',
    badge: 'Tabs + Storage',
    accent: '#059669',
    build: () => parseProjectFile(habitJournalRaw),
  },
  {
    id: 'mochi_pet',
    title: 'Mochi Pet Care',
    subtitle: 'Embedded Resources (SVG + WAV + TXT), Image, GroupBox, Sound & Music.',
    badge: 'Resources',
    accent: '#e11d48',
    build: () => parseProjectFile(mochiPetRaw),
  },
  {
    id: 'csv_pandas',
    title: 'CSV Data Studio (Pandas)',
    subtitle: 'Upload CSV with FilePicker, analyze with pandas, Chart & Export.',
    badge: 'Pandas + I/O',
    accent: '#9333ea',
    build: () => parseProjectFile(csvExplorerRaw),
  },
];
