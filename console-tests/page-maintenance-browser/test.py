"""Run from repository root with a local Vite server and Playwright Chromium installed.
See docs/PAGE-MAINTENANCE-V1.md. Uses mock data only; no production access."""
import os
from playwright.sync_api import sync_playwright, expect
BASE=os.getenv("TEST_BASE","http://127.0.0.1:5179")+"/console-tests/page-maintenance-browser/"
with sync_playwright() as p:
    for width,height in [(1440,900),(390,844)]:
        for theme in ["light","dark"]:
            browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None,args=["--no-sandbox","--disable-dev-shm-usage"])
            page=browser.new_page(viewport={"width":width,"height":height})
            page.route("https://fonts.googleapis.com/**",lambda r:r.abort())
            page.route("https://fonts.gstatic.com/**",lambda r:r.abort())
            page.goto(BASE+"admin.html?"+theme)
            expect(page.get_by_role("heading",name="Page maintenance")).to_be_visible()
            page.get_by_role("button",name="Smart Sheets Maintenance off").click()
            page.get_by_role("switch").check()
            page.get_by_label("Student message (optional)").fill("Sheets upgrade in progress.")
            page.get_by_label("Estimated recovery (optional, IST)").fill("2026-12-25T12:00")
            page.get_by_label("Reason for audit log").fill("Test page maintenance")
            page.get_by_role("button",name="Save maintenance").click()
            expect(page.get_by_role("status")).to_have_text("Smart Sheets is now paused.")
            expect(page.get_by_role("button",name="Smart Sheets Maintenance on")).to_be_visible()
            assert page.evaluate("window.lastSave.eta")=="2026-12-25T06:30:00.000Z"
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            page.get_by_role("switch").uncheck()
            page.get_by_label("Reason for audit log").fill("Upgrade complete")
            page.get_by_role("button",name="Save availability").click()
            expect(page.get_by_role("status")).to_have_text("Smart Sheets maintenance is off.")
            state={"sheets":{"enabled":True,"message":"Sheets upgrade in progress.","eta":"2026-12-25T06:30:00Z"},"syncmate":{"enabled":True,"message":"","eta":None}}
            def status(route):
                route.fulfill(json={"maintenance":False,"revision":0,"smart_revision":True,"leaderboard":True,"public_profiles":True,"notifications":False,"rewind":False,"pageMaintenance":state},headers={"Access-Control-Allow-Origin":"*"})
            page.route("**/rest/v1/rpc/cs_site_controls",status)
            page.route("**/rest/v1/rpc/cs_active_banners",lambda r:r.fulfill(json=[],headers={"Access-Control-Allow-Origin":"*"}))
            page.goto(BASE+"student.html?"+theme)
            expect(page.get_by_role("heading",name="Smart Sheets is under maintenance")).to_be_visible()
            expect(page.get_by_text("Sheets upgrade in progress.")).to_be_visible()
            expect(page.get_by_text("IST",exact=False).first).to_be_visible()
            expect(page.get_by_role("button",name="Open SyncMate")).to_have_count(0)
            assert page.evaluate("!window.mounts")
            assert page.evaluate("document.documentElement.scrollWidth <= innerWidth")
            state["sheets"]["enabled"]=False
            page.get_by_role("button",name="Check again").click()
            expect(page.get_by_role("heading",name="Live content: Smart Sheets")).to_be_visible()
            state["sheets"]["enabled"]=True
            # Simulate visibility polling event; live component must be removed.
            page.evaluate("document.dispatchEvent(new Event('visibilitychange'))")
            expect(page.get_by_role("heading",name="Smart Sheets is under maintenance")).to_be_visible()
            assert page.evaluate("window.unmounts")>=1
            page.get_by_role("button",name="Back to available page").click()
            expect(page.get_by_role("heading",name="Live content: Dashboard")).to_be_visible()
            browser.close()
            print(f"PASS {width}×{height} {theme}: admin save/restore/IST, student guard, refresh/reopen/live pause, chatbot hidden, healthy navigation, no horizontal overflow")
