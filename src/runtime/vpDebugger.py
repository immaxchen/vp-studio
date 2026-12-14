"""VP Studio Interactive Python Debugger (AST Async-Instrumentation).

Allows real breakpoints, Step Over, Step Into, Step Out, Continue, and live
local variable / call stack inspection in main-thread Pyodide on GitHub Pages
without requiring SharedArrayBuffer or COOP/COEP headers.
"""

import ast
import asyncio
import json


class _VpDebugStop(BaseException):
    """Internal control-flow signal raised when user clicks Stop while paused."""


class _DebugSession:
    def __init__(self, js_debug_callbacks):
        self._cb = js_debug_callbacks
        self.breakpoints = {}  # filename -> set[int]
        self.mode = "run"  # 'run' | 'step_into' | 'step_over' | 'step_out'
        self.target_depth = 0
        self.call_stack = []
        self._pending_future = None
        self._stopped = False

    def set_breakpoints(self, bp_json):
        data = json.loads(bp_json)
        self.breakpoints = {k: set(v) for k, v in data.items()}

    def push_frame(self, file_name, func_name, line_no):
        self.call_stack.append({
            "fileName": file_name,
            "funcName": func_name,
            "lineNumber": line_no,
        })

    def pop_frame(self):
        if self.call_stack:
            self.call_stack.pop()

    def _should_pause(self, file_name, line_no):
        if self._stopped:
            return False
        depth = len(self.call_stack)
        if line_no in self.breakpoints.get(file_name, set()):
            return True
        if self.mode == "step_into":
            return True
        if self.mode == "step_over" and depth <= self.target_depth:
            return True
        if self.mode == "step_out" and depth < self.target_depth:
            return True
        return False

    def _serialize_locals(self, local_vars):
        result = []
        for k, v in local_vars.items():
            if k.startswith("__") or k in ("__vp_dbg__",):
                continue
            try:
                tname = type(v).__name__
                rep = repr(v)
                if len(rep) > 140:
                    rep = rep[:137] + "..."
            except Exception:
                tname = "object"
                rep = "<unprintable>"
            result.append({"name": k, "type": tname, "value": rep})
        return result

    async def step(self, file_name, func_name, line_no, local_vars):
        if self._stopped:
            raise _VpDebugStop()

        if self.call_stack:
            self.call_stack[-1]["lineNumber"] = line_no

        if not self._should_pause(file_name, line_no):
            return

        payload = {
            "fileName": file_name,
            "lineNumber": line_no,
            "variables": self._serialize_locals(local_vars),
            "callStack": list(reversed(self.call_stack)),
        }
        self._cb.onPause(json.dumps(payload))

        loop = asyncio.get_event_loop()
        self._pending_future = loop.create_future()
        try:
            action = await self._pending_future
        finally:
            self._pending_future = None

        if action == "stop" or self._stopped:
            self._cb.onResume()
            raise _VpDebugStop()

        depth = len(self.call_stack)
        if action == "continue":
            self.mode = "run"
        elif action == "step_into":
            self.mode = "step_into"
        elif action == "step_over":
            self.mode = "step_over"
            self.target_depth = depth
        elif action == "step_out":
            self.mode = "step_out"
            self.target_depth = depth

        self._cb.onResume()

    def resume(self, action):
        if action == "stop":
            self._stopped = True
        if self._pending_future is not None and not self._pending_future.done():
            self._pending_future.set_result(action)


class _CallbackRefFinder(ast.NodeVisitor):
    """Find function names referenced as non-call values (e.g. key=my_fn) so we keep them sync."""

    def __init__(self, defined_names):
        self.defined_names = defined_names
        self.non_call_refs = set()
        self._call_func_nodes = set()

    def visit_Call(self, node):
        if isinstance(node.func, ast.Name):
            self._call_func_nodes.add(id(node.func))
        self.generic_visit(node)

    def visit_Name(self, node):
        if (
            isinstance(node.ctx, ast.Load)
            and node.id in self.defined_names
            and id(node) not in self._call_func_nodes
        ):
            self.non_call_refs.add(node.id)


