import { createBlankProject } from '../store/useProjectStore';
import { VPProject } from '../types/project';

export interface TemplateEntry {
  id: string;
  title: string;
  subtitle: string;
  badge: string;
  accent: string;
  build: () => VPProject;
}

function buildTodoTemplate(): VPProject {
  return {
    schemaVersion: 1,
    id: 'tpl_todo',
    name: 'Simple To-Do List',
    startupFormId: 'form_todo',
    updatedAt: new Date().toISOString(),
    modules: [],
    forms: [
      {
        id: 'form_todo',
        name: 'main_form',
        title: 'My Tasks',
        width: 520,
        height: 410,
        bgColor: '#f8fafc',
        controls: [
          {
            id: 'c_lbl_heading',
            type: 'Label',
            name: 'lbl_heading',
            x: 20,
            y: 16,
            width: 240,
            height: 28,
            zIndex: 1,
            props: {
              text: 'Task Name:',
              font_size: 14,
              text_color: '#1e293b',
              bg_color: 'transparent',
              align: 'left',
              bold: true,
              italic: false,
              visible: true,
            },
          },
          {
            id: 'c_txt_task',
            type: 'TextBox',
            name: 'txt_task',
            x: 20,
            y: 48,
            width: 360,
            height: 34,
            zIndex: 2,
            props: {
              value: '',
              placeholder: 'Type a task and press Enter or click Add...',
              password: false,
              readonly: false,
              font_size: 13,
              enabled: true,
              visible: true,
            },
          },
          {
            id: 'c_btn_add',
            type: 'Button',
            name: 'btn_add',
            x: 392,
            y: 48,
            width: 108,
            height: 34,
            zIndex: 3,
            props: {
              text: 'Add Task',
              bg_color: '#2563eb',
              text_color: '#ffffff',
              font_size: 13,
              enabled: true,
              visible: true,
            },
          },
          {
            id: 'c_lst_tasks',
            type: 'ListBox',
            name: 'lst_tasks',
            x: 20,
            y: 96,
            width: 480,
            height: 214,
            zIndex: 4,
            props: {
              items: ['Finish Python homework', 'Build a game in VP Studio'],
              selected_index: -1,
              font_size: 13,
              enabled: true,
              visible: true,
            },
          },
          {
            id: 'c_btn_remove',
            type: 'Button',
            name: 'btn_remove',
            x: 20,
            y: 324,
            width: 130,
            height: 34,
            zIndex: 5,
            props: {
              text: 'Complete Selected',
              bg_color: '#10b981',
              text_color: '#ffffff',
              font_size: 12,
              enabled: true,
              visible: true,
            },
          },
          {
            id: 'c_btn_clear',
            type: 'Button',
            name: 'btn_clear',
            x: 162,
            y: 324,
            width: 100,
            height: 34,
            zIndex: 6,
            props: {
              text: 'Clear All',
              bg_color: '#ef4444',
              text_color: '#ffffff',
              font_size: 12,
              enabled: true,
              visible: true,
            },
          },
          {
            id: 'c_lbl_status',
            type: 'Label',
            name: 'lbl_status',
            x: 20,
            y: 368,
            width: 480,
            height: 26,
            zIndex: 7,
            props: {
              text: 'Ready — 2 tasks remaining',
              font_size: 12,
              text_color: '#475569',
              bg_color: 'transparent',
              align: 'left',
              bold: false,
              italic: false,
              visible: true,
            },
          },
        ],
        code: `# Simple To-Do List (Pythonic VP Studio)
from vp import form, alert


def update_status():
    count = len(form.lst_tasks.items)
    form.lbl_status.text = f"You have {count} task(s) left."


@form.on_load
def init():
    update_status()
    form.txt_task.focus()


@form.btn_add.on_click
@form.txt_task.on_enter
def add_task():
    task = form.txt_task.value.strip()
    if not task:
        alert("Please enter a task name first.")
        return

    form.lst_tasks.items.append(task)
    form.txt_task.value = ""
    form.txt_task.focus()
    update_status()
    print(f"Added task: {task}")


@form.btn_remove.on_click
def complete_selected():
    idx = form.lst_tasks.selected_index
    if idx < 0:
        alert("Select a task from the list first.")
        return
    done = form.lst_tasks.items.pop(idx)
    form.lst_tasks.selected_index = -1
    update_status()
    print(f"Completed: {done}")


@form.btn_clear.on_click
def clear_all():
    form.lst_tasks.items.clear()
    update_status()


@form.lst_tasks.on_select
def show_selected():
    if form.lst_tasks.selected:
        form.lbl_status.text = f"Selected: {form.lst_tasks.selected}"
`,
      },
    ],
  };
}

