import argparse,json,threading,traceback
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright,expect
import qa_browser as q
import qa_h01_recovery as g
import qa_h01_h04 as h
a=argparse.ArgumentParser()
a.add_argument('--out',type=Path,required=True);a.add_argument('--evidence',type=Path,required=True);a.add_argument('--sha',required=True)
args=a.parse_args();q.ROOT=args.out.resolve();out=args.evidence;out.mkdir(parents=True,exist_ok=True)
g.require((q.ROOT/'index.html').is_file(),'real export missing')
g.fixtures(datetime.now(ZoneInfo('America/Sao_Paulo')).date().isoformat())
g.AUTH_MODE='legacy'
server=q.ThreadingHTTPServer(('127.0.0.1',8765),g.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
expected=dict(g.FAB_MATRIX);results=[]
try:
    with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        for width in g.WIDTHS:
            ctx=q.new_context(browser,width);p=ctx.new_page();errors=[];p.on('pageerror',lambda e:errors.append(str(e)[:500]))
            case={'width':width,'authority':'legacy','status':'FAIL','destinations':[]}
            try:
                n=len(g.ENROLL_READS)
                q.login(p);h.seed_fixture(p)
                p.goto(q.ORIGIN+'/saude/medicamentos');q.wait_nav(p)
                expect(h.card(p,h.NAMES['normal'])).to_be_visible(timeout=45000)
                p.goto(q.ORIGIN+'/');q.wait_nav(p)
                expect(p.locator('[role="status"][aria-label="Abrindo o Vault"]')).to_have_count(0,timeout=20000)
                g.require('legacy' in g.ENROLL_READS[n:],'no actual legacy authority RPC')
                fab=p.locator('[data-vault-home-compose] button[aria-label="Adicionar"]')
                expect(fab).to_be_visible();fab.click()
                sheet=p.get_by_role('dialog',name='Adicionar novo registro');expect(sheet).to_be_visible()
                cats=sheet.locator('[aria-controls="vault-compose-destinations"]')
                g.require(cats.count()>1,'grouped destination controls absent')
                seen=[]
                for i in range(cats.count()):
                    cat=cats.nth(i);cat.click();expect(cat).to_have_attribute('aria-expanded','true')
                    buttons=sheet.locator('#vault-compose-destinations button')
                    rows=buttons.evaluate_all("""bs=>bs.map(b=>{const i=b.querySelector('div.rounded-full'),s=i&&getComputedStyle(i),r=b.getBoundingClientRect();return {label:b.innerText.trim(),cls:i?.className||'',icon:!!i?.querySelector('svg'),bg:s?.backgroundColor,border:s?.borderColor,w:r.width,h:r.height,radius:s?.borderRadius,color:s?.color}})""")
                    g.require(bool(rows),'empty group')
                    for row in rows:
                        label=row['label'];tone=expected[label]
                        g.require(label not in seen and row['icon'] and row['w']>=44 and row['h']>=44,str(row))
                        g.require(all(x in row['cls'].split() for x in ('rounded-full','border',f'bg-{tone}-400/10',f'text-{tone}-300',f'border-{tone}-400/25')),str(row))
                        g.require(row['bg'] not in ('transparent','rgba(0, 0, 0, 0)') and row['border'] not in ('transparent','rgba(0, 0, 0, 0)') and row['radius'] and row['color'],str(row))
                        seen.append(label);case['destinations'].append(row)
                    p.screenshot(path=str(out/f'{width}-legacy-group-{i}.png'),animations='disabled')
                g.require(set(seen)==set(expected) and len(seen)==22,str(seen))
                sheet.get_by_role('button',name='Fechar opções de criação').click();expect(sheet).to_have_count(0);expect(fab).to_be_focused()
                g.require(not errors,str(errors));case['status']='PASS'
            except Exception as exc:
                case['error']=str(exc);traceback.print_exc()
                p.screenshot(path=str(out/f'{width}-legacy-fail.png'),animations='disabled')
            finally:
                case['page_errors']=errors;results.append(case);ctx.close()
            print(f'FAB_LEGACY {width} {case["status"]} {len(case["destinations"])}',flush=True)
        browser.close()
finally:
    server.shutdown();(out/'measurements.json').write_text(json.dumps({'sha':args.sha,'cases':results,'productionWrites':0,'status':'PASS' if len(results)==4 and all(c['status']=='PASS' for c in results) else 'FAIL','scope':'real Chromium, synthetic legacy; no clinical write or native proof'},indent=2,ensure_ascii=False))
raise SystemExit(0 if len(results)==4 and all(c['status']=='PASS' for c in results) else 1)
