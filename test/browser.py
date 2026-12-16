"""Optional offline UI regression test. Requires Python Playwright and Chromium."""
import json
import os
from pathlib import Path
from tempfile import TemporaryDirectory

from playwright.sync_api import sync_playwright

ROOT = Path(__file__).resolve().parents[1]


def check_ui(browser, width, folder):
    page = browser.new_page(viewport={"width": width, "height": 850})
    page.set_default_timeout(5000)
    errors, remote = [], []
    page.on("pageerror", lambda error: errors.append(str(error)))
    page.on("request", lambda r: remote.append(r.url) if r.url.startswith("http") else None)
    page.goto((ROOT / "dist" / "CellSweep.html").as_uri())
    page.click("#example")
    assert page.locator("#reviews").inner_text() == "1"
    assert page.is_disabled("#download")
    assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
    assert "DEMO_VALUE_ONLY" not in page.locator("body").inner_text()
    if os.getenv("SCREENSHOT_DIR"):
        page.screenshot(path=str(Path(os.environ["SCREENSHOT_DIR"]) / f"{width}.png"), full_page=True)
    with page.expect_download() as event:
        page.click("#report")
    report = Path(folder) / "report.json"
    event.value.save_as(report)
    assert "DEMO_VALUE_ONLY" not in report.read_text()
    assert json.loads(report.read_text())["review"] == 1
    page.click("#issues > button")
    assert page.is_enabled("#download")
    with page.expect_download() as event:
        page.click("#download")
    clean = Path(folder) / "clean.ipynb"
    event.value.save_as(clean)
    data = json.loads(clean.read_text())
    assert data["cells"][1]["outputs"] == []
    assert "os.environ" in "".join(data["cells"][2]["source"])
    page.set_input_files("#file", clean)
    page.wait_for_function("document.querySelector('#filename').textContent === 'clean.ipynb'")
    assert page.inner_text("#reviews") == "0"
    page.set_input_files("#file", ROOT / "examples" / "demo.ipynb")
    page.click("#issues .item button")
    page.fill("#source", "import os\napi_key = os.getenv('API_KEY')")
    page.click("#save")
    assert page.is_enabled("#download")
    page.set_input_files("#file", {"name": "bad.ipynb", "mimeType": "application/json", "buffer": b"{"})
    page.wait_for_selector("#message:not(:empty)")
    assert page.is_hidden("#result")
    assert not errors and not remote, (errors, remote)
    page.close()
    print(f"Passed at {width}px")


if __name__ == "__main__":
    with sync_playwright() as p, TemporaryDirectory() as folder:
        browser = p.chromium.launch(executable_path=os.getenv("CHROME_BIN"))
        for width in (390, 1280):
            check_ui(browser, width, folder)
        browser.close()
