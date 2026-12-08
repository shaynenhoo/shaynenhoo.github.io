"""Check the generated site as a Pages project, without fetching external URLs."""

from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import quote, unquote, urljoin, urlsplit

DIST = Path(__file__).resolve().parents[2] / "cmf-library" / "dist"
# A non-root prefix catches links that accidentally point outside the project.
BASE = "https://example.invalid/project/"
PREFIX = urlsplit(BASE).path


class Page(HTMLParser):
    def __init__(self, file):
        super().__init__()
        self.file = file.relative_to(DIST)
        self.url = urljoin(BASE, quote(self.file.as_posix()))
        self.errors = []

    def handle_starttag(self, tag, attrs):
        for name, value in attrs:
            if name not in ("src", "href") or not value or value.startswith("#"):
                continue
            link = urlsplit(value)
            if link.scheme or link.netloc:
                continue
            target = unquote(urlsplit(urljoin(self.url, value)).path)
            if target.startswith(PREFIX):
                file = DIST / target[len(PREFIX):]
                if file.is_dir():
                    file = file / "index.html"
                if DIST in file.resolve().parents and file.is_file():
                    continue
            self.errors.append(f"{self.file}:{self.getpos()[0]} 找不到站内资源 {value}")


pages = sorted(DIST.rglob("*.html"))
if not (DIST / "index.html").is_file():
    raise SystemExit("缺少网站首页，请先运行 build.command")
errors = []
for file in pages:
    page = Page(file)
    page.feed(file.read_text(encoding="utf-8"))
    page.close()
    errors.extend(page.errors)
if errors:
    raise SystemExit("\n".join(errors))
print(f"已检查 {len(pages)} 个 HTML 页面的站内链接和资源路径。")
