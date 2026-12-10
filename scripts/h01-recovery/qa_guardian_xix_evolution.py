#!/usr/bin/env python3
"""Real export: EC01–03, EC06, D02 and contextual return; synthetic loopback only."""
import argparse,json,threading,traceback,re
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from urllib.parse import urlsplit,parse_qs
from playwright.sync_api import sync_playwright,expect
import qa_h01_recovery as x
q=x.q
h=x.h
DAY='2026-11-28'
NAME='QA XIX REFERENCIA DOCUMENTAL'
FOREIGN='QA XIX OUTRA PESSOA'
MED=h.uid(3,771)
OTHER=h.uid(3,772)
PRODUCT=h.uid(5,771)
SUBSTANCE=h.uid(9,771)
SOURCE=h.uid(9,772)

def fixture():
    x.fixtures(DAY)
    source={'id':SOURCE,'authority':'anvisa','label':'ANVISA — fixture sintética XIX','active':True,'url':'https://www.gov.br/anvisa/pt-br','version':'qa-xix','verifiedAt':DAY}
    reference={'id':PRODUCT,'canonicalName':NAME,'sources':[source],'identitySources':[source],'activeIngredients':['COMPONENTE QA XIX'],'ingredientEvidence':[{'substanceId':SUBSTANCE,'name':'COMPONENTE QA XIX','sources':[source],'linkSources':[source]}],'regulatoryIdentity':{'referenceType':'product','productId':PRODUCT},'presentations':[{'label':'1 MG COM CT BL X 10','productId':PRODUCT,'value':1,'unit':'mg','pharmaceuticalForm':'comprimido','sources':[source]},{'label':'QA APRESENTACAO DE OUTRO PRODUTO','productId':h.uid(5,772),'sources':[source]},{'label':'QA DESCRICAO HISTORICA','sources':[]}],'regulatoryRules':[]}
    def med(id,pid,name,ref):
        m=q.med(id,pid,name)
        m.update(formato='comprimido',tipo_receita='comum',estoque_quantidade=8,estoque_unidade_medida='comprimido',estoque_unidade_por_dose=1,estoque_horarios=['20:00'],catalog_snapshot={'schema':1,'lookup_key':name.lower(),'catalog_signature':None,'resolved_at':q.NOW,'quality':1000,'match_kind':'exact','selection':'user_confirmed','reference':ref})
        return m
    q.TABLES['medicamentos'].extend([med(MED,q.PERSON_A,NAME,reference),med(OTHER,q.PERSON_B,FOREIGN,{**reference,'canonicalName':FOREIGN})])

def snapshot(p,id):
    return p.evaluate("""async id=>{
      if(location.origin!=='http://127.0.0.1:8765')throw Error('nonlab origin');
      const db=await new Promise((res,rej)=>{const r=indexedDB.open('vault-db');r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
      try{const t=db.transaction(['medicamentos','doseLogs'],'readonly');
       const read=r=>new Promise((res,rej)=>{r.onsuccess=()=>res(r.result);r.onerror=()=>rej(r.error)});
       const [m,doses]=await Promise.all([read(t.objectStore('medicamentos').get(id)),read(t.objectStore('doseLogs').getAll())]);
       if(!m)throw Error('fixture med missing');
       for(const k of ['catalog_snapshot','updated_at','synced'])delete m[k];
       return {med:m,doses:doses.filter(d=>d.medicamento_id===id)};
      }finally{db.close();}
    }""",id)

def scale(p,selector,factor):
    p.evaluate("""([selector,factor])=>{
      const root=document.querySelector(selector);if(!root)throw Error('scale target missing');
      for(const e of root.querySelectorAll('[data-qa-xix-scale]')){e.style.removeProperty('font-size');e.style.removeProperty('line-height');e.removeAttribute('data-qa-xix-scale');}
      if(factor===1)return;
      const nodes=[...root.querySelectorAll('h1,h2,h3,h4,p,span,button,a,summary,dt,dd,strong')].filter(e=>!e.closest('svg'));
      const rows=nodes.map(e=>{const s=getComputedStyle(e);return [e,parseFloat(s.fontSize),s.lineHeight.endsWith('px')?parseFloat(s.lineHeight):null]});
      for(const [e,size,line] of rows){e.setAttribute('data-qa-xix-scale','1');e.style.setProperty('font-size',size*factor+'px','important');if(line)e.style.setProperty('line-height',line*factor+'px','important');}
    }""",[selector,factor])

def capture(p,d,name,loc):
    loc.scroll_into_view_if_needed()
    expect(loc).to_be_visible()
    x.require(p.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),'page overflow '+name)
    p.screenshot(path=str(d/(name+'.png')),animations='disabled')

