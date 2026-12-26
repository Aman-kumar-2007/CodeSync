"""Real local student app, mocked Supabase/Express. No Gemini/auth production calls."""
import base64, json, os, time
from datetime import date
from urllib.parse import urlparse
from playwright.sync_api import sync_playwright, expect
from PIL import Image, ImageChops
from io import BytesIO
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

# Compare the actual production builds under identical mocked data and viewport.
BASELINE=os.getenv("BASELINE_BASE","http://127.0.0.1:5187")
with sync_playwright() as pw:
  browser=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/tmp/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
  def capture(base,width,height,theme,logged_in):
    page=browser.new_page(viewport={"width":width,"height":height},reduced_motion="reduce")
    page.add_init_script("""(v=>{if(!sessionStorage.getItem('seeded')){sessionStorage.setItem('seeded','1');if(v.loggedIn)localStorage.setItem(v.key,JSON.stringify(v.session));localStorage.setItem('codesync-theme',v.theme)}})(%s)"""%json.dumps({"key":KEY,"session":session,"theme":theme,"loggedIn":logged_in}))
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
      elif path.endswith("/api/analytics"):body={"success":True,"data":{"analyticsVersion":2,"summary":{"totalProblemsSolved":6},"platforms":[],"rating":{"weekly":[]},"topicProgress":[]}}
      else:body={"success":True,"data":[]} if "/api/" in path else []
      route.fulfill(json=body,headers=headers)
    page.route("https://**/*",lambda r:api(r) if urlparse(r.request.url).hostname in ["sample.supabase.co","example.test","codesync-su2x.onrender.com"] else r.abort())
    page.goto(base+"/")
    if logged_in:
      expect(page.get_by_text("Problem Solving Activity",exact=True).first).to_be_visible(timeout=20000)
      expect(page.get_by_text("Test Student",exact=False).first).to_be_visible(timeout=15000)
    else:
      expect(page.get_by_role("button",name="Continue with Google")).to_be_visible(timeout=20000)
    page.wait_for_timeout(1200)
    # Freeze CSS animation time, including heatmap flames, at the same position.
    page.evaluate("document.getAnimations().forEach(a=>{a.pause();a.currentTime=0})")
    img=Image.open(BytesIO(page.screenshot(full_page=True,animations="disabled"))).convert("RGB")
    page.close()
    return img
  for w,h in [(1440,900),(390,844)]:
    for theme in ["light","dark"]:
      for logged_in in [False,True]:
        a=capture(BASELINE,w,h,theme,logged_in);b=capture(BASE,w,h,theme,logged_in)
        assert a.size==b.size,(w,theme,logged_in,a.size,b.size)
        diff=ImageChops.difference(a,b)
        assert diff.getbbox() is None,(w,theme,logged_in,diff.getbbox())
        print("PASS pixel-identical",w,theme,"dashboard" if logged_in else "login",flush=True)
  browser.close()
