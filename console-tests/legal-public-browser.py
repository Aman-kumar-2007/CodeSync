"""Production-preview checks. Use dummy Supabase config for optional mocked login tests."""
import base64
import json
import os
import time
from pathlib import Path
from playwright.sync_api import sync_playwright, expect

base = os.getenv("TEST_BASE", "http://127.0.0.1:5189").rstrip("/")
verification = "googlef54718d1078661ae.html"
repo = Path(__file__).resolve().parents[1]

creator_url = "https://www.linkedin.com/in/aman-kumar-2a37ba278/"

def credit(page):
    link = page.locator("[data-creator-credit]:visible a")
    expect(link).to_have_count(1)
    expect(link).to_have_text("Aman Kumar")
    expect(link).to_have_attribute("href", creator_url)
    expect(link).to_have_attribute("target", "_blank")
    expect(link).to_have_attribute("rel", "noopener noreferrer")
    expect(link).to_have_css("font-weight", "700")
    expect(link.locator("..")).to_contain_text("Made by")
    link.scroll_into_view_if_needed()
    expect(link).to_be_visible()
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")
    return link

def legal(page, title, back="Back", href="/"):
    expect(page.get_by_role("heading", level=1)).to_have_text(title)
    expect(page.get_by_role("link", name=back, exact=True)).to_have_attribute("href", href)
    assert page.locator("header, nav").count() == 0
    expect(page.locator("footer")).to_have_count(1)
    expect(page.locator("footer a")).to_have_count(1)
    credit(page)
    assert page.get_by_role("link", name="Sign in", exact=True).count() == 0
    assert page.get_by_role("button", name="Sign in", exact=True).count() == 0
    expect(page.locator("body")).to_have_css("font-family", "Quicksand, sans-serif")
    assert page.evaluate("document.documentElement.scrollWidth<=innerWidth")

def test_public(browser):
    for width in (1440, 390):
        for theme in ("light", "dark"):
            ctx = browser.new_context(viewport={"width": width, "height": 900})
            ctx.add_init_script(f"localStorage.setItem('codesync-theme', '{theme}')")
            page = ctx.new_page()
            errors, external = [], []
            page.on("pageerror", lambda e: errors.append(str(e)))
            def route(r):
                if r.request.url.startswith(base + "/"):
                    r.continue_()
                else:
                    external.append(r.request.url)
                    r.abort()
            page.route("**/*", route)
            assert page.goto(base + "/privacy-policy").status == 200
            legal(page, "Privacy Policy")
            expect(page.locator("html")).to_have_attribute("data-theme", theme)
            # Intercept the first new-tab request at context level; no LinkedIn traffic.
            ctx.route(creator_url, lambda r: r.fulfill(body="LinkedIn test"))
            with page.expect_popup() as popup:
                credit(page).click()
            linked = popup.value
            linked.wait_for_load_state()
            assert linked.url == creator_url
            assert linked.evaluate("window.opener === null")
            linked.close()
            expect(page.locator("#google-signin")).to_contain_text("userinfo.email")
            expect(page.locator("#calendar")).to_contain_text("calendar.app.created")
            expect(page.locator("#ai")).to_contain_text("unpaid tier")
            expect(page.locator("#retention")).to_contain_text("account deletion")
            assert page.locator("#retention a[href^='mailto:']").count() == 1
            page.locator("article a[href='/terms']").click()
            legal(page, "Terms of Service")
            assert page.goto(base + "/privacy-policy/#ai").status == 200
            legal(page, "Privacy Policy")
            assert page.evaluate("location.hash") == "#ai"
            assert page.goto(base + "/terms/?from=admin-login").status == 200
            legal(page, "Terms of Service", "Back", "/login?mode=admin")
            page.locator("article a[href^='/privacy-policy']").click()
            legal(page, "Privacy Policy", "Back", "/login?mode=admin")
            for hint in ("https://example.invalid", "//example.invalid", "constructor", "__proto__"):
                page.goto(base + "/terms?from=" + hint)
                legal(page, "Terms of Service")
            for path in ("/welcome", "/welcome/"):
                resp = ctx.request.get(base + path, max_redirects=0)
                assert resp.status == 302 and resp.headers["location"] == "/"
            assert not any("supabase" in u or "onrender.com" in u for u in external), external
            assert not errors, errors
            ctx.close()
            print(f"PASS {width}px {theme}: direct legal routes, no navigation header, contextual Back, unsafe hints rejected, no auth/backend requests")
    resp = browser.new_context().request.get(base + "/" + verification)
    assert resp.status == 200
    assert resp.body() == (repo / "public" / verification).read_bytes()
    print("PASS Google verification file byte-for-byte")

uid = "10000000-0000-4000-8000-000000000005"
user = {"id": uid, "aud": "authenticated", "role": "authenticated", "email": "test@example.invalid",
        "app_metadata": {}, "user_metadata": {"full_name": "Test Student"}, "created_at": "2026-01-01T00:00:00Z"}
def encoded(obj):
    return base64.urlsafe_b64encode(json.dumps(obj).encode()).decode().rstrip("=")
exp = int(time.time()) + 3600
token = encoded({"alg":"HS256","typ":"JWT"}) + "." + encoded({"sub":uid,"exp":exp,"role":"authenticated","aal":"aal1"}) + ".test"
session = {"access_token": token, "refresh_token":"test-refresh", "expires_at":exp,
           "expires_in":3600, "token_type":"bearer", "user":user}