def evolution(p,ctx,d,factor):
    p.goto(q.ORIGIN+'/mais');q.wait_nav(p)
    entry=p.locator('#mais-destino-evolucoes > a[data-more-entry]')
    expect(entry).to_contain_text('O VAULT está evoluindo')
    capture(p,d,'ec01-more',entry)
    entry.click()
    expect(p.get_by_role('heading',name='Evoluções do VAULT',exact=True)).to_be_visible()
    panel=p.locator('#mais-recurso-evolucoes')
    expect(panel).to_be_visible()
    scale(p,'#mais-recurso-evolucoes',factor)
    featured=panel.get_by_role('region',name='Entrega em destaque')
    expect(featured).to_contain_text('Entrega publicada no histórico · 2412')
    expect(featured.locator('article')).to_have_count(4)
    filters=panel.get_by_role('group',name='Filtrar evoluções')
    capture(p,d,'ec02-all',panel.locator('header'))
    for category in ['Desempenho','Experiência','Inteligência','Integridade']:
        btn=filters.get_by_role('button',name=category,exact=True)
        btn.click();expect(btn).to_have_attribute('aria-pressed','true')
        expect(featured.locator('article')).to_have_count(1)
        expect(featured.locator('article')).to_contain_text(category)
        capture(p,d,'ec03-'+category,featured.locator('article'))
    filters.get_by_role('button',name='Todas',exact=True).click()
    hist=panel.locator('details')
    # Synthetic reviewed release appears only through the shared history endpoint.
    # The latest/installed update authority is not replaced by historical fixtures.
    tag='vault-android-b9998'; sha='d'*40; repo='alefe-redes-computadores/vault-app'
    notes={'schema':1,'commit':sha,'version':'1.4.0','benefits':[{'id':'qa-history','category':'Integridade','title':'Evolução histórica QA','description':'Entrega sintética exclusivamente para este laboratório.'}]}
    release={'draft':False,'prerelease':False,'tag_name':tag,'target_commitish':sha,'html_url':f'https://github.com/{repo}/releases/tag/{tag}','published_at':'2026-12-09T14:00:00Z','body':'\n'.join(['VAULT_VERSION=1.4.0','VAULT_BUILD=9998','VAULT_COMMIT='+sha,'VAULT_APK_SHA256='+'a'*64,'VAULT_EVOLUTION_V1='+json.dumps(notes,separators=(',',':'))]),'assets':[{'name':'Vault-App.apk','size':200000,'browser_download_url':f'https://github.com/{repo}/releases/download/{tag}/Vault-App.apk'}]}
    def history_route(route):
        route.fulfill(status=200,json=[release])
    p.route('https://api.github.com/repos/'+repo+'/releases?*',history_route)
    hist.locator('summary').click()
    expect(hist).to_contain_text('Entrega 2410')
    expect(hist).to_contain_text('Entrega 2411')
    expect(hist.get_by_text('Evolução histórica QA',exact=True)).to_be_visible(timeout=20000)
    expect(hist.locator('article')).to_have_count(9)
    expect(featured).to_contain_text('Entrega publicada no histórico')
    expect(featured).not_to_contain_text('Evolução histórica QA')
    filters.get_by_role('button',name='Integridade',exact=True).click()
    expect(hist.locator('article')).to_have_count(3)
    filters.get_by_role('button',name='Todas',exact=True).click()
    capture(p,d,'ec05-history',hist.locator('summary'))
    ctx.set_offline(True)
    try:
        panel.get_by_role('button',name='Verificar versão disponível').click()
        expect(panel.get_by_text('Sem conexão para verificar atualizações',exact=True)).to_be_visible(timeout=20000)
        expect(panel.get_by_role('button',name='Ver atualização',exact=True)).to_have_count(0)
        expect(featured.locator('article')).to_have_count(4)
        capture(p,d,'ec07-offline',panel.locator('header'))
    finally:ctx.set_offline(False)
    p.get_by_role('link',name='Voltar para Mais',exact=True).click()
    expect(entry).to_be_visible()
    return {'status':'PASS','categories':5,'history':True,'offlineNoInstall':True,'return':True}

