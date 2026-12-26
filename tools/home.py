"""Rebuild the long scroll on the home page from the other pages, so the same words never have to be edited twice.

Run it from the top of the repo after changing any chapter: python3 tools/home.py
Everything between the "chapters" and "bill" markers in index.html is replaced. "How it works" stays on its own page.
"""
import re

def read(p): return open(p, encoding="utf-8").read()

def section(page, id):
    m = re.search(r'  <section class="[^"]*" id="%s".*?\n  </section>\n' % id, read(f"{page}/index.html"), re.S)
    if not m: raise SystemExit(f"No section called {id} in {page}/")
    # Links between pages become jumps down this one
    jump = {"power": "#sources", "market": "#price", "cables": "#seas", "map": "#lines"}
    s = re.sub(r'href="\.\./(\w+)/(#\w+)?" data-go="\w+"(?: data-at="#\w+")?', lambda q: f'href="{q[2] or jump[q[1]]}"', m[0])
    if "../" in s: raise SystemExit(f"A link in {id} still points off the page")
    return s

# Page, section, heading here, and the line that leads on to the next chapter
CHAPTERS = [
    ("power", "demchart", "How much power does Britain need?", "hand1"),
    ("power", "sources", "Where is it coming from?", "hand2"),
    ("market", "price", "What does that do to the price?", "hand3"),
    ("cables", "seas", "Which way does power cross the sea?", "hand4"),
    ("map", "lines", "Can power get to where it's needed?", "handM"),
    ("market", "pay", "What does the control room have to fix?", "hand5"),
]
def chapter(n, page, id, title, hand):
    s = re.sub(r'(<h2 [^>]*>).*?</h2>', lambda m: f'{m[1]}<span class="no">{n}</span>{title}</h2>', section(page, id), count=1)
    s = re.sub(r'    <p class="hand".*?</p>\n', "", s)
    return s.replace("\n  </section>\n", f'\n    <p class="hand" id="{hand}"></p>\n  </section>\n')

def fill(html, mark, body):
    a, b = f"<!-- {mark} -->\n", f"  <!-- /{mark} -->"
    i, j = html.index(a) + len(a), html.index(b)
    return html[:i] + body + html[j:]

html = read("index.html")
html = fill(html, "chapters", "\n".join(chapter(n, *c) for n, c in enumerate(CHAPTERS, 1)) + "\n")
html = fill(html, "bill", "\n".join(section("bill", i) for i in ("money", "today", "who", "names")))
open("index.html", "w", encoding="utf-8").write(html)
