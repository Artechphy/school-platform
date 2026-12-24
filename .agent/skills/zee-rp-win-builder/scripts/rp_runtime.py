"""在 zee-rp 参考运行时里操作编译好的原型：按可见文字或交互编号点击、填写、读屏、导出画面。"""
import html
import json
import os
import sys

TOAST = 'rp_feedback'


def load_runtime(zee_root):
    sys.path.insert(0, os.path.join(zee_root, 'scripts'))
    from rplang.runtime import ReferenceRuntime
    return ReferenceRuntime


class Proto:
    def __init__(self, spec, runtime, asset_dir=''):
        self.spec = spec
        self.rt = runtime
        self.assets = asset_dir
        self.pages = {p['id']: p for p in spec['pages']}

    # ---- 遍历当前屏幕上真正看得见的控件
    def name_of(self, path):
        return self.rt.symbols_by_id[path]['name']

    def state(self, name, rep=None, row=0):
        if rep is not None:
            hit = self.rt.row_widgets.get((rep, row, name))
            if hit:
                return hit
        return self.rt.widgets[name]

    def walk(self):
        """逐个产出 (节点, 运行时名, 行号或 None, 绝对坐标, 当前文字)，只含可见的。"""
        page = self.pages[self.rt.current_page]

        def visit(node, prefix, x, y, rep, row, on_top):
            path = prefix + node['id']
            name = self.name_of(path)
            now = self.state(name, rep, row)
            if not now['visible']:
                return
            ax, ay = x + node.get('x', 0), y + node.get('y', 0)
            yield node, name, (row if rep else None), (ax, ay), now.get('text', '')
            for child in node.get('children', []):
                yield from visit(child, prefix, ax, ay, rep, row, on_top)
            if node['type'] == 'dynamic-panel':
                current = self.rt.panels[name]['current']
                for s in node['states']:
                    if s['id'] == current or s['name'] == current:
                        yield from visit(s['root'], f"{path}/{s['id']}/", ax, ay, rep, row, on_top)
                        break
            if node['type'] == 'repeater':
                for i, _ in enumerate(self.rt.visible_rows(name)):
                    yield from visit(node['template'], f'{path}/item/', ax, ay + i * (node['rowHeight'] + node.get('rowGap', 0)), name, i, on_top)

        yield from visit(page['root'], f"{page['id']}/", 0, 0, None, 0, False)

    @property
    def page(self):
        return self.rt.current_page

    def var(self, name):
        return self.rt.variables[name]

    def overlay(self):
        for node, name, *_ in self.walk():
            if node['id'] == 'page_overlay':
                return self.rt.panels[name]['current']
        return None

    def items(self):
        """弹窗打开时只看弹窗里的控件，与真实操作一致。"""
        path = f'{self.page}/page_overlay'
        if self.overlay() and path in self.rt.symbols_by_id:
            layer = f'{path}/'
            return [i for i in self.walk() if self.rt.symbols_by_name[i[1]]['id'].startswith(layer)]
        return [i for i in self.walk() if i[0]['id'] not in ('page_overlay',)]

    def texts(self, note=False):
        out = []
        for node, name, _row, (x, _y), text in self.walk():
            if node['id'] == TOAST or (x > self.pages[self.page]['canvas']['w'] - 290 and self.note_width() and not note and x >= self.note_width()):
                continue
            if text and text.strip() and node['type'] != 'textarea':
                out.append(text.strip())
        return out

    def note_width(self):
        for c in self.pages[self.page]['root']['children']:
            if c['id'] == 'review_note':
                return c['x']
        return 0

    def screen(self):
        return '\n'.join(self.texts())

    def toast(self):
        path = f'{self.page}/{TOAST}'
        return self.rt.widgets[self.name_of(path)]['text'].strip() if path in self.rt.symbols_by_id else ''

    def rows(self, rep):
        for node, name, *_ in self.walk():
            if node['type'] == 'repeater' and node['id'] == rep:
                return self.rt.visible_rows(name)
        raise AssertionError(f'{self.page} 看不到中继器 {rep}')

    # ---- 操作
    @staticmethod
    def _under(node):
        out = [str(node.get('text', ''))] if isinstance(node.get('text'), str) else []
        for c in node.get('children', []):
            out += Proto._under(c)
        return out

    def find(self, what, near=None, row=None):
        """what 可以是交互编号或控件文字；near 指定同一张卡片里应出现的文字。"""
        exact, loose = [], []
        items = self.items()
        for node, name, r, (x, y), text in items:
            if 'click' not in (node.get('on') or {}) or (row is not None and r != row):
                continue
            label = node.get('name', '')
            inner = [t.strip() for n, _n, rr, (ax, ay), t in items if t and rr == r and x <= ax < x + node['w'] and y <= ay < y + node['h']]
            hit = (node, name, r, (x, y))
            if label.split(' | ')[0] == what or text.strip() == what or ''.join(inner) == what:
                exact.append(hit)
            elif what in label or any(what in t for t in inner):
                loose.append(hit)
        found = exact or loose
        if near:
            ys = [y for n, _n, _r, (_x, y), t in items if t and near in t]
            assert ys, f'{self.page} 看不到「{near}」'
            found = [f for f in found if any(-60 <= f[3][1] - y <= 230 for y in ys)]
            found.sort(key=lambda f: min(abs(f[3][1] - y) for y in ys))
        assert found, f'{self.page} 找不到可点的「{what}」{f"（{near}）" if near else ""}；屏上有：{self.texts()[:60]}'
        return found[0]

    def click(self, what, near=None, row=None, nth=None):
        node, name, r, _ = self.find(what, near, row)
        if nth is not None:
            hits = [(n, m, rr) for n, m, rr, _xy, _t in self.items() if 'click' in (n.get('on') or {}) and (n.get('name', '').split(' | ')[0] == what)]
            node, name, r = hits[nth]
        fired = self.rt.trigger(name, 'click', r or 0)
        assert fired, f'{self.page} 点「{what}」没有触发任何动作'
        return self

    def fields(self):
        return [(n, name) for n, name, _r, _xy, _t in self.items() if n['type'] in ('input', 'textarea', 'combobox')]

    def fill(self, index, value):
        node, name = self.fields()[index]
        self.rt.set_input(name, value)
        return self

    def value(self, index):
        node, name = self.fields()[index]
        return self.rt.widgets[name]['text']

    def goto(self, page):
        """直接打开某页（相当于在预览的页面列表里点它）。"""
        self.rt.current_page = page
        self.rt._run_page_load(page, reset=True)
        return self

    # ---- 导出成 HTML，供截图比对
    def html(self):
        page = self.pages[self.page]
        W, H = page['canvas']['w'], page['canvas']['h']
        out = []

        def css(node, text):
            s = f"left:{node.get('x', 0)}px;top:{node.get('y', 0)}px;width:{node['w']}px;height:{node['h']}px;"
            if node.get('fill'):
                s += f"background:{node['fill']};"
            if node.get('stroke'):
                sides = node.get('borderSides', 15)
                width = node.get('strokeWidth', 1)
                s += ''.join(f"border-{side}:{width}px solid {node['stroke']};" for bit, side in ((1, 'left'), (2, 'top'), (4, 'right'), (8, 'bottom')) if sides & bit)
            if node.get('radius'):
                s += f"border-radius:{node['radius']}px;"
            if node.get('opacity') is not None:
                s += f"opacity:{node['opacity']};"
            if text is not None:
                size = node.get('fontSize', 14)
                s += f"font-size:{size}px;font-weight:{node.get('fontWeight', 400)};color:{node.get('color', '#0F172A')};"
                align = node.get('align', 'left')
                if node['type'] == 'paragraph':
                    s += f"line-height:{node.get('lineHeight', round(size * 1.45))}px;text-align:{align};white-space:pre-wrap;"
                else:
                    pack = {'center': 'center', 'right': 'flex-end'}.get(align, 'flex-start')
                    s += f'display:flex;align-items:center;justify-content:{pack};text-align:{align};line-height:1.32;'
            return s

        def draw(node, prefix, rep, row):
            path = prefix + node['id']
            name = self.name_of(path)
            now = self.state(name, rep, row)
            if not now['visible']:
                return
            kind = node['type']
            text = now.get('text', '') if kind in ('label', 'paragraph', 'button', 'badge') else None
            style = css(node, text)
            if kind == 'image':
                out.append(f'<img src="{html.escape(os.path.join(self.assets, node["src"]))}" style="{style}">')
                return
            if kind == 'divider':
                out.append(f'<div style="{style}background:{node.get("color", "#E2E8F0")}"></div>')
                return
            if kind in ('input', 'textarea', 'combobox'):
                value = now.get('text', '')
                hint = '' if value else node.get('placeholder', '')
                pad = node.get('textPaddingX', 12)
                align = 'flex-start;padding-top:10px' if kind == 'textarea' else 'center'
                arrow = '<i style="right:10px;top:0;height:100%;display:flex;align-items:center">▾</i>' if kind == 'combobox' else ''
                edge = '' if node.get('stroke') else 'border:1px solid #CBD5E1;background:#fff;'
                out.append(f'<div style="{style}{edge}display:flex;align-items:{align};padding-left:{pad}px;font-size:{node.get("fontSize", 14)}px;color:{"#94A3B8" if hint else node.get("color", "#0F172A")}">{html.escape(value or hint)}{arrow}</div>')
                return
            if kind in ('radio', 'checkbox'):
                mark = ('◉' if now.get('checked') else '○') if kind == 'radio' else ('☑' if now.get('checked') else '☐')
                out.append(f'<div style="{style}font-size:{node.get("fontSize", 14)}px;display:flex;align-items:center">{mark} {html.escape(node.get("text", ""))}</div>')
                return
            clip = 'overflow:hidden;' if kind == 'dynamic-panel' else ''
            out.append(f'<div style="{style}{clip}">{html.escape(text) if text else ""}')
            for c in node.get('children', []):
                draw(c, prefix, rep, row)
            if kind == 'dynamic-panel':
                current = self.rt.panels[name]['current']
                for s in node['states']:
                    if current in (s['id'], s['name']):
                        draw(s['root'], f"{path}/{s['id']}/", rep, row)
                        break
            if kind == 'repeater':
                for i, _ in enumerate(self.rt.visible_rows(name)):
                    out.append(f'<div style="left:0;top:{i * (node["rowHeight"] + node.get("rowGap", 0))}px;width:{node["w"]}px;height:{node["rowHeight"]}px">')
                    draw(node['template'], f'{path}/item/', name, i)
                    out.append('</div>')
            out.append('</div>')

        draw(page['root'], f"{page['id']}/", None, 0)
        head = f'<!doctype html><meta charset="utf-8"><style>*{{box-sizing:border-box;margin:0}}body{{width:{W}px;height:{H}px;overflow:hidden;font-family:"Microsoft YaHei","PingFang SC",sans-serif;background:#fff}}div,img,i{{position:absolute;font-style:normal}}</style>'
        return {'w': W, 'h': H, 'html': head + ''.join(out)}