function buildCalculatorTemplate(): VPProject {
  const buttons: Array<[string, string, number, number, string]> = [
    ['btn_7', '7', 20, 90, '#334155'],
    ['btn_8', '8', 95, 90, '#334155'],
    ['btn_9', '9', 170, 90, '#334155'],
    ['btn_div', '/', 245, 90, '#f59e0b'],
    ['btn_4', '4', 20, 145, '#334155'],
    ['btn_5', '5', 95, 145, '#334155'],
    ['btn_6', '6', 170, 145, '#334155'],
    ['btn_mul', '*', 245, 145, '#f59e0b'],
    ['btn_1', '1', 20, 200, '#334155'],
    ['btn_2', '2', 95, 200, '#334155'],
    ['btn_3', '3', 170, 200, '#334155'],
    ['btn_sub', '-', 245, 200, '#f59e0b'],
    ['btn_clear', 'C', 20, 255, '#ef4444'],
    ['btn_0', '0', 95, 255, '#334155'],
    ['btn_eq', '=', 170, 255, '#10b981'],
    ['btn_add', '+', 245, 255, '#f59e0b'],
  ];

  return {
    schemaVersion: 1,
    id: 'tpl_calc',
    name: 'Python Calculator',
    startupFormId: 'form_calc',
    updatedAt: new Date().toISOString(),
    modules: [],
    forms: [
      {
        id: 'form_calc',
        name: 'main_form',
        title: 'Python Calculator',
        width: 330,
        height: 325,
        bgColor: '#0f172a',
        controls: [
          {
            id: 'c_lbl_display',
            type: 'Label',
            name: 'lbl_display',
            x: 20,
            y: 20,
            width: 290,
            height: 54,
            zIndex: 1,
            props: {
              text: '0',
              font_size: 26,
              text_color: '#f8fafc',
              bg_color: '#1e293b',
              align: 'right',
              bold: true,
              italic: false,
              visible: true,
            },
          },
          ...buttons.map(([name, text, x, y, bg], i) => ({
            id: `c_${name}`,
            type: 'Button' as const,
            name,
            x,
            y,
            width: 65,
            height: 44,
            zIndex: i + 2,
            props: {
              text,
              bg_color: bg,
              text_color: '#ffffff',
              font_size: 17,
              enabled: true,
              visible: true,
            },
          })),
        ],
        code: `# Python Calculator
from vp import form

expression = ""


def press(char):
    global expression
    expression += char
    form.lbl_display.text = expression


@form.btn_clear.on_click
def clear():
    global expression
    expression = ""
    form.lbl_display.text = "0"


@form.btn_eq.on_click
def calculate():
    global expression
    if not expression:
        return
    try:
        # Evaluate basic math safely
        allowed = set("0123456789+-*/.() ")
        if not all(ch in allowed for ch in expression):
            raise ValueError("Invalid characters")
        result = eval(expression)
        expression = str(round(result, 6) if isinstance(result, float) else result)
        form.lbl_display.text = expression
    except Exception:
        form.lbl_display.text = "Error"
        expression = ""


# Bind all digit & operator buttons in a clean Python loop!
for btn_name, ch in [
    ("btn_0", "0"), ("btn_1", "1"), ("btn_2", "2"), ("btn_3", "3"),
    ("btn_4", "4"), ("btn_5", "5"), ("btn_6", "6"), ("btn_7", "7"),
    ("btn_8", "8"), ("btn_9", "9"), ("btn_add", "+"), ("btn_sub", "-"),
    ("btn_mul", "*"), ("btn_div", "/"),
]:
    btn = getattr(form, btn_name)
    btn.on_click(lambda c=ch: press(c))
`,
      },
    ],
  };
}

