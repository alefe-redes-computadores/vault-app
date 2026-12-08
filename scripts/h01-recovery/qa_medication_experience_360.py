#!/usr/bin/env python3
"""MED360 directed real-export test. Only synthetic account/person data, loopback.
Independent from the frozen 800-card H01 suite. No clinical write or SQL.
"""
import argparse, copy, json, threading, traceback
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect
import qa_h01_recovery as x

DAY='2026-11-28'

def fixture():
    rows=x.fixtures(DAY)
    base=rows['normal']
    for n,kind,start,days,status in [(1,'period_active','2026-11-27',3,'ativo'),(2,'period_elapsed','2026-11-20',3,'ativo'),(3,'closed','2026-11-20',3,'descontinuado'),(4,'period_future','2026-11-29',3,'ativo')]:
        m=copy.deepcopy(base)
        name='QA MED360 '+kind.upper()
        m.update(id=x.h.uid(3,500+n),nome=name,tipo_uso='temporario',status=status,
            observacoes=f'Tratamento temporário · {start} · {days} dia(s)',document_id=None,tratamento_ids=[],data_receita='',proxima_renovacao='',estoque_horarios=[])
        # Distinct identity; no inherited evidence from another medicine.
        m.pop('catalog_snapshot',None)
        x.q.TABLES['medicamentos'].append(m);rows[kind]=m
    ref=base['catalog_snapshot']['reference']
    ref['presentations']=[{'label':f'1 MG COM CT BL AL X {i}','value':1,'unit':'mg','pharmaceuticalForm':'comprimido'} for i in range(1,10)]
    return rows

def card(p,row):
    return x.h.card(p,row['nome'])

def choose(p,name):
    p.get_by_role('button',name='Abrir filtros de medicamentos').click()
    if name in ('Prazo decorrido','Desfechos e descontinuados') and not p.get_by_role('button',name=name,exact=True).is_visible():
        p.get_by_role('button',name='Histórico',exact=True).click()
    p.get_by_role('button',name=name,exact=True).click()
    p.get_by_role('button',name='Ver medicamentos',exact=True).click()

def overflow(p,el):
    x.require(p.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),'document horizontal overflow')
    x.require(el.evaluate('e=>e.scrollWidth<=e.clientWidth+2'),'drawer horizontal overflow')

def selected_contrast(el):
    # Composite translucent foreground/background over rendered ancestor colours.
    return el.evaluate(r"""e=>{
      const parse=s=>{const a=s.match(/[\d.]+/g)?.map(Number)||[];return a.length>=3?[a[0],a[1],a[2],a.length>3?a[3]:1]:[0,0,0,0]};
      const blend=(a,b)=>[0,1,2].map(i=>a[i]*a[3]+b[i]*(1-a[3]));
      let chain=[],n=e;while(n){chain.unshift(parse(getComputedStyle(n).backgroundColor));n=n.parentElement}
      let bg=[255,255,255];for(const a of chain)bg=blend(a,bg);
      const fg=blend(parse(getComputedStyle(e).color),bg);
      const lum=c=>c.map(v=>v/255).map(v=>v<=.04045?v/12.92:((v+.055)/1.055)**2.4).reduce((s,v,i)=>s+v*[.2126,.7152,.0722][i],0);
      const a=lum(fg),b=lum(bg);return (Math.max(a,b)+.05)/(Math.min(a,b)+.05)
    }""")

