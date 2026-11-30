"""Exact-tree H01 harness adapter: retain all original geometry and behavior checks.
Only the obsolete flat FAB assertion is replaced with the proven grouped control.
Source: GOLD R1 Action 46323254804. Historical baseline stays unmodified."""
import qa_h01_recovery as g
import qa_browser as q
from playwright.sync_api import expect

original=g.guardian_fab
def grouped(p,after,evidence,key,navigate=True):
    if not after:
        return original(p,after,evidence,key,navigate)
    if navigate:
        p.goto(q.ORIGIN+'/');q.wait_nav(p)
    expect(p.locator('[role="status"][aria-label="Abrindo o Vault"]')).to_have_count(0,timeout=20000)
    fab=p.locator('[data-vault-home-compose] button[aria-label="Adicionar"]')
    expect(fab).to_be_visible(timeout=15000);fab.click()
    sheet=p.get_by_role('dialog',name='Adicionar novo registro')
    expect(sheet).to_be_visible(timeout=30000)
    cats=sheet.locator('[aria-controls="vault-compose-destinations"]')
    labels=cats.evaluate_all("es=>es.map(e=>e.innerText.trim())")
    g.require(len(labels)==4 and len(set(labels))==4,'expected four real categories '+str(labels))
    expected=dict(g.FAB_MATRIX);seen=[];data=[]
    for i in range(cats.count()):
        cat=cats.nth(i);cat.click();expect(cat).to_have_attribute('aria-expanded','true')
        buttons=sheet.locator('#vault-compose-destinations button')
        rows=buttons.evaluate_all("""bs=>bs.map(b=>{const i=b.querySelector('div.rounded-full'),s=i&&getComputedStyle(i),r=b.getBoundingClientRect();return {label:b.innerText.trim(),classes:i?.className||'',icon:!!i?.querySelector('svg'),background:s?.backgroundColor,border:s?.borderColor,w:r.width,h:r.height,radius:s?.borderRadius,color:s?.color}})""")
        g.require(bool(rows),'empty group')
        for row in rows:
            label=row['label'];tone=expected[label]
            g.require(label not in seen and row['icon'] and row['w']>=44 and row['h']>=44,str(row))
            g.require(all(x in row['classes'].split() for x in ('rounded-full','border',f'bg-{tone}-400/10',f'text-{tone}-300',f'border-{tone}-400/25')),str(row))
            g.require(row['background'] not in ('transparent','rgba(0, 0, 0, 0)') and row['border'] not in ('transparent','rgba(0, 0, 0, 0)') and row['radius'] and row['color'],str(row))
            seen.append(label);data.append({**row,'category':labels[i]})
        p.screenshot(path=str(evidence/f'{key}-fab-group-{i}.png'),animations='disabled')
    g.require(set(seen)==set(expected) and len(seen)==len(g.FAB_MATRIX)==22,str(seen))
    sheet.get_by_role('button',name='Fechar opções de criação').click();expect(sheet).to_have_count(0);expect(fab).to_be_focused()
    # preserve canonical output order without requiring that all categories be simultaneously expanded
    return sorted(data,key=lambda row:list(expected).index(row['label']))
g.guardian_fab=grouped
if __name__=='__main__':raise SystemExit(g.main())
