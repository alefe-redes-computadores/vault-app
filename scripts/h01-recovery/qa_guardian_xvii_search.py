#!/usr/bin/env python3
"""SR01-R2 real export, synthetic local data. Eight viewport/font cells."""
import argparse,json,threading,traceback,re
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright,expect
import qa_h01_recovery as x
q=x.q
h=x.h
DAY='2026-11-28'
def run(p,ctx,rows,d):
    p.clock.set_fixed_time(datetime.fromisoformat(DAY+'T12:00:00').replace(tzinfo=ZoneInfo('America/Sao_Paulo')))
    q.login(p);h.seed_fixture(p)
    # These routes intentionally use their own header/Back instead of BottomNav.
    # Do not weaken the generic authenticated navigation contract elsewhere.
    focused_routes={'/inteligencia':'Central do Brain','/inteligencia/alertas':'Alertas e evidências','/saude/timeline':'Linha do tempo'}
    def go(route):
        response=p.goto(q.ORIGIN+route)
        x.require(response is not None and response.ok,'route HTTP failure '+route)
        p.wait_for_function("(route)=>location.pathname.replace(/\\/$/,'')===route.replace(/\\/$/,'')",arg=route,timeout=30000)
        if route in focused_routes:
            expect(p.get_by_role('heading',name=focused_routes[route],exact=True)).to_be_visible(timeout=60000)
            expect(p.get_by_role('button',name='Voltar',exact=True)).to_be_visible(timeout=15000)
            expect(p.get_by_role('navigation',name='Navegação principal')).to_have_count(0)
            expect(p.locator('.vault-app-shell-r03')).to_be_visible()
        else:q.wait_nav(p)
    def launch(label,title):
        trigger=p.get_by_role('button',name=label,exact=True)
        expect(trigger).to_be_visible(timeout=45000);trigger.click()
        dialog=p.get_by_role('dialog',name=title,exact=True)
        expect(dialog).to_be_visible(timeout=15000)
        field=dialog.get_by_role('searchbox',name='Pesquisar ou escrever um comando')
        expect(field).to_be_focused()
        return dialog,field
    def capture(name):
        x.require(p.evaluate('document.documentElement.scrollWidth<=innerWidth+2'),'page overflow '+name)
        p.screenshot(path=str(d/(name+'.png')),animations='disabled')
    def close(dialog):
        dialog.get_by_role('button',name='Fechar busca').click()
        expect(dialog).to_have_count(0)
    results={}
    def attempt(name,fn):
        try:
            fn();results[name]={'status':'PASS'}
        except Exception as e:
            results[name]={'status':'FAIL','error':str(e)};traceback.print_exc()
            try:p.screenshot(path=str(d/(name+'-failure.png')),full_page=True)
            except Exception:pass
        print('SR01',d.name,name,results[name]['status'],flush=True)
    def medication_journey():
        go('/saude/medicamentos')
        dialog,field=launch('Pesquisar medicamentos','Buscar em Medicamentos')
        name=rows['normal']['nome']
        field.fill(name)
        expect(dialog.get_by_role('list',name='Resultados da busca')).to_contain_text(name,timeout=20000)
        expect(dialog.get_by_text('QA SR01 documento independente',exact=False)).to_have_count(0)
        expect(dialog.get_by_text(q.MEDNAME_B,exact=False)).to_have_count(0)
        capture('medicamentos-contextual')
        cats=dialog.get_by_role('group',name='Categorias da busca')
        cats.get_by_role('button',name='Medicamentos',exact=True).click()
        dialog.get_by_role('button',name=re.compile('Pesquisar em todo o VAULT')).click()
        global_dialog=p.get_by_role('dialog',name='Buscar no VAULT',exact=True)
        expect(global_dialog).to_be_visible()
        expect(global_dialog.get_by_role('searchbox',name='Pesquisar ou escrever um comando')).to_have_value(name)
        expect(global_dialog.get_by_role('list',name='Resultados da busca')).to_contain_text('QA SR01 documento independente',timeout=20000)
        capture('global-expandido')
        global_dialog.get_by_role('button',name=re.compile('Voltar a Medicamentos')).click()
        expect(dialog).to_be_visible();expect(field).to_have_value(name)
        expect(cats.get_by_role('button',name='Medicamentos',exact=True)).to_have_attribute('aria-pressed','true')
        expect(dialog.get_by_text('QA SR01 documento independente',exact=False)).to_have_count(0)
        ctx.set_offline(True)
        try:
            field.fill('QA SEM RESULTADO 999')
            expect(dialog.get_by_text('Nenhum resultado',exact=True)).to_be_visible()
            field.fill(name)
            expect(dialog.get_by_role('list',name='Resultados da busca')).to_contain_text(name)
            capture('offline-contextual')
        finally:ctx.set_offline(False)
        dialog.get_by_role('button',name='Filtrar nesta lista').click()
        expect(dialog).to_have_count(0)
        expect(p.get_by_role('searchbox',name='Buscar medicamento',exact=True)).to_have_value(name)
    def more_journey():
        go('/mais')
        dialog,field=launch('Abrir pesquisa contextual','Buscar em Mais')
        field.fill('tema')
        expect(dialog.get_by_role('list',name='Resultados da busca')).to_contain_text('Aparência e experiência')
        capture('mais-tema')
        field.fill('sincronizar')
        expect(dialog.get_by_role('list',name='Resultados da busca')).to_contain_text('Dados e sincronização')
        dialog.get_by_role('button',name=re.compile('Dados e sincronização')).click()
        expect(p.locator('#mais-recurso-central-diagnostico')).to_be_visible(timeout=15000)
        p.get_by_role('link',name='Voltar para Mais',exact=True).click()
        expect(dialog).to_be_visible(timeout=15000)
        expect(field).to_have_value('sincronizar')
        capture('mais-return')
        close(dialog)
    def timeline_journey():
        go('/saude/timeline')
        dialog,field=launch('Abrir busca','Buscar no Histórico clínico')
        name=rows['taken']['nome']
        event_id='dose:'+h.uid(7,999)
        field.fill(name)
        results=dialog.get_by_role('list',name='Resultados da busca')
        result=results.locator('[data-vault-search-result-id="dose:'+event_id+'"]')
        expect(result).to_be_visible(timeout=30000)
        expect(result).to_contain_text(name)
        expect(result).to_contain_text('horário real informado')
        dialog.get_by_role('group',name='Categorias da busca').get_by_role('button',name='Doses',exact=True).click()
        expect(result).to_be_visible()
        capture('timeline-dose-result')
        result.get_by_role('button').click()
        p.wait_for_function("(id)=>new URLSearchParams(location.search).get('event')===id",arg=event_id,timeout=20000)
        target=p.locator('[data-vault-timeline-event="'+event_id+'"]')
        expect(target).to_be_visible(timeout=30000)
        expect(target).to_contain_text('horário real informado')
        expect(p.locator('[data-vault-timeline-event]')).to_have_count(1)
        capture('timeline-exact-event')
        p.get_by_role('button',name='Voltar',exact=True).click()
        expect(dialog).to_be_visible(timeout=20000)
        expect(field).to_have_value(name)
        expect(dialog.get_by_role('group',name='Categorias da busca').get_by_role('button',name='Doses',exact=True)).to_have_attribute('aria-pressed','true')
        close(dialog)
    attempt('medication-journey',medication_journey)
    attempt('more-journey',more_journey)
    attempt('timeline-dose-journey',timeline_journey)
    routes=[
        ('/','Buscar no VAULT','Buscar no VAULT'),
        ('/documentos','Abrir pesquisa contextual','Buscar em Documentos'),
        ('/hoje','Pesquisar em Hoje','Buscar em Hoje'),
        ('/inteligencia','Pesquisar no Brain','Buscar no Brain'),
        ('/inteligencia/alertas','Abrir pesquisa contextual','Buscar no Brain'),
        ('/saude/tratamentos','Abrir busca','Buscar em Tratamentos'),
        ('/saude/consultas','Abrir busca','Buscar em Consultas'),
        ('/saude/exames','Abrir busca','Buscar em Exames'),
        ('/saude/cids','Abrir busca','Buscar em Diagnósticos'),
        ('/saude/timeline','Abrir busca','Buscar no Histórico clínico'),
        ('/saude/medicos','Abrir busca','Buscar em Médicos'),
        ('/saude/farmacias','Abrir busca','Buscar em Farmácias'),
        ('/saude/hospitais','Abrir busca','Buscar em Hospitais'),
        ('/saude/locais','Abrir busca','Buscar em Locais de saúde'),
        ('/saude/renovacao','Abrir busca','Buscar em Receitas'),
        ('/saude/retiradas','Abrir busca','Buscar em Retiradas'),
        ('/saude/cirurgias','Abrir busca','Buscar em Cirurgias'),
        ('/saude/registros','Abrir busca','Buscar em Registros'),
        ('/saude/documentos','Abrir pesquisa contextual','Buscar em Documentos'),
        ('/cartoes','Abrir busca','Buscar em Cartões'),
        ('/contas','Abrir busca','Buscar em Contas'),
    ]
    def probe(route,trigger,title):
        go(route);dialog,field=launch(trigger,title)
        field.fill('QA SEM RESULTADO 999')
        expect(dialog.get_by_text('Nenhum resultado',exact=True)).to_be_visible(timeout=20000)
        capture('trigger-'+(route.replace('/','-').strip('-') or 'home')+'-empty');close(dialog)
    for route,trigger,title in routes:
        attempt('trigger-'+(route.replace('/','-').strip('-') or 'home'),lambda route=route,trigger=trigger,title=title:probe(route,trigger,title))
    return {'status':'PASS' if all(c['status']=='PASS' for c in results.values()) else 'FAIL','expectedJourneys':len(routes)+3,'journeys':results}

