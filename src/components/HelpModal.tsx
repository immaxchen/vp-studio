import React from 'react';
import { BookOpen, X } from 'lucide-react';
import { useProjectStore } from '../store/useProjectStore';

export const HelpModal: React.FC = () => {
  const showHelpModal = useProjectStore((s) => s.showHelpModal);
  const setShowHelpModal = useProjectStore((s) => s.setShowHelpModal);

  if (!showHelpModal) return null;

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-[1px] p-4"
      onClick={() => setShowHelpModal(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl max-h-[85vh] rounded-xl shadow-2xl border flex flex-col overflow-hidden"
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
            <BookOpen className="w-4 h-4 text-blue-600" />
            <h3 className="font-semibold text-sm">VP Studio — Pythonic Quick Reference</h3>
          </div>
          <button
            onClick={() => setShowHelpModal(false)}
            className="p-1 rounded hover:bg-black/10 dark:hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="flex-1 overflow-y-auto p-5 space-y-4 text-xs leading-relaxed">
          <section>
            <h4 className="font-bold text-sm mb-1.5 text-blue-600 dark:text-blue-400">1. Event Handlers (Decorators)</h4>
            <p className="mb-1.5" style={{ color: 'var(--ide-text-muted)' }}>
              Double-click any control in the Form Designer to auto-generate its event handler:
            </p>
            <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono overflow-x-auto">{`from vp import form, app, alert, confirm, prompt, sleep

@form.on_load
def init():
    form.title = "My Cool App"

@form.btn_greet.on_click
def say_hello():
    name = form.txt_name.value.strip()
    alert(f"Hello, {name}!")`}</pre>
          </section>

          <section>
            <h4 className="font-bold text-sm mb-1.5 text-blue-600 dark:text-blue-400">2. Pythonic Controls & Collections</h4>
            <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono overflow-x-auto">{`# ListBox & ComboBox use real Python lists:
form.lst_tasks.items.append("Buy milk")
form.lst_tasks.items.clear()
chosen = form.lst_tasks.selected

# Table & Chart:
form.tbl_scores.append_row(["Alice", 98])
form.cht_stats.data = {"Math": 95, "Science": 88}

# 2D Canvas Drawing:
form.cvs_board.clear("#0f172a")
form.cvs_board.circle(100, 100, 20, fill="#facc15")
form.cvs_board.rect(20, 160, 80, 14, fill="#38bdf8")`}</pre>
          </section>

          <section>
            <h4 className="font-bold text-sm mb-1.5 text-blue-600 dark:text-blue-400">3. File I/O, Project Resources &amp; Third-Party Packages</h4>
            <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono overflow-x-auto">{`# Add pandas/numpy via Project Explorer -> Packages
import pandas as pd
from vp import form, resources, upload_file, download_file

form.img_pet.src = resources.path("pet_happy.svg")  # embedded resource
form.snd_chime.play()                               # Sound audio player
form.mus_fx.play_melody(["C5", "E5", "G5"])         # Music synthesizer

@form.fpc_csv.on_select
def analyze_csv():
    df = pd.read_csv(form.fpc_csv.path)  # mirrored to virtual disk!
    df.describe().to_csv("summary.csv")  # standard virtual-disk write
    download_file("summary.csv")         # download to user's computer`}</pre>
          </section>

          <section>
            <h4 className="font-bold text-sm mb-1.5 text-blue-600 dark:text-blue-400">4. Multi-Form Navigation &amp; Async Sleep</h4>
            <pre className="p-2.5 rounded-lg bg-slate-900 text-slate-100 font-mono overflow-x-auto">{`# Share data across forms & switch screens:
app.state["score"] = 100
app.show("result_form")

# Non-blocking animations with async def:
@form.btn_countdown.on_click
async def countdown():
    for n in [3, 2, 1]:
        form.lbl_msg.text = str(n)
        await sleep(1)
    form.lbl_msg.text = "Go!"`}</pre>
          </section>

          <section>
            <h4 className="font-bold text-sm mb-1.5 text-blue-600 dark:text-blue-400">5. Interactive Debugger &amp; Keyboard Shortcuts</h4>
            <ul className="list-disc pl-5 space-y-1" style={{ color: 'var(--ide-text-muted)' }}>
              <li><strong>Breakpoints</strong>: Click in the left margin next to any line number in the Code Editor to add/remove a red breakpoint dot.</li>
              <li><strong>Debug Mode</strong>: Click <strong>Debug</strong> (🐛) to pause at breakpoints, step line-by-line (<code>F10</code> Step Over, <code>F11</code> Step Into, <code>Shift+F11</code> Step Out, <code>F5</code> Continue), and inspect live Local Variables.</li>
              <li><strong>Smart Rename Everywhere</strong>: Rename any Control, Form, Module, or Resource and all matching code references, control paths, and breakpoints update automatically.</li>
              <li><strong>Shortcuts</strong>: <code>F5</code> Run • <code>Ctrl+S</code> Save • <code>Shift+Alt+F</code> Format • <code>Ctrl+Z / Ctrl+Y</code> Undo/Redo.</li>
            </ul>
          </section>
        </div>
      </div>
    </div>
  );
};
