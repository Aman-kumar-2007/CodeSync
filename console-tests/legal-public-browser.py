"""Public pages must work from a production preview without Supabase config."""
import os
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv("TEST_BASE", "http://127.0.0.1:5189").rstrip("/")
verification = "googlef54718d1078661ae.html"
repo = Path(__file__).resolve().parents[1]

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH", "/usr/bin/chromium"), args=["--no-sandbox", "--disable-dev-shm-usage"])
    for width in (1440, 390):
        for theme in ("light", "dark"):
            ctx = browser.new_context(viewport={"width": width, "height": 900})
            ctx.add_init_script(f"localStorage.setItem('codesync-theme', '{theme}')")
            page = ctx.new_page()
            errors, external, requests = [], [], []
            page.on("pageerror", lambda e: errors.append(str(e)))
            def route(r):
                if r.request.url.startswith(base + "/"):
                    requests.append(r.request.url)
                    r.continue_()
                else:
                    external.append(r.request.url)
                    r.abort()
            page.route("**/*", route)
            response = page.goto(base + "/welcome")
            assert response.status == 200
            expect(page.get_by_role("heading", level=1)).to_contain_text("Your coding journey")
            expect(page.get_by_role("heading", name="How Google access works")).to_be_visible()
            assert page.locator("header a[href='/login']").count() == 1
            expect(page.locator("html")).to_have_attribute("data-theme", theme)
            expect(page.locator("body")).to_have_css("font-family", "Quicksand, sans-serif")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.locator("header a[href='/privacy-policy']").click()
            expect(page.get_by_role("heading", level=1)).to_have_text("Privacy Policy")
            expect(page.locator("#google-signin")).to_contain_text("userinfo.email")
            expect(page.locator("#calendar")).to_contain_text("calendar.app.created")
            expect(page.locator("#ai")).to_contain_text("unpaid tier")
            expect(page.locator("#retention")).to_contain_text("account deletion")
            assert page.locator("#retention a[href^='mailto:']").count() == 1
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            page.locator("nav[aria-label='On this page'] a[href='#calendar']").click()
            assert page.evaluate("location.hash") == "#calendar"
            page.locator("header a[href='/terms']").click()
            expect(page.get_by_role("heading", level=1)).to_have_text("Terms of Service")
            assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
            for path,title in (("/privacy-policy/#ai","Privacy Policy"),("/terms/","Terms of Service"),("/welcome/","Your coding journey")):
                assert page.goto(base+path).status == 200
                expect(page.get_by_role("heading",level=1)).to_contain_text(title)
            assert not any("supabase" in u or "onrender.com" in u for u in external+requests), external+requests
            assert not errors, errors
            ctx.close()
            print(f"PASS {width}px {theme}: public navigation, direct routes, typography, content, no auth/backend requests")
    resp = browser.new_context().request.get(base + "/" + verification)
    assert resp.status == 200
    assert resp.body() == (repo / "public" / verification).read_bytes()
    print("PASS Google Search Console HTML verification file byte-for-byte")
    if os.getenv("LEGAL_TEST_LOGIN") == "1":
        for width in (1440, 390):
            for maintenance in (False, True):
                ctx = browser.new_context(viewport={"width": width, "height": 900})
                page = ctx.new_page()
                errors = []
                page.on("pageerror", lambda e: errors.append(str(e)))
                def mock(r):
                    url = r.request.url
                    if url.startswith(base + "/"):
                        return r.continue_()
                    if "codesync-test.supabase.co/rest/v1/rpc/cs_site_controls" in url:
                        return r.fulfill(json={"maintenance": maintenance, "message": "Maintenance testing", "registration": True, "preview": [], "previewUid": None, "pageMaintenance": {}}, headers={"access-control-allow-origin": "*", "access-control-allow-headers": "*"})
                    return r.abort()
                page.route("**/*", mock)
                page.goto(base + "/login")
                if maintenance:
                    expect(page.get_by_role("heading", name="CodeSync maintenance")).to_be_visible()
                else:
                    expect(page.get_by_role("button", name="Continue with Google")).to_be_visible()
                expect(page.get_by_role("link", name="Privacy Policy", exact=True)).to_be_visible()
                expect(page.get_by_role("link", name="Terms of Service", exact=True)).to_be_visible()
                page.get_by_role("link", name="About CodeSync", exact=True).click()
                expect(page.get_by_role("heading", level=1)).to_contain_text("Your coding journey")
                assert not errors, errors
                ctx.close()
                print(f"PASS {width}px login and public links, global maintenance={maintenance}")
    browser.close()