def main():
    a=argparse.ArgumentParser();a.add_argument('--out',type=Path,required=True);a.add_argument('--evidence',type=Path,required=True);a.add_argument('--sha',required=True);args=a.parse_args()
    q.ROOT=args.out.resolve();x.require((q.ROOT/'index.html').is_file(),'real export required')
    args.evidence.mkdir(parents=True,exist_ok=True)
    rows=x.fixtures(DAY)
    q.TABLES['documents'].append({'id':h.uid(6,997),'user_id':q.USER,'person_id':q.PERSON_A,'category_id':'pessoal','type':'outro','title':rows['normal']['nome']+' QA SR01 documento independente','metadata':{},'attachments':[],'is_favorite':False,'created_at':q.NOW,'updated_at':q.NOW,'synced':True})
    server=q.ThreadingHTTPServer(('127.0.0.1',8765),x.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
    report={'sha':args.sha,'synthetic':True,'cases':{},'limitations':['Browser font simulation, not Android physical certification.','Screenshots require visual comparison; no automatic owner approval.']}
    try:
      with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        for width in (320,360,390,430):
          for scale in (100,125):
            key=f'{width}-{scale}';d=args.evidence/key;d.mkdir(exist_ok=True)
            x.AUTH_MODE='legacy';ctx=q.new_context(browser,width)
            ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.fontSize='"+str(scale)+"%')")
            p=ctx.new_page()
            try:
                report['cases'][key]=run(p,ctx,rows,d);print('SR01 LEGACY',key,report['cases'][key]['status'],flush=True)
            except Exception as e:
                report['cases'][key]={'status':'FAIL','error':str(e)};traceback.print_exc();p.screenshot(path=str(d/'failure.png'),full_page=True)
            finally:ctx.close()
            # Exercise the other Hoje host in the same width/font cell under real local enrolment.
            x.AUTH_MODE='premium';ctx=q.new_context(browser,width)
            ctx.add_init_script("document.addEventListener('DOMContentLoaded',()=>document.documentElement.style.fontSize='"+str(scale)+"%')")
            p=ctx.new_page()
            try:
                p.clock.set_fixed_time(datetime.fromisoformat(DAY+'T12:00:00').replace(tzinfo=ZoneInfo('America/Sao_Paulo')))
                q.login(p);h.seed_fixture(p);x.seed_device(p)
                p.goto(q.ORIGIN+'/hoje');q.wait_nav(p)
                expect(p.get_by_role('button',name='Pesquisar em Hoje',exact=True)).to_be_visible(timeout=45000)
                p.get_by_role('button',name='Pesquisar em Hoje',exact=True).click()
                dialog=p.get_by_role('dialog',name='Buscar em Hoje',exact=True);expect(dialog).to_be_visible()
                field=dialog.get_by_role('searchbox',name='Pesquisar ou escrever um comando');expect(field).to_be_focused()
                field.fill('QA SEM RESULTADO 999');expect(dialog.get_by_text('Nenhum resultado',exact=True)).to_be_visible(timeout=20000)
                p.screenshot(path=str(d/'hoje-premium.png'),animations='disabled');dialog.get_by_role('button',name='Fechar busca').click();expect(dialog).to_have_count(0)
                report['cases'][key]['premiumHoje']={'status':'PASS'}
            except Exception as e:
                report['cases'][key]['premiumHoje']={'status':'FAIL','error':str(e)};report['cases'][key]['status']='FAIL';traceback.print_exc();p.screenshot(path=str(d/'hoje-premium-failure.png'),full_page=True)
            finally:ctx.close();x.AUTH_MODE='legacy'
        browser.close()
    finally:
        server.shutdown();(args.evidence/'search-report.json').write_text(json.dumps(report,ensure_ascii=False,indent=2))
    x.require(len(report['cases'])==8 and all(c['status']=='PASS' and c.get('premiumHoje',{}).get('status')=='PASS' and len(c.get('journeys',{}))==c.get('expectedJourneys') for c in report['cases'].values()),'SR01 matrix failed')
if __name__=='__main__':main()