key = "sb-codesync-test-auth-token"
def intercept(r, authenticated=False, maintenance=False):
    url = r.request.url
    if url.startswith(base + "/"):
        return r.continue_()
    headers = {"access-control-allow-origin": "*", "access-control-allow-headers": "*", "access-control-allow-methods":"GET,POST,OPTIONS"}
    def reply(data):
        return r.fulfill(json=data, headers=headers)
    if r.request.method == "OPTIONS":
        return r.fulfill(status=204, headers=headers)
    if "codesync-test.supabase.co" in url:
        if "/rpc/cs_site_controls" in url:
            return reply({"maintenance":maintenance,"message":"Maintenance testing","registration":True,"preview":[],"previewUid":uid if authenticated else None,"pageMaintenance":{},"notifications":False,"achievements":False,"feedback":False})
        if "/rpc/cs_my_login_role" in url:
            return reply("student" if authenticated else "invalid")
        if "/rest/v1/users" in url:
            return reply({"id":uid,"profile_setup_completed":True,"username":"test"})
        if "/rest/v1/student_profiles" in url:
            return reply([{"full_name":"Test Student","college":"Test College","degree":"B.Tech","branch":"CSE","academic_year":2,"graduation_year":2028,"bio":""}])
        if "/auth/v1/user" in url:
            return reply(user)
        return reply([])
    if "codesync-su2x.onrender.com" in url:
        if "/api/verification/activity" in url:
            return reply({"success":True,"data":[]})
        if "/api/students/" in url:
            return reply({"profile":{"userId":"public-test","name":"Public Student","username":"public-test"},"platforms":{},"activity":[],"ranking":{},"streak":{},"social":{}})
        return reply({"success":True,"data":{"profile":{"userId":uid,"name":"Test Student","username":"test"},"platforms":{},"activity":[],"topics":[]}})
    return r.abort()

def test_login(browser, theme):
    for width in (1440,390):
        for maintenance in (False,True):
            ctx = browser.new_context(viewport={"width":width,"height":900})
            ctx.add_init_script(f"localStorage.setItem('codesync-theme', '{theme}')")
            page = ctx.new_page()
            errors = []
            page.on("pageerror", lambda e: errors.append(str(e)))
            page.route("**/*", lambda r: intercept(r,maintenance=maintenance))
            page.goto(base + "/login")
            if maintenance:
                expect(page.get_by_role("heading", name="CodeSync maintenance")).to_be_visible()
            else:
                expect(page.get_by_role("button", name="Continue with Google")).to_be_visible()
                credit(page)
            assert page.get_by_role("link", name="About CodeSync", exact=True).count() == 0
            page.get_by_role("link", name="Privacy Policy", exact=True).click()
            legal(page, "Privacy Policy", "Back", "/login")
            page.get_by_role("link", name="Back", exact=True).click()
            expect(page.get_by_role("link", name="Terms of Service", exact=True)).to_be_visible()
            assert not errors, errors
            ctx.close()
            print(f"PASS {width}px {theme} anonymous login / legal / Back; maintenance={maintenance}")
        ctx = browser.new_context(viewport={"width":width,"height":900})
        ctx.add_init_script(f"localStorage.setItem('codesync-theme', '{theme}')")
        page = ctx.new_page()
        errors = []
        page.on("pageerror", lambda e: errors.append(str(e)))
        page.route("**/*", lambda r: intercept(r,authenticated=True))
        page.goto(base + "/privacy-policy")
        legal(page,"Privacy Policy")
        page.evaluate("([key,session]) => localStorage.setItem(key,JSON.stringify(session))", [key,session])
        page.goto(base + "/")
        credit(page)
        # Settings and public profile should render a single credit, not the dashboard footer.
        page.goto(base + "/student/public-test")
        expect(page.get_by_role("button", name="Back to Leaderboard")).to_be_visible(timeout=20000)
        credit(page)
        page.goto(base + "/settings")
        expect(page.get_by_role("heading", name="About CodeSync")).to_be_visible(timeout=20000)
        credit(page)
        expect(page.locator("a[href='/privacy-policy?from=settings']")).to_be_visible(timeout=20000)
        page.locator("a[href='/privacy-policy?from=settings']").click()
        legal(page,"Privacy Policy","Back to Settings","/settings")
        page.locator("article a[href='/terms?from=settings']").click()
        legal(page,"Terms of Service","Back to Settings","/settings")
        page.get_by_role("link",name="Back to Settings").click()
        expect(page.locator("a[href='/privacy-policy?from=settings']")).to_be_visible(timeout=20000)
        credit(page)
        assert page.evaluate("(key)=>JSON.parse(localStorage.getItem(key)).access_token", key) == token
        assert not errors, errors
        ctx.close()
        print(f"PASS {width}px {theme} authenticated Dashboard / Public Profile / Settings / Privacy / Terms / Back; creator credit and session retained")

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/usr/bin/chromium"), args=["--no-sandbox","--disable-dev-shm-usage"])
    if os.getenv("LEGAL_TEST_SKIP_PUBLIC") != "1":
        test_public(browser)
    if os.getenv("LEGAL_TEST_LOGIN") == "1":
        for theme in ("light", "dark"):
            test_login(browser, theme)
    browser.close()
