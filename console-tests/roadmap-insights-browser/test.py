"""Responsive browser regression with mocked data; no production accounts."""
import os
from playwright.sync_api import sync_playwright, expect
base=os.getenv("TEST_BASE","http://127.0.0.1:5179")+"/console-tests/roadmap-insights-browser/"
with sync_playwright() as p:
    browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or "/usr/bin/chromium",args=["--no-sandbox","--disable-dev-shm-usage"])
    for w,h in [(1440,900),(390,844)]:
        for theme in ["light","dark"]:
            page=browser.new_page(viewport={"width":w,"height":h})
            errors=[]
            page.on("pageerror",lambda e:errors.append(str(e)))
            page.route("https://fonts.googleapis.com/**",lambda r:r.abort())
            page.goto(base+"?"+theme)
            expect(page.get_by_text("26 matching",exact=True)).to_be_visible()
            expect(page.get_by_text("26 / 35",exact=True)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.get_by_role("button",name="Next page").click()
            expect(page.get_by_text("Page 2 of 2")).to_be_visible()
            expect(page.locator(".ri-entry")).to_have_count(6)
            page.get_by_label("Roadmap track").select_option("custom")
            expect(page.get_by_text("1 matching",exact=True)).to_be_visible()
            expect(page.get_by_text("26 / 35",exact=True)).to_be_visible()
            page.get_by_label("Roadmap progress").select_option("completed")
            expect(page.get_by_text("No matching roadmaps",exact=True)).to_be_visible()
            page.get_by_role("button",name="Clear filters").click()
            page.get_by_label("Search roadmaps").fill("spring boot")
            expect(page.get_by_text("1 matching",exact=True)).to_be_visible()
            page.get_by_role("button",name="View roadmap Spring Boot for Backend Development").click()
            expect(page.get_by_role("dialog")).to_be_visible()
            expect(page.get_by_text("Dependency injection",exact=True)).to_be_visible()
            expect(page.get_by_text("Recorded completion activity",exact=True)).to_be_visible()
            assert page.evaluate("document.querySelector('dialog').scrollWidth<=document.querySelector('dialog').clientWidth+2")
            page.keyboard.press("Escape")
            expect(page.get_by_role("dialog")).to_have_count(0)
            page.get_by_role("button",name="Refresh",exact=True).click()
            expect(page.get_by_text("1 matching",exact=True)).to_be_visible()
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            assert not errors, errors
            print(f"PASS {w}x{h} {theme}: filters, pagination, overview, detail, refresh, no overflow",flush=True)
            page.close()
    browser.close()
