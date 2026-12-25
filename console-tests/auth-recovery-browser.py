"""Local Chromium regression; all auth and API responses are mocked."""
import base64, json, os, time
from urllib.parse import urlparse, parse_qs
from playwright.sync_api import sync_playwright, expect

BASE=os.getenv("TEST_BASE","http://127.0.0.1:5186")
KEY="sb-sample-auth-token"
STAGE="codesync-admin-auth-v1"
UID="10000000-0000-4000-8000-000000000001"
def token(expires):
    def enc(x): return base64.urlsafe_b64encode(json.dumps(x).encode()).decode().rstrip("=")
    return enc({"alg":"HS256","typ":"JWT"})+"."+enc({"sub":UID,"exp":expires,"role":"authenticated","aal":"aal1","session_id":"fake"})+".fake"
def auth_data(expired=False):
    expires=int(time.time())+(-900 if expired else 3600)
    return {"access_token":token(expires),"refresh_token":"mock-refresh","token_type":"bearer","expires_in":3600,"expires_at":expires,
            "user":{"id":UID,"aud":"authenticated","role":"authenticated","email":"test@example.test","app_metadata":{},"user_metadata":{},"created_at":"2026-01-01T00:00:00Z"}}

with sync_playwright() as pw:
    browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/tmp/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
    def fixture(width, role="student", intent=None, expired=False, theme="light"):
        page=browser.new_page(viewport={"width":width,"height":900 if width>500 else 844})
        calls=[]
        page.route("https://fonts.googleapis.com/**",lambda r:r.abort())
        def api(route):
            u=urlparse(route.request.url); path=u.path
            if route.request.method=="OPTIONS":
                route.fulfill(status=204,headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"});return
            body={};status=200
            if path=="/auth/v1/token":
                kind=parse_qs(u.query).get("grant_type",[""])[0];calls.append(kind)
                if kind=="refresh_token":
                    status=400;body={"code":"refresh_token_not_found","msg":"Invalid Refresh Token: Refresh Token Not Found"}
                else: body=auth_data()
            elif path=="/auth/v1/user": body=auth_data()["user"]
            elif path=="/auth/v1/logout": status=204
            elif path.endswith("/cs_my_login_role"): body=role
            elif "cs_site_controls" in path:
                body={"maintenance":False,"registration":True,"feedback":False,"pageMaintenance":{},"preview":[]}
            elif path.endswith("/users"): body={"profile_setup_completed":False}
            elif path.endswith("/student_profiles"): body=None
            elif path.endswith("/cs_my_student_access"): body=True
            else: body=[]
            route.fulfill(status=status,body="" if status==204 else json.dumps(body),headers={"content-type":"application/json","access-control-allow-origin":"*"})
        page.route("https://sample.supabase.co/**",api)
        page.route("https://example.test/**",lambda r:r.fulfill(json={"data":True},headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"}))
        initial={"theme":theme,"intent":intent,"session":auth_data(True) if expired else None,"key":KEY,"stage":STAGE}
        # Seed once, so navigation after exchange cannot reinsert an intent or expired session.
        page.add_init_script("""(function(v){if(sessionStorage.getItem('test-seeded'))return;sessionStorage.setItem('test-seeded','1');localStorage.setItem('codesync-theme',v.theme);localStorage.setItem('unrelated-test','keep');if(v.intent){sessionStorage.setItem('codesync-login-intent-v1',v.intent);sessionStorage.setItem(v.stage+'-code-verifier',JSON.stringify('test-PKCE-verifier'));}if(v.session)localStorage.setItem(v.key,JSON.stringify(v.session));})(%s)"""%json.dumps(initial))
        return page,calls
    for width in [1440,390]:
        for theme in ["light","dark"]:
            page,calls=fixture(width,role="admin",intent="student-google",theme=theme)
            page.goto(BASE+"/?code=mock-code")
            expect(page.get_by_role("alert").filter(has_text="This is a staff account")).to_be_visible(timeout=20000)
            assert "code=" not in page.url and calls.count("pkce")==1
            notice=page.get_by_role("alert").filter(has_text="This is a staff account")
            assert "text-red-800" in notice.get_attribute("class")
            notice.get_by_role("link",name="Go to Admin Login").click()
            expect(page.get_by_text("Authorized staff only.",exact=False)).to_be_visible()
            assert "text-red-800" in page.get_by_text("Authorized staff only.",exact=False).locator("..").get_attribute("class")
            assert page.locator("body").evaluate("(b)=>b.scrollWidth<=b.clientWidth+2")
            assert page.evaluate("localStorage.getItem('unrelated-test')")=="keep"
            page.close()
            print("PASS",width,theme,"fallback callback, wrong role, red notices, correct mode",flush=True)
    page,calls=fixture(1440,intent="student-google")
    page.goto(BASE+"/?code=mock-code")
    expect(page.get_by_text("Complete your profile",exact=False)).to_be_visible(timeout=20000)
    assert calls.count("pkce")==1 and "code=" not in page.url
    page.close()
    print("PASS fallback callback reaches new student onboarding",flush=True)
    page,calls=fixture(1440)
    page.goto(BASE+"/?code=orphan")
    expect(page.get_by_role("button",name="Retry Google Login")).to_be_visible(timeout=20000)
    assert "code=" not in page.url and "pkce" not in calls
    page.close()
    print("PASS orphan code removed without exchange",flush=True)
    page,calls=fixture(1440,expired=True,theme="dark")
    page.goto(BASE+"/")
    expect(page.get_by_role("button",name="Continue with Google")).to_be_visible(timeout=20000)
    assert "refresh_token" in calls
    assert page.evaluate("localStorage.getItem('unrelated-test')")=="keep"
    assert page.evaluate("localStorage.getItem('codesync-theme')")=="dark"
    assert page.evaluate("localStorage.getItem("+json.dumps(KEY)+")") is None
    page.close()
    print("PASS expired persisted student session recovers; preferences intact",flush=True)
    page,calls=fixture(1440,role="student",intent="admin-google")
    page.goto(BASE+"/auth/callback?code=mock-code")
    expect(page.get_by_role("alert").filter(has_text="does not have active admin access")).to_be_visible(timeout=20000)
    assert calls.count("pkce")==1 and "code=" not in page.url
    expect(page.get_by_role("link",name="Go to Student Login")).to_be_visible()
    page.close()
    print("PASS student blocked from admin; explicit correct mode link",flush=True)
    page,calls=fixture(1440,role="admin",intent="admin-google")
    page.goto(BASE+"/auth/callback?code=mock-code")
    expect(page.get_by_text("MFA is mandatory.",exact=False)).to_be_visible(timeout=20000)
    assert calls.count("pkce")==1 and "code=" not in page.url
    assert "/admin" in page.url
    page.close()
    print("PASS admin callback still requires MFA enrollment",flush=True)
    page,calls=fixture(1440,intent="student-google")
    page.goto(BASE+"/?error=access_denied")
    expect(page.get_by_role("button",name="Retry Google Login")).to_be_visible(timeout=20000)
    assert "error=" not in page.url and "pkce" not in calls
    page.close()
    print("PASS canceled Google callback offers safe retry",flush=True)
    browser.close()