function buildMultiFormQuizTemplate(): VPProject {
  return {
    schemaVersion: 1,
    id: 'tpl_quiz',
    name: 'Multi-Form Python Quiz',
    startupFormId: 'form_welcome',
    updatedAt: new Date().toISOString(),
    modules: [
      {
        id: 'mod_quiz_data',
        name: 'quiz_data.py',
        code: `# Shared Python module imported by our forms!

QUESTIONS = [
    {
        "prompt": "Which keyword defines a function in Python?",
        "choices": ["func", "def", "function"],
        "answer": 1,
    },
    {
        "prompt": "What does len([10, 20, 30]) return?",
        "choices": ["2", "3", "30"],
        "answer": 1,
    },
    {
        "prompt": "Which data type stores key-value pairs?",
        "choices": ["list", "tuple", "dict"],
        "answer": 2,
    },
]
`,
      },
    ],
    forms: [
      {
        id: 'form_welcome',
        name: 'welcome_form',
        title: 'Python Quiz — Welcome',
        width: 480,
        height: 320,
        bgColor: '#eff6ff',
        controls: [
          {
            id: 'c_w_title',
            type: 'Label',
            name: 'lbl_title',
            x: 40,
            y: 45,
            width: 400,
            height: 44,
            zIndex: 1,
            props: {
              text: 'Python Quick Quiz!',
              font_size: 26,
              text_color: '#1d4ed8',
              bg_color: 'transparent',
              align: 'center',
              bold: true,
              italic: false,
              visible: true,
            },
          },
          {
            id: 'c_w_sub',
            type: 'Label',
            name: 'lbl_prompt',
            x: 70,
            y: 115,
            width: 340,
            height: 26,
            zIndex: 2,
            props: {
              text: 'Enter your name to begin:',
              font_size: 14,
              text_color: '#334155',
              bg_color: 'transparent',
              align: 'center',
              bold: false,
              italic: false,
              visible: true,
            },
          },
          {
            id: 'c_w_name',
            type: 'TextBox',
            name: 'txt_player',
            x: 110,
            y: 150,
            width: 260,
            height: 36,
            zIndex: 3,
            props: {
              value: '',
              placeholder: 'Your name...',
              password: false,
              readonly: false,
              font_size: 14,
              enabled: true,
              visible: true,
            },
          },
          {
            id: 'c_w_start',
            type: 'Button',
            name: 'btn_start',
            x: 165,
            y: 215,
            width: 150,
            height: 40,
            zIndex: 4,
            props: {
              text: 'Start Quiz →',
              bg_color: '#2563eb',
              text_color: '#ffffff',
              font_size: 14,
              enabled: true,
              visible: true,
            },
          },
        ],
        code: `# Welcome Screen (Multi-Form Example)
from vp import form, app, alert


@form.btn_start.on_click
@form.txt_player.on_enter
def start_quiz():
    player = form.txt_player.value.strip() or "Coder"
    app.state["player"] = player
    app.state["score"] = 0
    app.state["index"] = 0
    app.show("quiz_form")
`,
      },
      {
        id: 'form_quiz',
        name: 'quiz_form',
        title: 'Python Quiz — Question',
        width: 480,
        height: 340,
        bgColor: '#ffffff',
        controls: [
          {
            id: 'c_q_prog',
            type: 'ProgressBar',
            name: 'prg_quiz',
            x: 30,
            y: 20,
            width: 420,
            height: 22,
            zIndex: 1,
            props: { value: 1, max: 3, color: '#2563eb', show_text: true, visible: true },
          },
          {
            id: 'c_q_lbl',
            type: 'Label',
            name: 'lbl_question',
            x: 30,
            y: 60,
            width: 420,
            height: 54,
            zIndex: 2,
            props: {
              text: 'Question appears here...',
              font_size: 16,
              text_color: '#0f172a',
              bg_color: 'transparent',
              align: 'left',
              bold: true,
              italic: false,
              visible: true,
            },
          },
          {
            id: 'c_q_rad0',
            type: 'RadioButton',
            name: 'rad_opt_a',
            x: 40,
            y: 130,
            width: 360,
            height: 30,
            zIndex: 3,
            props: { text: 'Choice A', group: 'ans', checked: false, font_size: 14, text_color: '#1e293b', enabled: true, visible: true },
          },
          {
            id: 'c_q_rad1',
            type: 'RadioButton',
            name: 'rad_opt_b',
            x: 40,
            y: 168,
            width: 360,
            height: 30,
            zIndex: 4,
            props: { text: 'Choice B', group: 'ans', checked: false, font_size: 14, text_color: '#1e293b', enabled: true, visible: true },
          },
          {
            id: 'c_q_rad2',
            type: 'RadioButton',
            name: 'rad_opt_c',
            x: 40,
            y: 206,
            width: 360,
            height: 30,
            zIndex: 5,
            props: { text: 'Choice C', group: 'ans', checked: false, font_size: 14, text_color: '#1e293b', enabled: true, visible: true },
          },
          {
            id: 'c_q_next',
            type: 'Button',
            name: 'btn_submit',
            x: 310,
            y: 270,
            width: 140,
            height: 38,
            zIndex: 6,
            props: {
              text: 'Submit Answer',
              bg_color: '#10b981',
              text_color: '#ffffff',
              font_size: 13,
              enabled: true,
              visible: true,
            },
          },
          {
            id: 'c_q_snd',
            type: 'Sound',
            name: 'snd_fx',
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            zIndex: 7,
            props: { volume: 0.5 },
          },
        ],
        code: `# Quiz Question Form
from vp import form, app, alert
from quiz_data import QUESTIONS

RADIOS = [form.rad_opt_a, form.rad_opt_b, form.rad_opt_c]


def show_question():
    idx = app.state.get("index", 0)
    q = QUESTIONS[idx]
    form.prg_quiz.max = len(QUESTIONS)
    form.prg_quiz.value = idx + 1
    form.lbl_question.text = f"Q{idx + 1}: {q['prompt']}"
    for radio, choice_text in zip(RADIOS, q["choices"]):
        radio.text = choice_text
        radio.checked = False


@form.on_load
def on_enter_quiz():
    show_question()


@form.btn_submit.on_click
def check_answer():
    selected = next((i for i, r in enumerate(RADIOS) if r.checked), -1)
    if selected == -1:
        alert("Please pick an answer first!")
        return

    idx = app.state["index"]
    if selected == QUESTIONS[idx]["answer"]:
        app.state["score"] += 1
        form.snd_fx.play_effect("coin")
    else:
        form.snd_fx.play_effect("lose")

    if idx + 1 < len(QUESTIONS):
        app.state["index"] = idx + 1
        show_question()
    else:
        app.show("result_form")
`,
      },
      {
        id: 'form_result',
        name: 'result_form',
        title: 'Python Quiz — Results',
        width: 480,
        height: 300,
        bgColor: '#f0fdf4',
        controls: [
          {
            id: 'c_r_title',
            type: 'Label',
            name: 'lbl_summary',
            x: 30,
            y: 60,
            width: 420,
            height: 46,
            zIndex: 1,
            props: {
              text: 'Great job!',
              font_size: 24,
              text_color: '#15803d',
              bg_color: 'transparent',
              align: 'center',
              bold: true,
              italic: false,
              visible: true,
            },
          },
          {
            id: 'c_r_score',
            type: 'Label',
            name: 'lbl_score',
            x: 30,
            y: 120,
            width: 420,
            height: 40,
            zIndex: 2,
            props: {
              text: 'Score: 0 / 3',
              font_size: 20,
              text_color: '#0f172a',
              bg_color: 'transparent',
              align: 'center',
              bold: false,
              italic: false,
              visible: true,
            },
          },
          {
            id: 'c_r_again',
            type: 'Button',
            name: 'btn_play_again',
            x: 165,
            y: 195,
            width: 150,
            height: 40,
            zIndex: 3,
            props: {
              text: 'Play Again',
              bg_color: '#2563eb',
              text_color: '#ffffff',
              font_size: 14,
              enabled: true,
              visible: true,
            },
          },
          {
            id: 'c_r_snd',
            type: 'Sound',
            name: 'snd_win',
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            zIndex: 4,
            props: { volume: 0.5 },
          },
        ],
        code: `# Result Screen
from vp import form, app
from quiz_data import QUESTIONS


@form.on_load
def show_results():
    player = app.state.get("player", "Coder")
    score = app.state.get("score", 0)
    total = len(QUESTIONS)
    form.lbl_summary.text = f"Awesome work, {player}!"
    form.lbl_score.text = f"Final Score: {score} / {total}"
    form.snd_win.play_effect("win")


@form.btn_play_again.on_click
def restart():
    app.show("welcome_form")
`,
      },
    ],
  };
}

