"""Real local student app, mocked Supabase/Express. No Gemini/auth production calls."""
import base64, json, os, time
from datetime import date
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
BASE=os.getenv("TEST_BASE","http://127.0.0.1:5189")
UID="10000000-0000-4000-8000-000000000001"
KEY="sb-sample-auth-token"
def enc(data):return base64.urlsafe_b64encode(json.dumps(data).encode()).decode().rstrip("=")
expires=int(time.time())+3600
user={"id":UID,"aud":"authenticated","role":"authenticated","email":"test@example.test","app_metadata":{},"user_metadata":{},"created_at":"2026-01-01T00:00:00Z"}
session={"access_token":enc({"alg":"HS256","typ":"JWT"})+"."+enc({"sub":UID,"exp":expires,"role":"authenticated","aal":"aal1","session_id":"fake"})+".fake","refresh_token":"mock-refresh","token_type":"bearer","expires_in":3600,"expires_at":expires,"user":user}
accounts={k:{"username":"test","statsReady":True} for k in ["LEETCODE","CODEFORCES","GFG","GITHUB"]}
today=date.today().isoformat()
days=[{"date":today,"LEETCODE":2,"CODEFORCES":1,"GFG":3,"GITHUB":7,"total":6,"githubCalendarDay":True}]
profile={"profile":{"userId":UID,"name":"Test Student","username":"test","branch":"CSE"},"ranking":{"rank":1,"score":10,"solved":6},"streak":{"current":1,"max":1},"platforms":accounts,"activity":days,"topics":[]}
flags={"maintenance":False,"registration":True,"smart_revision":True,"achievements":False,"leaderboard":True,"public_profiles":True,"notifications":False,"rewind":False,"leetcode":True,"codeforces":True,"github":True,"gfg":True,"feedback":False,"pageMaintenance":{},"preview":[],"previewUid":UID}
with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/usr/bin/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
  for width,height in [(1440,900),(390,844)]:
    for theme in ["light","dark"]:
      page=browser.new_page(viewport={"width":width,"height":height})
      calls=[]
      page.add_init_script("""(v=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');localStorage.setItem(v.key,JSON.stringify(v.session));localStorage.setItem('codesync-theme',v.theme)}})(%s)"""%json.dumps({"key":KEY,"session":session,"theme":theme}))
      page.route("https://fonts.googleapis.com/**",lambda r:r.abort())
      page.route("https://fonts.gstatic.com/**",lambda r:r.abort())
      def api(route):
        path=urlparse(route.request.url).path
        headers={"access-control-allow-origin":"*","access-control-allow-headers":"*","access-control-allow-methods":"*"}
        if route.request.method=="OPTIONS":return route.fulfill(status=204,headers=headers)
        if path.endswith("/cs_my_login_role"):body="student"
        elif "cs_site_controls" in path:body=flags
        elif path.endswith("/users"):body={"profile_setup_completed":True}
        elif path.endswith("/student_profiles"):body={"full_name":"Test Student","college":"Test College","degree":"B.Tech","branch":"CSE","academic_year":2,"graduation_year":2028}
        elif path.endswith("/auth/v1/user"):body=user
        elif path.endswith("/api/profile/me"):body={"success":True,"data":profile}
        elif path.endswith("/api/verification/activity"):body={"success":True,"data":days}
        elif path.endswith("/api/mentor"):body={"enabled":True,"used":0,"limit":15,"calls":0,"callLimit":30,"chats":[],"conversations":[]}
        elif path.endswith("/api/mentor/chat"):calls.append("unexpected-ai-call");body={}
        else:body={"success":True,"data":[]} if "/api/" in path else []
        route.fulfill(json=body,headers=headers)
      page.route("https://sample.supabase.co/**",api)
      page.route("https://example.test/**",api)
      page.route("https://codesync-su2x.onrender.com/**",api)
      page.goto(BASE+"/")
      expect(page.get_by_role("heading",name="Problem Solving Activity")).to_be_visible(timeout=20000)
      assert page.locator(".cs-app").evaluate("(el)=>getComputedStyle(el).fontFamily.includes('Quicksand')")
      colors=page.locator(".cs-app").evaluate("(el)=>[getComputedStyle(el).backgroundColor,getComputedStyle(el).color,getComputedStyle(el).getPropertyValue('--primary').trim()]")
      assert colors==(["rgb(245, 246, 250)","rgb(24, 34, 53)","#4f46d4"] if theme=="light" else ["rgb(14, 20, 32)","rgb(237, 241, 247)","#a5b4fc"]),colors
      heat=page.get_by_role("heading",name="Problem Solving Activity")
      assert heat.evaluate("(el)=>getComputedStyle(el).fontSize")=="18px"
      assert heat.locator("xpath=ancestor::section").locator(".cs-surface").evaluate("(el)=>getComputedStyle(el).borderRadius")==("12px" if width<=640 else "14px")
      if width<768:page.locator("header button").first.click()
      page.get_by_role("button",name="Settings",exact=True).first.click()
      expect(page).to_have_url(BASE+"/settings")
      for name,light,dark in [("Blue","#1d4ed8","#93c5fd"),("Cyan","#0e7490","#67e8f9"),("Green","#166534","#86efac"),("Orange","#9a3412","#fdba74"),("Pink","#be185d","#f9a8d4"),("Indigo","#4f46d4","#a5b4fc")]:
        button=page.get_by_role("button",name=f"Use {name} accent")
        expect(button).to_be_visible(timeout=15000)
        button.click()
        assert page.locator(".cs-app").evaluate("(el)=>getComputedStyle(el).getPropertyValue('--primary').trim()")== (light if theme=="light" else dark)
      assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
      page.close()
      print(f"PASS design {width}x{height} {theme}: computed palette, surfaces, typography, all six actual accent controls, no document overflow",flush=True)
  browser.close()
