import os
from playwright.sync_api import sync_playwright, expect
base=os.getenv("TEST_BASE","http://127.0.0.1:5185")+"/console-tests/profile-polish-browser/"
with sync_playwright() as pw:
 b=pw.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH","/tmp/chromium"),args=["--no-sandbox","--disable-dev-shm-usage"])
 for width,height in [(1440,900),(390,844)]:
  for theme in ["light","dark"]:
   page=b.new_page(viewport={"width":width,"height":height},accept_downloads=True)
   page.route("https://fonts.googleapis.com/**",lambda r:r.abort())
   errors=[];page.on("pageerror",lambda e:errors.append(str(e)))
   page.goto(base+"?theme="+theme)
   expect(page.get_by_role("button",name="Start rewind")).to_be_visible()
   expect(page.get_by_role("button",name="Next slide")).to_have_count(0)
   expect(page.get_by_role("button",name="Previous slide")).to_have_count(0)
   page.keyboard.press("ArrowRight")
   expect(page.locator("dialog")).to_have_attribute("data-slide","0")
   page.get_by_role("button",name="Start rewind").click()
   expect(page.get_by_role("button",name="Next slide")).to_be_visible()
   page.keyboard.press("ArrowRight")
   expect(page.locator("dialog")).to_have_attribute("data-slide","2")
   page.get_by_role("button",name="Previous slide").click()
   page.get_by_role("button",name="Previous slide").click()
   expect(page.get_by_role("button",name="Next slide")).to_have_count(0)
   page.get_by_role("button",name="View full recap").click()
   expect(page.get_by_role("button",name="Save PNG")).to_be_enabled(timeout=12000)
   assert page.locator("canvas").evaluate("(c)=>c.width===2160&&c.height===2700")
   page.goto(base+"?mode=poster&theme="+theme)
   expect(page.get_by_role("button",name="Save PNG")).to_be_enabled(timeout=12000)
   with page.expect_download() as download: page.get_by_role("button",name="Save PNG").click()
   assert download.value.suggested_filename=="CodeSync-Rewind-2026.png"
   if width==1440 and theme=="light" and os.getenv("POSTER_TEST_OUTPUT"):
    download.value.save_as(os.environ["POSTER_TEST_OUTPUT"])
   page.goto(base+"admin.html?theme="+theme)
   expect(page.get_by_text("Postgrad",exact=True)).to_be_visible()
   expect(page.get_by_text("Example University",exact=True)).to_be_visible()
   expect(page.get_by_text("VERIFIED",exact=True)).to_have_count(4)
   assert page.locator("dialog").evaluate("(d)=>d.scrollWidth<=d.clientWidth+2 && getComputedStyle(d).scrollbarWidth==='none'")
   expect(page.get_by_role("button",name="Sync student")).to_be_visible()
   if width==1440: assert page.locator("dialog").evaluate("(d)=>d.scrollHeight<=d.clientHeight+2"), "Desktop details should fit without scrolling"
   page.get_by_text("Recent account actions (1)").click()
   expect(page.get_by_text("student sync request",exact=True)).to_be_visible()
   assert not errors,errors
   print(f"PASS {width}x{height} {theme}: Rewind controls and download; admin details, history, no horizontal overflow",flush=True)
   page.close()
 b.close()