def run(p,rows,width,auth,out):
    p.clock.install(time=datetime.fromisoformat(DAY+'T12:00:00').replace(tzinfo=ZoneInfo('America/Sao_Paulo')))
    x.q.login(p);x.h.seed_fixture(p);x.seed_device(p)
    p.goto(x.q.ORIGIN+'/saude/medicamentos');x.q.wait_nav(p)
    p.get_by_role('button',name='Lista',exact=True).click()
    expect(card(p,rows['normal'])).to_be_visible(timeout=45000)
    # V09: exercise the actual visible sheet, not the hidden historical disclosure.
    trigger=p.get_by_role('button',name='Abrir filtros de medicamentos')
    trigger.click()
    sheet=p.get_by_role('dialog',name='Filtros dos medicamentos')
    expect(sheet).to_be_visible()
    collection=sheet.get_by_role('group',name='Coleção de medicamentos')
    expect(collection.get_by_role('button',name='Ativos',exact=True)).to_have_attribute('aria-pressed','true')
    active=sheet.locator('[data-vault-r3-flat-filters]')
    expect(active.get_by_role('button')).to_have_count(5)
    for name in ('Atenção','SOS','Contínuos','Por período','Controlados'):
        target=active.get_by_role('button',name=name,exact=True)
        expect(target).to_be_visible()
        x.require(target.bounding_box()['height']>=43,name+' touch target')
        target.click()
        expect(target).to_have_attribute('aria-pressed','true')
    collection.get_by_role('button',name='Histórico',exact=True).click()
    expect(collection.get_by_role('button',name='Histórico',exact=True)).to_have_attribute('aria-pressed','true')
    expect(active.get_by_role('button')).to_have_count(2)
    for name in ('Desfechos e descontinuados','Prazo decorrido'):
        target=active.get_by_role('button',name=name,exact=True)
        expect(target).to_be_visible()
        x.require(target.bounding_box()['height']>=43,name+' touch target')
        target.click()
        expect(target).to_have_attribute('aria-pressed','true')
    collection.get_by_role('button',name='Ativos',exact=True).click()
    overflow(p,sheet)
    p.keyboard.press('Escape')
    expect(sheet).to_have_count(0)
    x.require(trigger.evaluate('e=>document.activeElement===e'),'filter sheet focus not restored')
    results=[{'visible_filter_facets':7,'collection_switch':True,'escape_focus':True}]
    for mode in ('Compactos','Conforto'):
        p.get_by_role('button',name=mode,exact=True).click()
        choose(p,'Ativos')
        expect(card(p,rows['period_active'])).to_be_visible()
        expect(card(p,rows['period_elapsed'])).to_have_count(0)
        expect(card(p,rows['closed'])).to_have_count(0)
        expect(card(p,rows['period_future'])).to_be_visible()
        expect(card(p,rows['period_future']).locator('[data-vault-h01-action-kind=dose]')).to_have_count(0)
        choose(p,'Por período')
        expect(card(p,rows['period_active'])).to_be_visible()
        expect(card(p,rows['period_elapsed'])).to_have_count(0)
        choose(p,'Prazo decorrido')
        c=card(p,rows['period_elapsed']);expect(c).to_be_visible()
        expect(c.locator('[data-vault-h01-action-kind=dose]')).to_have_count(0)
        expect(c).to_contain_text('Período finalizado')
        c.locator('[data-vault-med360-entry=name]').click()
        dialog=p.locator('[data-vault-med360-sheet]');expect(dialog).to_be_visible()
        dialog.get_by_role('tab',name='Rotina',exact=True).click()
        expect(dialog).to_contain_text('Isso não confirma conclusão clínica')
        p.screenshot(path=str(out/f'{width}-{auth}-{mode}-period.png'))
        p.keyboard.press('Escape');expect(dialog).to_have_count(0)
        choose(p,'Desfechos e descontinuados')
        c=card(p,rows['closed']);expect(c).to_be_visible()
        expect(c.locator('[data-vault-h01-action-kind=dose]')).to_have_count(0)
        choose(p,'Ativos')
        c=card(p,rows['normal'])
        c.locator('[data-vault-med360-entry=name]').click()
        expect(dialog).to_be_visible()
        presentations=dialog.locator('[data-vault-med360-presentations]')
        expect(presentations).to_contain_text('referência (9)')
        presentations.locator('summary').first.click()
        expect(presentations.locator('details')).to_have_count(9)
        overflow(p,dialog)
        contrast=[]
        for tab in ('Ficha','Rotina','Estoque','Receita','Ações'):
            t=dialog.get_by_role('tab',name=tab,exact=True);t.click()
            expect(t).to_have_attribute('aria-selected','true')
            ratio=selected_contrast(t);x.require(ratio>=4.5,f'{tab} contrast {ratio:.2f}')
            contrast.append([tab,ratio]);overflow(p,dialog)
        p.screenshot(path=str(out/f'{width}-{auth}-{mode}-drawer.png'))
        p.keyboard.press('Escape');expect(dialog).to_have_count(0)
        x.require(c.locator('[data-vault-med360-entry=name]').evaluate('e=>document.activeElement===e'),'focus not restored')
        results.append({'mode':mode,'contrast':contrast,'periods':True,'closed':True,'all_presentations':9})
    # V09: one historical collection, no duplicate cards; search is retained across lanes.
    choose(p,'Histórico')
    expect(card(p,rows['period_elapsed'])).to_be_visible()
    expect(card(p,rows['closed'])).to_be_visible()
    expect(card(p,rows['normal'])).to_have_count(0)
    p.get_by_role('button',name='Grupos',exact=True).click()
    expect(p.locator('#medicamentos-suspensos')).to_be_visible()
    expect(p.locator('#medicamentos-periodos-finalizados')).to_have_count(0)
    expect(card(p,rows['period_elapsed'])).to_have_count(1)
    expect(card(p,rows['closed'])).to_have_count(1)
    p.get_by_role('button',name='Pesquisar medicamentos',exact=True).click()
    dialog=p.get_by_role('dialog',name='Buscar em Medicamentos')
    expect(dialog).to_be_visible()
    dialog.get_by_role('searchbox',name='Pesquisar ou escrever um comando').fill(rows['closed']['nome'])
    expect(dialog.get_by_role('list',name='Resultados da busca')).to_contain_text(rows['closed']['nome'])
    dialog.get_by_role('button',name='Filtrar nesta lista').click()
    search=p.get_by_role('searchbox',name='Buscar medicamento')
    expect(search).to_have_value(rows['closed']['nome'])
    expect(card(p,rows['closed'])).to_be_visible()
    expect(card(p,rows['period_elapsed'])).to_have_count(0)
    choose(p,'Ativos')
    expect(card(p,rows['closed'])).to_have_count(0)
    p.get_by_role('button',name='Consultar resultados no Histórico').click()
    expect(search).to_have_value(rows['closed']['nome'])
    expect(card(p,rows['closed'])).to_be_visible()
    p.get_by_role('button',name='Fechar pesquisa').click()
    expect(card(p,rows['period_elapsed'])).to_be_visible()
    results.append({'v09_single_history':True,'search_across_lanes':True})
    # Route round trip: exercise the actual drawer and back control, not a synthetic remount.
    choose(p,"Prazo decorrido")
    p.get_by_role("button",name="Grupos",exact=True).click()
    c=card(p,rows["period_elapsed"]);expect(c).to_be_visible()
    c.locator("[data-vault-med360-entry=name]").click()
    dialog=p.locator("[data-vault-med360-sheet]");expect(dialog).to_be_visible()
    dialog.get_by_role("button",name="Abrir detalhes completos",exact=True).click()
    x.q.path_is(p,"/saude/medicamentos/detalhes")
    expect(p.get_by_text("Período finalizado",exact=True).first).to_be_visible(timeout=45000)
    p.get_by_role("button",name="Voltar",exact=True).first.click()
    x.q.path_is(p,"/saude/medicamentos")
    expect(p.get_by_role("button",name="Grupos",exact=True)).to_have_attribute("aria-pressed","true")
    expect(card(p,rows["period_elapsed"])).to_be_visible(timeout=45000)
    expect(card(p,rows["normal"])).to_have_count(0)
    results.append({"route_round_trip":True,"group_mode_restored":True,"filter_restored":True})
    return results