function buildCanvasGameTemplate(): VPProject {
  return {
    schemaVersion: 1,
    id: 'tpl_canvas_game',
    name: 'Catch the Star (Canvas Game)',
    startupFormId: 'form_game',
    updatedAt: new Date().toISOString(),
    modules: [],
    forms: [
      {
        id: 'form_game',
        name: 'main_form',
        title: 'Catch the Star!',
        width: 520,
        height: 410,
        bgColor: '#0f172a',
        controls: [
          {
            id: 'c_g_score',
            type: 'Label',
            name: 'lbl_score',
            x: 20,
            y: 14,
            width: 240,
            height: 30,
            zIndex: 1,
            props: {
              text: 'Score: 0   Lives: 3',
              font_size: 16,
              text_color: '#f8fafc',
              bg_color: 'transparent',
              align: 'left',
              bold: true,
              italic: false,
              visible: true,
            },
          },
          {
            id: 'c_g_start',
            type: 'Button',
            name: 'btn_start',
            x: 390,
            y: 12,
            width: 110,
            height: 32,
            zIndex: 2,
            props: {
              text: 'Start Game',
              bg_color: '#10b981',
              text_color: '#ffffff',
              font_size: 13,
              enabled: true,
              visible: true,
            },
          },
          {
            id: 'c_g_canvas',
            type: 'Canvas',
            name: 'cvs_stage',
            x: 20,
            y: 56,
            width: 480,
            height: 334,
            zIndex: 3,
            props: { bg_color: '#1e293b', visible: true },
          },
          {
            id: 'c_g_timer',
            type: 'Timer',
            name: 'tmr_loop',
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            zIndex: 4,
            props: { interval_ms: 30, running: false },
          },
          {
            id: 'c_g_snd',
            type: 'Sound',
            name: 'snd_fx',
            x: 0,
            y: 0,
            width: 0,
            height: 0,
            zIndex: 5,
            props: { volume: 0.4 },
          },
        ],
        code: `# Catch the Star — 2D Canvas + Timer + Sound Game!
import random
from vp import form

W, H = 480, 334
paddle_x = 200
paddle_w = 90
star_x = 240
star_y = 20
star_speed = 5
score = 0
lives = 3


def draw_scene(game_over=False):
    cvs = form.cvs_stage
    cvs.clear("#1e293b")
    # Draw falling golden star
    cvs.circle(star_x, star_y, 12, fill="#facc15", stroke="#fef08a", line_width=2)
    # Draw player paddle
    cvs.rect(paddle_x, H - 24, paddle_w, 12, fill="#38bdf8")
    if game_over:
        cvs.text(W // 2, H // 2 - 20, "GAME OVER!", color="#f87171", size=30, align="center")
        cvs.text(W // 2, H // 2 + 20, f"Final Score: {score}", color="#e2e8f0", size=18, align="center")


@form.on_load
def init():
    draw_scene()
    form.cvs_stage.text(W // 2, H // 2 - 12, "Move mouse or Arrow keys — Click Start!", color="#cbd5e1", size=16, align="center")


@form.btn_start.on_click
def start_game():
    global score, lives, star_x, star_y, star_speed
    score = 0
    lives = 3
    star_speed = 5
    star_x = random.randint(25, W - 25)
    star_y = 20
    form.lbl_score.text = f"Score: {score}   Lives: {lives}"
    form.tmr_loop.start()


@form.cvs_stage.on_mouse_move
def move_paddle(x, y):
    global paddle_x
    paddle_x = max(0, min(W - paddle_w, x - paddle_w // 2))


@form.on_key_down
def key_move(key):
    global paddle_x
    if key == "ArrowLeft":
        paddle_x = max(0, paddle_x - 28)
    elif key == "ArrowRight":
        paddle_x = min(W - paddle_w, paddle_x + 28)


@form.tmr_loop.on_tick
def game_tick():
    global star_x, star_y, score, lives, star_speed
    star_y += star_speed

    # Check catch
    if star_y + 12 >= H - 24 and paddle_x <= star_x <= paddle_x + paddle_w:
        score += 1
        star_speed = min(13, 5 + score * 0.4)
        star_x = random.randint(25, W - 25)
        star_y = 15
        form.snd_fx.play_effect("coin")
        form.lbl_score.text = f"Score: {score}   Lives: {lives}"
    elif star_y > H + 12:
        lives -= 1
        star_x = random.randint(25, W - 25)
        star_y = 15
        form.snd_fx.play_effect("lose")
        form.lbl_score.text = f"Score: {score}   Lives: {lives}"
        if lives <= 0:
            form.tmr_loop.stop()
            draw_scene(game_over=True)
            return

    draw_scene()
`,
      },
    ],
  };
}

