"""Build a portable, offline page from the game and model editor sources."""
from pathlib import Path
import base64
project = Path(__file__).resolve().parent.parent
html = (project / "source/index.template.html").read_text()
css = (project / "style.css").read_text().removeprefix('@charset "UTF-8";\n')
assert "</style" not in css.lower()
html = html.replace('<link rel="stylesheet" href="style.css">', f'<style>\n{css}\n</style>')
icon = base64.b64encode((project / "assets/favicon.svg").read_bytes()).decode("ascii")
html = html.replace('href="assets/favicon.svg"', f'href="data:image/svg+xml;base64,{icon}"')
scripts = []
for name in ['symptoms.js', 'model-config.js', 'dynamics.js', 'field-visual.js', 'builder.js', 'game.js']:
    reference = f'  <script defer src="{name}"></script>\n'
    assert html.count(reference) == 1, f'Missing or duplicated script: {name}'
    html = html.replace(reference, '')
    source = (project / name).read_text()
    assert "</script" not in source.lower()
    scripts.append(f'<script>\n{source}\n</script>')
html = html.replace('href="index.html"', 'href="#page-title"')
html = html.replace('</body>', '\n'.join(scripts) + '\n</body>')
output = project / "index.html"
output.write_text(html, encoding="utf-8")
print(f'Self-contained game and model builder rebuilt ({output.stat().st_size:,} bytes).')
