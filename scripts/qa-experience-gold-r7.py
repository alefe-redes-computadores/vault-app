import json, os, re, threading, traceback
from datetime import datetime
from zoneinfo import ZoneInfo
from pathlib import Path
from playwright.sync_api import sync_playwright, expect
import qa_browser as q
import qa_h01_h04 as h
import qa_h01_recovery as g

out=Path(os.environ["QA_EVIDENCE"]);out.mkdir(parents=True,exist_ok=True)
q.ROOT=Path("out").resolve()
day=datetime.now(ZoneInfo("America/Sao_Paulo")).date().isoformat()
meds=g.fixtures(day)
meds["normal"]["estoque_horarios"]=["00:01"]
g.AUTH_MODE="premium"
results=[]
server=q.ThreadingHTTPServer(("127.0.0.1",8765),g.Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
def home(p):
    p.goto(q.ORIGIN+"/");q.wait_nav(p)
    expect(p.locator('[role="status"][aria-label="Abrindo o Vault"]')).to_have_count(0,timeout=30000)
def geometry(p):
    return p.evaluate("""()=>{const nav=document.querySelector('nav.vault-bottom-nav'),fab=document.querySelector('[data-vault-home-compose] button');return {overflow:document.documentElement.scrollWidth-innerWidth,nav:nav?.getBoundingClientRect().top,fabBottom:fab?.getBoundingClientRect().bottom,width:innerWidth,height:innerHeight}}""")
def check_home(p,width):
    home(p)
    toggle=p.locator("[data-vault-home-filter]")
    expect(toggle).to_be_visible(timeout=30000)
    org=p.locator("#home-organizacao-secao")
    expect(org).to_have_count(1)
    hero=p.locator("[data-vault-ui360-r4-routine]")
    expect(hero).to_be_visible(timeout=30000)
    if toggle.get_attribute("aria-pressed")!="true":toggle.click()
    expect(toggle).to_have_attribute("aria-pressed","true")
    expect(org).to_be_hidden()
    expect(hero).to_be_visible()
    p.screenshot(path=str(out/f"{width}-essential.png"),animations="disabled")
    toggle.click()
    expect(toggle).to_have_attribute("aria-pressed","false")
    expect(org).to_be_visible()
    expect(p.locator('#home-organizacao')).to_have_count(1)
    expect(hero).to_be_visible()
    p.reload();q.wait_nav(p)
    expect(toggle).to_have_attribute("aria-pressed","false")
    expect(org).to_be_visible()
    geo=geometry(p);assert geo["overflow"]<=2 and geo["fabBottom"]<=geo["nav"]+2,geo
    p.screenshot(path=str(out/f"{width}-complete.png"),animations="disabled")
    p.set_viewport_size({"width":768,"height":844})
    toggle.click();expect(toggle).to_have_attribute("aria-pressed","true")
    p.get_by_label("Pular para secao desta pagina").click()
    p.get_by_role("navigation",name="Atalhos internos de secoes da Home").get_by_role("button",name="Organização").click()
    expect(toggle).to_have_attribute("aria-pressed","false")
    expect(org).to_be_visible();expect(p.locator("#home-organizacao")).to_be_visible()
    p.set_viewport_size({"width":width,"height":844})
    expect(hero.get_by_text("Revisar doses pendentes",exact=False)).to_be_visible(timeout=40000)
    hero.get_by_role("button").first.click()
    review=p.get_by_role("dialog").filter(has_text="Doses para revisar")
    expect(review).to_be_visible(timeout=30000)
    p.screenshot(path=str(out/f"{width}-review.png"),animations="disabled")
    review.get_by_role("button",name="Fechar doses pendentes").click()
    expect(review).to_have_count(0)
def check_fab(p,width):
    fab=p.locator('[data-vault-home-compose] button[aria-label="Adicionar"]')
    expect(fab).to_be_visible()
    fab.click()
    sheet=p.get_by_role("dialog",name="Adicionar novo registro")
    expect(sheet).to_be_visible()
    cats=sheet.locator('[aria-controls="vault-compose-destinations"]')
    assert cats.count()>1
    expected=dict(g.FAB_MATRIX); seen=[]
    for i in range(cats.count()):
        cat=cats.nth(i);cat.click()
        expect(cat).to_have_attribute("aria-expanded","true")
        buttons=sheet.locator("#vault-compose-destinations button")
        rows=buttons.evaluate_all("""bs=>bs.map(b=>{const i=b.querySelector('div.rounded-full'),s=i&&getComputedStyle(i),r=b.getBoundingClientRect();return {label:b.innerText.trim(),cls:i?.className||'',icon:!!i?.querySelector('svg'),bg:s?.backgroundColor,border:s?.borderColor,w:r.width,h:r.height}})""")
        assert rows
        for row in rows:
            label=row["label"];tone=expected[label]
            assert label not in seen and row["icon"] and row["w"]>=44 and row["h"]>=44,row
            assert all(x in row["cls"].split() for x in (f"bg-{tone}-400/10",f"text-{tone}-300",f"border-{tone}-400/25")),row
            assert row["bg"] not in ("transparent","rgba(0, 0, 0, 0)") and row["border"] not in ("transparent","rgba(0, 0, 0, 0)"),row
            seen.append(label)
        p.screenshot(path=str(out/f"{width}-fab-group-{i}.png"),animations="disabled")
    assert set(seen)==set(expected) and len(seen)==22,seen
    sheet.get_by_role("button",name="Fechar opções de criação").click()
    expect(sheet).to_have_count(0)
    expect(fab).to_be_focused()
    fab.click();expect(sheet).to_be_visible()
    for i in range(cats.count()):
        if cats.nth(i).get_attribute("aria-expanded")!="true":cats.nth(i).click()
        if sheet.get_by_role("button",name="Dose rápida",exact=True).count():break
    sheet.get_by_role("button",name="Dose rápida",exact=True).click()
    q.path_is(p,"/hoje")
    quick=p.get_by_role("dialog",name="Registrar dose")
    expect(quick).to_be_visible(timeout=40000)
    if quick.locator('[aria-label="Unidade e movimentação"]').count()==0:
        quick.get_by_role("button",name=re.compile(re.escape(meds["normal"]["nome"]))).first.click()
    quantity=quick.locator('[aria-label="Quantidade e unidade da dose"]')
    expect(quantity.locator('[aria-label="Unidade e movimentação"]')).to_be_visible()
    plus=quantity.get_by_role("button",name="Aumentar quantidade")
    expect(plus).to_be_enabled()
    n=quantity.locator('[aria-live="polite"]').first
    old=n.inner_text();plus.click();assert n.inner_text()!=old
    p.set_viewport_size({"width":width,"height":480})
    cta=quick.get_by_role("button",name=re.compile("Registrar tomada agora|Registrar dose extra|Atualizar registro"))
    expect(cta).to_be_visible()
    cta.scroll_into_view_if_needed()
    box=cta.bounding_box();assert box and box["y"]>=0 and box["y"]+box["height"]<=482,box
    p.screenshot(path=str(out/f"{width}-quick-short.png"),animations="disabled")
    # No clinical write: discard draft by closing only.
    quick.get_by_role("button",name="Fechar",exact=True).click()
    p.screenshot(path=str(out/f"{width}-quick-close.png"),animations="disabled")
    return seen
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        for width in (320,390,430):
            c=q.new_context(browser,width);p=c.new_page();errors=[];p.on("pageerror",lambda e:errors.append(str(e)[:300]))
            row={"width":width,"authority":"synthetic premium","status":"FAIL"}
            try:
                q.login(p);h.seed_fixture(p);g.seed_device(p)
                check_home(p,width)
                row["destinations"]=check_fab(p,width)
                assert not errors,errors
                row["status"]="PASS"
            except Exception as e:
                row["error"]=str(e)[:3000];traceback.print_exc()
                try:p.screenshot(path=str(out/f"{width}-failure.png"),timeout=10000)
                except Exception:pass
            finally:
                row["page_errors"]=errors;results.append(row);print(json.dumps(row,ensure_ascii=False),flush=True);c.close()
        browser.close()
finally:
    server.shutdown()
    (out/"browser-results.json").write_text(json.dumps({"candidate":os.environ["CANDIDATE_SHA"],"cases":results,"productionWrites":0,"nativeQA":"NOT_RUN","keyboard":"short viewport only"},ensure_ascii=False,indent=2))
assert len(results)==3 and all(x["status"]=="PASS" for x in results)