function buildExpenseTrackerTemplate(): VPProject {
  return {
    schemaVersion: 1,
    id: 'tpl_expense',
    name: 'Pocket Money Tracker',
    startupFormId: 'form_tracker',
    updatedAt: new Date().toISOString(),
    modules: [],
    forms: [
      {
        id: 'form_tracker',
        name: 'main_form',
        title: 'Pocket Money Tracker (Table + Chart)',
        width: 720,
        height: 460,
        bgColor: '#f8fafc',
        controls: [
          {
            id: 'c_e_dtp',
            type: 'DatePicker',
            name: 'dtp_date',
            x: 20,
            y: 20,
            width: 145,
            height: 32,
            zIndex: 1,
            props: { value: '2026-12-13', enabled: true, visible: true },
          },
          {
            id: 'c_e_cat',
            type: 'ComboBox',
            name: 'cmb_category',
            x: 175,
            y: 20,
            width: 130,
            height: 32,
            zIndex: 2,
            props: { items: ['Snacks', 'Books', 'Games', 'Toys'], selected_index: 0, enabled: true, visible: true },
          },
          {
            id: 'c_e_amt',
            type: 'NumberInput',
            name: 'num_amount',
            x: 315,
            y: 20,
            width: 95,
            height: 32,
            zIndex: 3,
            props: { value: 50, min: 1, max: 10000, step: 5, enabled: true, visible: true },
          },
          {
            id: 'c_e_note',
            type: 'TextBox',
            name: 'txt_note',
            x: 420,
            y: 20,
            width: 165,
            height: 32,
            zIndex: 4,
            props: { value: '', placeholder: 'Note...', password: false, readonly: false, font_size: 13, enabled: true, visible: true },
          },
          {
            id: 'c_e_add',
            type: 'Button',
            name: 'btn_add',
            x: 595,
            y: 20,
            width: 105,
            height: 32,
            zIndex: 5,
            props: { text: '+ Record', bg_color: '#2563eb', text_color: '#ffffff', font_size: 13, enabled: true, visible: true },
          },
          {
            id: 'c_e_tbl',
            type: 'Table',
            name: 'tbl_records',
            x: 20,
            y: 68,
            width: 345,
            height: 330,
            zIndex: 6,
            props: {
              columns: ['Date', 'Category', 'Amount', 'Note'],
              rows: [
                ['2026-12-10', 'Snacks', 45, 'Bubble tea'],
                ['2026-12-11', 'Books', 180, 'Python guide'],
                ['2026-12-12', 'Games', 120, 'Indie game'],
              ],
              visible: true,
            },
          },
          {
            id: 'c_e_chart',
            type: 'Chart',
            name: 'cht_summary',
            x: 380,
            y: 68,
            width: 320,
            height: 290,
            zIndex: 7,
            props: {
              chart_type: 'bar',
              title: 'Spending by Category',
              data: { Snacks: 45, Books: 180, Games: 120 },
              color: '#2563eb',
              visible: true,
            },
          },
          {
            id: 'c_e_ctype',
            type: 'ComboBox',
            name: 'cmb_chart_type',
            x: 560,
            y: 368,
            width: 140,
            height: 30,
            zIndex: 8,
            props: { items: ['bar', 'pie', 'line'], selected_index: 0, enabled: true, visible: true },
          },
          {
            id: 'c_e_total',
            type: 'Label',
            name: 'lbl_total',
            x: 20,
            y: 412,
            width: 345,
            height: 30,
            zIndex: 9,
            props: {
              text: 'Total Spent: $345',
              font_size: 15,
              text_color: '#0f172a',
              bg_color: 'transparent',
              align: 'left',
              bold: true,
              italic: false,
              visible: true,
            },
          },
        ],
        code: `# Pocket Money Tracker (Table + Live Chart)
from vp import form, alert


def refresh_chart():
    totals = {}
    grand_total = 0
    for row in form.tbl_records.rows:
        category = str(row[1])
        amount = float(row[2])
        totals[category] = totals.get(category, 0) + amount
        grand_total += amount

    form.cht_summary.data = totals
    form.lbl_total.text = f"Total Spent: \${grand_total:,.0f}"


@form.on_load
def init():
    refresh_chart()


@form.btn_add.on_click
def add_record():
    amount = form.num_amount.value
    if amount <= 0:
        alert("Amount must be greater than 0.")
        return
    form.tbl_records.append_row([
        form.dtp_date.value,
        form.cmb_category.selected,
        amount,
        form.txt_note.value.strip() or "-",
    ])
    form.txt_note.value = ""
    refresh_chart()


@form.cmb_chart_type.on_change
def switch_chart():
    if form.cmb_chart_type.selected:
        form.cht_summary.chart_type = form.cmb_chart_type.selected
`,
      },
    ],
  };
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
    build: buildTodoTemplate,
  },
  {
    id: 'calculator',
    title: 'Python Calculator',
    subtitle: 'Visual keypad grid with dynamic Python button event binding.',
    badge: 'Beginner',
    accent: '#0891b2',
    build: buildCalculatorTemplate,
  },
  {
    id: 'quiz',
    title: 'Multi-Form Python Quiz',
    subtitle: '3 Forms + shared quiz_data.py module + ProgressBar + Sound FX.',
    badge: 'Multi-Form',
    accent: '#7c3aed',
    build: buildMultiFormQuizTemplate,
  },
  {
    id: 'canvas_game',
    title: 'Catch the Star (Game)',
    subtitle: '2D Canvas graphics + Timer loop + keyboard/mouse + Sound FX.',
    badge: 'Canvas Game',
    accent: '#d97706',
    build: buildCanvasGameTemplate,
  },
  {
    id: 'expense_tracker',
    title: 'Pocket Money Tracker',
    subtitle: 'Interactive Table + live Bar/Pie/Line Chart + DatePicker.',
    badge: 'Data & Charts',
    accent: '#059669',
    build: buildExpenseTrackerTemplate,
  },
];