def documentary(p,d,factor):
    before=snapshot(p,MED)
    p.goto(q.ORIGIN+'/inteligencia#insight-evidencias')
    expect(p.get_by_role('heading',name='Central do Brain',exact=True)).to_be_visible(timeout=60000)
    lens=p.get_by_role('region',name='Conhecimento documental no Brain')
    expect(lens).to_be_visible(timeout=60000)
    expect(lens.get_by_text(FOREIGN,exact=True)).to_have_count(0)
    card=lens.locator('article').filter(has_text=NAME)
    if card.count()==0:
        more=lens.get_by_role('button',name=re.compile('Ver mais .* referências'))
        if more.count():more.click()
    expect(card).to_be_visible(timeout=30000)
    scale(p,'[aria-label="Conhecimento documental no Brain"]',factor)
    expect(card).to_contain_text('Informação documental disponível')
    capture(p,d,'ec06-brain',card)
    card.get_by_role('button',name='Consultar composição',exact=True).click()
    p.wait_for_function("(id)=>new URLSearchParams(location.search).get('id')===id",arg=MED,timeout=30000)
    x.require(urlsplit(p.url).fragment=='medicamento-contexto-avancado','wrong detail anchor')
    x.require(parse_qs(urlsplit(p.url).query).get('return_to')==['/inteligencia#insight-evidencias'],'wrong Brain return')
    panel=p.locator('#conhecimento-regulatorio-m153p4')
    expect(panel).to_be_visible(timeout=45000)
    coverage=panel.locator('details').filter(has=p.get_by_text('Cobertura documental por dimensão',exact=True))
    expect(coverage).to_have_count(1)
    expect(coverage.locator(':scope > summary')).to_be_visible()
    coverage.locator(':scope > summary').click()
    scale(p,'#conhecimento-regulatorio-m153p4',factor)
    def state(label,status):
        row=coverage.locator('dl > div').filter(has=p.get_by_text(label,exact=True))
        expect(row).to_have_count(1)
        expect(row.locator('dd').first).to_have_text(status)
    state('Registro regulatório da referência','Não confirmada')
    state('Princípios ativos / composição','Documentada')
    state('Apresentações oficiais','Documentada')
    state('Receita pessoal vinculada','Não avaliada')
    capture(p,d,'d02-coverage',coverage.locator('summary'))
    pres=panel.locator('[data-vault-med360-presentations]')
    expect(pres).to_have_count(1)
    pres.locator(':scope > summary').click()
    legacy=pres.locator('details').filter(has=p.get_by_text('QA DESCRICAO HISTORICA',exact=True))
    expect(legacy).to_have_count(1)
    legacy.locator(':scope > summary').click()
    expect(legacy.get_by_text('QA DESCRICAO HISTORICA',exact=True).last).to_be_visible()
    expect(legacy.get_by_text('Descrição histórica sem identificador de produto vinculado; correspondência não confirmada.',exact=True)).to_be_visible()
    expect(pres).not_to_contain_text('QA APRESENTACAO DE OUTRO PRODUTO')
    capture(p,d,'d03-presentations',pres.locator('summary').first)
    x.require(snapshot(p,MED)==before,'read-only knowledge changed clinical state')
    p.get_by_role('button',name='Voltar',exact=True).click()
    expect(lens).to_be_visible(timeout=45000)
    return {'status':'PASS','independentDimensions':True,'foreignPresentationExcluded':True,'clinicalUnchanged':True,'return':True}

def main():
    a=argparse.ArgumentParser();a.add_argument('--out',type=Path,required=True);a.add_argument('--evidence',type=Path,required=True);a.add_argument('--sha',required=True);args=a.parse_args()
    q.ROOT=args.out.resolve();x.require((q.ROOT/'index.html').is_file(),'actual export required')
    args.evidence.mkdir(parents=True,exist_ok=True);fixture()
    server=q.ThreadingHTTPServer(('127.0.0.1',8765),x.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
    report={'sha':args.sha,'synthetic':True,'cases':{},'limitations':['Chromium and simulated font size, not physical Android.','Sovereign Phase D PDF recovered; final integrated visual comparison remains separate.']}
    try:
      with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        for width in (320,360,390,430):
          for factor in (1,1.25):
            key=f'{width}-{int(factor*100)}';d=args.evidence/key;d.mkdir(exist_ok=True)
            ctx=q.new_context(browser,width);p=ctx.new_page();x.AUTH_MODE='legacy'
            entry={}
            try:
              p.clock.set_fixed_time(datetime.fromisoformat(DAY+'T12:00:00').replace(tzinfo=ZoneInfo('America/Sao_Paulo')))
              q.login(p);h.seed_fixture(p)
              for name,fn in [('evolution',lambda:evolution(p,ctx,d,factor)),('documentary',lambda:documentary(p,d,factor))]:
                try:entry[name]=fn()
                except Exception as e:
                  entry[name]={'status':'FAIL','error':str(e)};traceback.print_exc()
                  try:p.screenshot(path=str(d/(name+'-failure.png')),full_page=True)
                  except Exception:pass
                print('XIX',key,name,entry[name]['status'],flush=True)
            except Exception as e:entry['setup']={'status':'FAIL','error':str(e)};traceback.print_exc()
            finally:ctx.close()
            report['cases'][key]=entry
        browser.close()
    finally:
      server.shutdown();(args.evidence/'xix-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    x.require(len(report['cases'])==8 and all(set(c)=={'evolution','documentary'} and all(x['status']=='PASS' for x in c.values()) for c in report['cases'].values()),'XIX real visual/functional matrix failed')
if __name__=='__main__':main()
