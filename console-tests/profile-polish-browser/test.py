import os
from pathlib import Path
from PIL import Image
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
   assert page.locator("canvas").evaluate("(c)=>[c.width,c.height]")==([2880,1960] if width==1440 else [2160,2700])
   expect(page.get_by_role("button",name=theme.capitalize())).to_have_attribute("aria-pressed","true")
   assert page.locator("dialog").evaluate("(d)=>d.scrollWidth<=d.clientWidth+2")
   page.get_by_role("button",name="Replay",exact=True).click()
   expect(page.locator("dialog")).to_have_attribute("data-slide","0")
   page.goto(base+"?mode=poster&theme="+theme)
   for layout,dimensions in [("Landscape",(2880,1960)),("Portrait",(2160,2700))]:
    for image_theme in ["Light","Dark"]:
     page.get_by_role("button",name=layout,exact=True).click()
     page.get_by_role("button",name=image_theme,exact=True).click()
     expect(page.get_by_role("button",name="Save PNG")).to_be_enabled(timeout=12000)
     expect(page.get_by_role("button",name=layout,exact=True)).to_have_attribute("aria-pressed","true")
     expect(page.get_by_role("button",name=image_theme,exact=True)).to_have_attribute("aria-pressed","true")
     with page.expect_download() as download: page.get_by_role("button",name="Save PNG").click()
     assert download.value.suggested_filename==f"CodeSync-Rewind-2026-{layout.lower()}-{image_theme.lower()}.png"
     with Image.open(download.value.path()) as im:
      assert im.size==dimensions and im.format=="PNG"
      assert len(im.getcolors(im.width*im.height))>1000
     if width==1440 and theme=="light" and os.getenv("POSTER_TEST_OUTPUT"):
      path=Path(os.environ["POSTER_TEST_OUTPUT"]);path.mkdir(parents=True,exist_ok=True)
      download.value.save_as(str(path/download.value.suggested_filename))
     assert page.locator("body").evaluate("(d)=>d.scrollWidth<=d.clientWidth+2")
   share=page.get_by_role("link",name="Share on LinkedIn")
   expect(share).to_have_attribute("href","https://www.linkedin.com/feed/")
   expect(share).to_have_attribute("target","_blank")
   expect(share).to_have_attribute("rel","noopener noreferrer")
   expect(page.get_by_text("attach the image yourself",exact=False)).to_be_visible()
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
   print(f"PASS {width}x{height} {theme}: Rewind controls and all four PNG exports; admin details, history, no horizontal overflow",flush=True)
   page.close()
 page=b.new_page(viewport={"width":1440,"height":900},accept_downloads=True)
 page.route("https://fonts.googleapis.com/**",lambda r:r.abort())
 for edge in ["long","empty","missing"]:
  page.goto(base+"?mode=poster&edge="+edge)
  expect(page.get_by_role("button",name="Save PNG")).to_be_enabled(timeout=12000)
  if edge=="missing": expect(page.get_by_text("Profile photo could not be loaded",exact=False)).to_be_visible()
  if edge=="long": expect(page.locator("canvas")).to_have_attribute("aria-label",__import__("re").compile("An unusually long achievement name"))
  with page.expect_download() as download: page.get_by_role("button",name="Save PNG").click()
  if os.getenv("POSTER_TEST_OUTPUT"): download.value.save_as(str(Path(os.environ["POSTER_TEST_OUTPUT"])/(edge+".png")))
  with Image.open(download.value.path()) as im: assert im.size==(2880,1960)
  print("PASS edge:",edge,flush=True)
 page.close()
 b.close()
