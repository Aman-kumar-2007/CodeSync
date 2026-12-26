"""Real local student app, mocked Supabase/Express. No Gemini/auth production calls."""
import base64, json, os, time
from datetime import date, timedelta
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
days=[{"date":(date.today()-timedelta(days=i)).isoformat(),"LEETCODE":i%7,"CODEFORCES":0,"GFG":0,"GITHUB":i%9,"total":i%7,"githubCalendarDay":True} for i in range(365)]

profile={"profile":{"userId":UID,"name":"Test Student","username":"test","branch":"CSE"},"ranking":{"rank":1,"score":10,"solved":6},"streak":{"current":1,"max":1},"platforms":accounts,"activity":days,"topics":[]}
flags={"maintenance":False,"registration":True,"smart_revision":True,"achievements":False,"leaderboard":True,"public_profiles":True,"notifications":False,"rewind":False,"leetcode":True,"codeforces":True,"github":True,"gfg":True,"feedback":False,"pageMaintenance":{},"preview":[],"previewUid":UID}
with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/usr/bin/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
  for width,height in [(1440,900),(1280,800),(390,844),(360,640)]:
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
        elif path.endswith("/cs_active_banners"):body=[{"id":"test-banner","title":"Test announcement","body":"Test","ends":"2099-01-01T00:00:00Z"}]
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
      heat=page.locator(".cs-heat-scroll")
      expect(heat).to_be_visible()
      cells=heat.locator(".cs-heat-cell")
      expect(cells.first).to_be_visible()
      assert heat.locator(".cs-heat-cell-active").count()>200
      assert heat.locator(".cs-heat-cell-active .cs-heat-flame").count()==heat.locator(".cs-heat-cell-active").count()
      assert heat.locator('.cs-heat-cell[data-intensity="0"] .cs-heat-flame').count()==0
      flame=heat.locator('.cs-heat-cell[data-intensity="4"] .cs-heat-flame').first
      assert flame.evaluate("(el)=>{const b=el.getBoundingClientRect(),p=el.parentElement.getBoundingClientRect();return b.width>4&&b.height>4&&b.width<=p.width+1&&b.height<=p.height+1}") 
      assert heat.locator(".cs-heat-month").count()==12
      assert heat.evaluate("(el)=>getComputedStyle(el).scrollbarWidth")!="none"
      if width>=1280:
        expect(page.get_by_role("region",name="Announcements")).to_be_visible()
        launcher=page.locator(".syncmate-launcher")
        expect(launcher).to_be_visible()
        assert heat.evaluate("(el)=>el.scrollWidth<=el.clientWidth+1")
        assert page.evaluate("""() => {
            const main=document.querySelector('.cs-dashboard-dock');
            const cards=[...main.querySelectorAll('[data-cs-platform]')];
            const left=Math.min(...cards.map(c=>c.getBoundingClientRect().left));
            const right=Math.max(...cards.map(c=>c.getBoundingClientRect().right));
            const border=main.getBoundingClientRect();
            const launcher=main.querySelector('.syncmate-launcher').getBoundingClientRect();
            const announcement=main.querySelector('[aria-label="Announcements"] > div').getBoundingClientRect();
            return cards.length===4 && Math.abs((left-border.left)-(border.right-right))<=1
              && right<=launcher.left && Math.abs(announcement.right-right)<=1
              && Math.abs(announcement.left-left)<=1;
        }""")
        if width==1440 and os.getenv("CAPTURE_DESIGN")=="1":
          page.screenshot(path=f"../.fire-dashboard-{theme}.png",animations="disabled")
          heat.scroll_into_view_if_needed()
          heat.locator("xpath=ancestor::section").screenshot(path=f"../.fire-heatmap-{theme}.png",animations="disabled")
      else:
        assert heat.evaluate("(el)=>el.scrollWidth>el.clientWidth")
        assert page.locator(".syncmate-compact-launcher").is_visible()
        heat.evaluate("(el)=>el.scrollLeft=el.scrollWidth")
        assert heat.evaluate("(el)=>el.scrollLeft>0")
      page.emulate_media(reduced_motion="reduce")
      assert flame.evaluate("(el)=>getComputedStyle(el).animationName")=="none"
      assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
      page.get_by_role("button",name="All DSA Platforms",exact=True).click()
      page.get_by_role("button",name="GitHub",exact=True).click()
      expect(page.get_by_role("heading",name="GitHub Contribution Activity")).to_be_visible()
      assert page.locator(".cs-heat-cell-active .cs-heat-flame").count()>200
      assert page.evaluate("document.documentElement.scrollWidth<=innerWidth+1")
      page.close()
      print(f"PASS {width}x{height} {theme}: dock, aligned cards, flame/zero days, monthly grid, scroll, reduced motion, GitHub filter",flush=True)
  browser.close()
