"""Local browser regression with mocked admin calls; no live credentials."""
import os
from playwright.sync_api import sync_playwright, expect
BASE=os.getenv("TEST_BASE","http://127.0.0.1:5179")+"/console-tests/settings-browser/"
with sync_playwright() as p:
    for width,height in [(1440,900),(390,844)]:
        for theme in ["light","dark"]:
            browser=p.chromium.launch(executable_path=os.getenv("CHROMIUM_PATH") or None,args=["--no-sandbox","--disable-dev-shm-usage"])
            page=browser.new_page(viewport={"width":width,"height":height})
            page.route("https://fonts.googleapis.com/**",lambda r:r.abort())
            page.route("https://fonts.gstatic.com/**",lambda r:r.abort())
            page.goto(BASE+"?"+theme)
            tab=lambda name:page.get_by_role("tab",name=name,exact=True)
            active=lambda:page.locator(".settings-tabpanel:visible")
            expect(tab("Platform controls")).to_have_attribute("aria-selected","true")
            assert page.evaluate("window.calls.length") == 0
            expect(page.get_by_role("heading",name="Platform configuration")).to_be_visible()
            page.get_by_role("switch",name="New registrations",exact=False).uncheck()
            tab("Sync & limits").click()
            expect(page.get_by_role("heading",name="System limits")).to_be_visible()
            expect(page.get_by_role("heading",name="Student features")).to_have_count(0)
            page.get_by_label("Automatic sync interval").select_option("12")
            tab("Page maintenance").click()
            page.get_by_label("Search student pages").fill("sheets")
            page.get_by_role("button",name="Smart Sheets Maintenance off").click()
            page.get_by_role("switch").check()
            page.get_by_label("Student message (optional)").fill("Maintenance test")
            page.get_by_label("Estimated recovery (optional, IST)").fill("2026-12-25T12:00")
            tab("SyncMate").click()
            page.get_by_label("Messages per student / IST day").fill("16")
            tab("Page maintenance").click()
            expect(page.get_by_label("Student message (optional)")).to_have_value("Maintenance test")
            active().get_by_label("Reason for audit log").fill("Maintenance test")
            page.get_by_role("button",name="Save maintenance").click()
            expect(page.get_by_role("status")).to_have_text("Smart Sheets is now paused.")
            assert page.evaluate("window.calls.find(c=>c.op==='savePageMaintenance').args.eta")=="2026-12-25T06:30:00.000Z"
            page.get_by_label("Show paused only").check()
            expect(page.get_by_role("button",name="Smart Sheets Maintenance on")).to_be_visible()
            tab("SyncMate").click()
            expect(page.get_by_label("Messages per student / IST day")).to_have_value("16")
            page.get_by_label("Reason for SyncMate settings change").fill("Quota test")
            page.get_by_role("button",name="Save SyncMate settings").click()
            expect(page.get_by_role("status")).to_have_text("SyncMate settings saved.")
            tab("Smart Sheets").click()
            expect(page.get_by_role("button",name="New public sheet")).to_be_visible()
            expect(page.get_by_role("heading",name="Add a public problem reference")).to_have_count(0)
            page.get_by_role("button",name="Next",exact=True).click()
            expect(page.get_by_text("Collection 10",exact=True)).to_be_visible()
            page.get_by_role("button",name="Edit Collection 10").click()
            active().get_by_label("Title",exact=True).fill("Updated collection")
            active().get_by_label("Sheet audit reason").fill("Edit test")
            page.get_by_role("button",name="Save public sheet").click()
            expect(page.get_by_text("Updated collection",exact=True)).to_be_visible()
            page.get_by_role("button",name="Problem bank",exact=True).click()
            page.get_by_label("Search problem bank",exact=True).fill("Problem 24")
            expect(page.get_by_text("Problem 24",exact=True)).to_be_visible()
            page.get_by_role("button",name="Add problem").click()
            page.get_by_label("Problem key").fill("two-sum")
            active().get_by_label("Title",exact=True).fill("Two Sum")
            active().get_by_label("Topic",exact=True).fill("Arrays")
            page.get_by_label("I verified the source and title.").check()
            page.get_by_label("Problem audit reason").fill("Reference test")
            page.get_by_role("button",name="Add to bank").click()
            assert page.evaluate("window.calls.find(c=>c.op==='addSheetProblem').args.url")=="https://leetcode.com/problems/two-sum/"
            tab("Platform controls").click()
            expect(page.get_by_role("switch",name="New registrations",exact=False)).not_to_be_checked()
            page.get_by_role("button",name="Review changes").click()
            expect(page.get_by_role("dialog")).to_be_visible()
            page.get_by_label("Reason for settings change").fill("Platform test")
            page.get_by_role("button",name="Apply changes").click()
            expect(page.get_by_text("All changes saved")).to_be_visible()
            assert page.evaluate("window.calls.find(c=>c.op==='saveSite').args.sync_hours") == 12
            assert page.evaluate("window.calls.find(c=>c.op==='saveSite').args.registration") is False
            assert page.evaluate("window.calls.filter(c=>c.op==='pageMaintenance').length") == 1
            assert page.evaluate("window.calls.filter(c=>c.op==='mentorSettings').length") == 1
            assert page.evaluate("window.calls.filter(c=>c.op==='sheetsAdmin').length") == 1
            for name in ["Platform controls","Page maintenance","SyncMate","Smart Sheets","Sync & limits"]:
                tab(name).click()
                assert page.evaluate("document.documentElement.scrollWidth <= innerWidth"), name
                assert active().count()==1
            tab("Sync & limits").focus()
            page.keyboard.press("Home")
            expect(tab("Platform controls")).to_have_attribute("aria-selected","true")
            print(f"PASS {width}x{height} {theme}: tabs, quota/maintenance/sheet saves, shared draft, keyboard, lazy reads, no overflow",flush=True)
            if width==1440 and theme=="light":
                tab("Page maintenance").click();page.get_by_label("Show paused only").uncheck();page.get_by_label("Search student pages").fill("")
                page.screenshot(path="/tmp/settings-maintenance-desktop.png",full_page=True)
            browser.close()