class _AsyncDebugTransformer(ast.NodeTransformer):
    def __init__(self, file_name, async_fn_names):
        self.file_name = file_name
        self.async_fn_names = async_fn_names
        self._current_fn = "<module>"
        self._in_async_fn = False
        self._in_class = False

    def _make_step_stmt(self, lineno):
        return ast.Expr(
            value=ast.Await(
                value=ast.Call(
                    func=ast.Attribute(
                        value=ast.Name(id="__vp_dbg__", ctx=ast.Load()),
                        attr="step",
                        ctx=ast.Load(),
                    ),
                    args=[
                        ast.Constant(value=self.file_name),
                        ast.Constant(value=self._current_fn),
                        ast.Constant(value=lineno),
                        ast.Call(
                            func=ast.Name(id="locals", ctx=ast.Load()),
                            args=[],
                            keywords=[],
                        ),
                    ],
                    keywords=[],
                )
            ),
            lineno=lineno,
            col_offset=0,
        )

    def _instrument_block(self, stmts):
        out = []
        for stmt in stmts:
            visited = self.visit(stmt)
            if isinstance(visited, list):
                out.extend(visited)
                continue
            lineno = getattr(stmt, "lineno", 1)
            # Only inject `await __vp_dbg__.step(...)` inside async functions (never at module top-level,
            # inside sync functions, lambdas, or class bodies), and skip nested def/class declarations.
            if self._in_async_fn and not isinstance(
                stmt, (ast.FunctionDef, ast.AsyncFunctionDef, ast.ClassDef)
            ):
                out.append(self._make_step_stmt(lineno))
            out.append(visited)
        return out

    def _wrap_body_with_frame(self, func_name, lineno, stmts):
        push_call = ast.Expr(
            value=ast.Call(
                func=ast.Attribute(
                    value=ast.Name(id="__vp_dbg__", ctx=ast.Load()),
                    attr="push_frame",
                    ctx=ast.Load(),
                ),
                args=[
                    ast.Constant(value=self.file_name),
                    ast.Constant(value=func_name),
                    ast.Constant(value=lineno),
                ],
                keywords=[],
            ),
            lineno=lineno,
            col_offset=0,
        )
        pop_call = ast.Expr(
            value=ast.Call(
                func=ast.Attribute(
                    value=ast.Name(id="__vp_dbg__", ctx=ast.Load()),
                    attr="pop_frame",
                    ctx=ast.Load(),
                ),
                args=[],
                keywords=[],
            ),
            lineno=lineno,
            col_offset=0,
        )
        return [
            push_call,
            ast.Try(
                body=stmts if stmts else [ast.Pass()],
                handlers=[],
                orelse=[],
                finalbody=[pop_call],
                lineno=lineno,
                col_offset=0,
            ),
        ]

    def visit_ClassDef(self, node):
        prev_async = self._in_async_fn
        prev_class = self._in_class
        self._in_async_fn = False
        self._in_class = True
        self.generic_visit(node)
        self._in_async_fn = prev_async
        self._in_class = prev_class
        return node

    def visit_FunctionDef(self, node):
        if self._in_class or node.name not in self.async_fn_names:
            prev_async = self._in_async_fn
            self._in_async_fn = False
            node.decorator_list = [self.visit(d) for d in node.decorator_list]
            node.body = [self.visit(s) for s in node.body]
            self._in_async_fn = prev_async
            return node
        prev_fn = self._current_fn
        prev_async = self._in_async_fn
        self._current_fn = node.name
        self._in_async_fn = True
        new_body = self._instrument_block(node.body)
        wrapped_body = self._wrap_body_with_frame(node.name, node.lineno, new_body)
        self._current_fn = prev_fn
        self._in_async_fn = prev_async

        new_node = ast.AsyncFunctionDef(
            name=node.name,
            args=node.args,
            body=wrapped_body,
            decorator_list=[self.visit(d) for d in node.decorator_list],
            returns=node.returns,
            type_comment=node.type_comment,
        )
        return ast.copy_location(new_node, node)

    def visit_AsyncFunctionDef(self, node):
        prev_fn = self._current_fn
        prev_async = self._in_async_fn
        self._current_fn = node.name
        self._in_async_fn = True
        new_body = self._instrument_block(node.body)
        wrapped_body = self._wrap_body_with_frame(node.name, node.lineno, new_body)
        self._current_fn = prev_fn
        self._in_async_fn = prev_async
        node.body = wrapped_body
        node.decorator_list = [self.visit(d) for d in node.decorator_list]
        return node

    def visit_Lambda(self, node):
        prev_async = self._in_async_fn
        self._in_async_fn = False
        self.generic_visit(node)
        self._in_async_fn = prev_async
        return node

    def visit_If(self, node):
        node.test = self.visit(node.test)
        node.body = self._instrument_block(node.body)
        if node.orelse:
            node.orelse = self._instrument_block(node.orelse)
        return node

    def visit_For(self, node):
        node.iter = self.visit(node.iter)
        node.body = self._instrument_block(node.body)
        if node.orelse:
            node.orelse = self._instrument_block(node.orelse)
        return node

    def visit_While(self, node):
        node.test = self.visit(node.test)
        node.body = self._instrument_block(node.body)
        if node.orelse:
            node.orelse = self._instrument_block(node.orelse)
        return node

    def visit_Try(self, node):
        node.body = self._instrument_block(node.body)
        for h in node.handlers:
            h.body = self._instrument_block(h.body)
        if node.orelse:
            node.orelse = self._instrument_block(node.orelse)
        if node.finalbody:
            node.finalbody = self._instrument_block(node.finalbody)
        return node

    def visit_With(self, node):
        node.body = self._instrument_block(node.body)
        return node

    def visit_Call(self, node):
        self.generic_visit(node)
        if (
            self._in_async_fn
            and isinstance(node.func, ast.Name)
            and node.func.id in self.async_fn_names
        ):
            return ast.copy_location(ast.Await(value=node), node)
        return node


def compile_instrumented(source, file_name):
    tree = ast.parse(source, filename=file_name)
    # Identify top-level functions defined in this file
    defined_fns = {
        n.name
        for n in tree.body
        if isinstance(n, (ast.FunctionDef, ast.AsyncFunctionDef))
    }
    finder = _CallbackRefFinder(defined_fns)
    finder.visit(tree)
    async_fns = defined_fns - finder.non_call_refs

    transformer = _AsyncDebugTransformer(file_name, async_fns)
    new_tree = transformer.visit(tree)
    ast.fix_missing_locations(new_tree)
    return compile(new_tree, file_name, "exec")