def main():
    a=argparse.ArgumentParser();a.add_argument('--out',type=Path,required=True);a.add_argument('--evidence',type=Path,required=True);a.add_argument('--sha',required=True);args=a.parse_args()
    args.evidence.mkdir(parents=True,exist_ok=True);x.q.ROOT=args.out.resolve();x.require((x.q.ROOT/'index.html').is_file(),'missing real export')
    rows=fixture();server=x.q.ThreadingHTTPServer(('127.0.0.1',8765),x.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
    report={'sha':args.sha,'cases':{},'failures':{},'scope':'synthetic loopback; no production writes; browser only'}
    try:
      with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        for width in (320,390,430):
          for auth in ('legacy','premium'):
            x.AUTH_MODE=auth;ctx=x.q.new_context(browser,width);p=ctx.new_page();key=f'{width}-{auth}'
            try:
              report['cases'][key]=run(p,rows,width,auth,args.evidence)
            except Exception as e:
              report['failures'][key]=[str(e),traceback.format_exc()]
              p.screenshot(path=str(args.evidence/(key+'-failure.png')))
            finally:ctx.close()
            print('MED360 BROWSER',key,'FAIL' if key in report['failures'] else 'PASS',flush=True)
        browser.close()
    finally:server.shutdown()
    report['status']='PASS' if len(report['cases'])==6 and not report['failures'] else 'FAIL'
    (args.evidence/'measurements.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
    print('MED360 BROWSER RESULT',report['status'],len(report['cases']),len(report['failures']),flush=True)
    raise SystemExit(report['status']!='PASS')
if __name__=='__main__':main()
