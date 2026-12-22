"""Render BotArena screenshots from its real ?shot= states, then playtest:
step/play the arena duel, scrub the replay, run league + compare, and
export/import a duel log. Viewport 1280x720 (gate: long side <=1280,
short side >=480, each file <=256 KiB)."""
import functools
import http.server
import pathlib
import threading

from playwright.sync_api import sync_playwright

ROOT = pathlib.Path(__file__).parent
SHOTS = [
    ("1-arena.jpg", "arena"),
    ("2-replay.jpg", "replay"),
    ("3-leaderboard.jpg", "league"),
    ("4-compare.jpg", "compare"),
]
handler = functools.partial(http.server.SimpleHTTPRequestHandler, directory=str(ROOT / "game"))
server = http.server.ThreadingHTTPServer(("127.0.0.1", 0), handler)
threading.Thread(target=server.serve_forever, daemon=True).start()
BASE = f"http://127.0.0.1:{server.server_address[1]}"

with sync_playwright() as pw:
    browser = pw.chromium.launch()
    page = browser.new_page(viewport={"width": 1280, "height": 720})
    errors = []
    page.on("pageerror", lambda e: errors.append(str(e)))
    for name, shot in SHOTS:
        page.goto(f"{BASE}/index.html?shot={shot}")
        page.wait_for_timeout(700)
        page.screenshot(path=str(ROOT / "screenshots" / name), type="jpeg", quality=86)
        print(name, (ROOT / "screenshots" / name).stat().st_size)

    # Playtest the real controls.
    page.goto(f"{BASE}/index.html")
    page.wait_for_timeout(500)
    print("start step", page.evaluate("() => __botarena.step"))
    page.click("#btnStep"); page.click("#btnStep"); page.click("#btnBack")
    print("after step/step/back", page.evaluate("() => __botarena.step"))
    page.click("#btnPlay")
    page.wait_for_timeout(2600)
    page.click("#btnPlay")  # pause
    print("after play+pause", page.evaluate("() => __botarena.step"))
    page.select_option("#selA", "sniper")
    page.fill("#seed", "dock-7")
    page.click("#btnNew")
    print("new duel", page.evaluate("() => [__botarena.duel.botA, __botarena.duel.seed, __botarena.step]"))
    page.click("nav button[data-screen='replay']")
    page.eval_on_selector("#repSlider", "el => { el.value = 45; el.dispatchEvent(new Event('input')); }")
    print("replay label", page.inner_text("#repLabel"))
    page.click("nav button[data-screen='league']")
    page.click("#btnLeague")
    print("league rows", page.eval_on_selector_all("#leagueOut tr", "els => els.length"))
    page.click("nav button[data-screen='compare']")
    page.click("#btnCompare")
    print("compare head", page.inner_text("#compareOut h2"))
    page.click("nav button[data-screen='dev']")
    page.click("#btnDeterminism")
    print("determinism", page.inner_text("#determinismOut"))
    page.click("#btnExport")
    page.click("#btnImport")
    page.wait_for_timeout(400)
    print("import", page.inner_text("#importOut"))
    print("pageerrors", errors)
    browser.close()
