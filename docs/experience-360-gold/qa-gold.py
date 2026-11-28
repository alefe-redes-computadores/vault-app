import json, re, sys, threading
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect

sys.path.insert(0,str(Path.cwd()/'scripts/h01-recovery'))
import qa_h01_recovery as h

q=h.q
out=Path('../experience-gold')
q.ROOT=Path('out').resolve()
fixtures=h.fixtures('2026-11-28')
name='QAMedicamentoSintetico' * 5
concentration='125microgramasPorMililitro' * 3
fixtures['long'].update(nome=name,dosagem=concentration,estoque_horarios=['09:00','18:00'])
h.AUTH_MODE='premium'
server=q.ThreadingHTTPServer(('127.0.0.1',8765),h.Server)
threading.Thread(target=server.serve_forever,daemon=True).start()
results=[]

def run(label, check):
    try:
        results.append({'check':label,'result':'PASS','measurements':check()})
    except Exception as ex:
        results.append({'check':label,'result':'FAIL','error':str(ex)})
    (out/'VAULT-GOLD-CHROMIUM.json').write_text(json.dumps(results,ensure_ascii=False,indent=2))
    print(label,results[-1]['result'],flush=True)

with sync_playwright() as p:
    browser=p.chromium.launch(executable_path='/tmp/chromium')
    ctx=q.new_context(browser,390)
    page=ctx.new_page()
    page.emulate_media(reduced_motion='reduce')
    page.clock.set_fixed_time(datetime(2026,11,28,12,tzinfo=ZoneInfo('America/Sao_Paulo')))
    q.login(page)
    h.seed_device(page)
    page.goto(q.ORIGIN+'/hoje')
    page.get_by_role('button',name='Ir para doses',exact=True).click(timeout=20000)
    heading=page.get_by_role('heading',name='Central de Doses',exact=True)
    expect(heading).to_be_visible(timeout=20000)
    filt=page.get_by_role('group',name='Filtrar doses')

    def geometry(width, font):
        page.set_viewport_size({'width':width,'height':844})
        page.evaluate('n=>document.documentElement.style.fontSize=n+"%"',font)
        filt.get_by_role('button',name='Próximas').click()
        card=page.locator('.vault-dose-card').filter(has_text=name).first
        expect(card).to_be_visible(timeout=6000)
        identity=card.get_by_role('button',name=name,exact=True)
        expect(identity).to_be_visible()
        value=identity.evaluate('e=>({target:e.offsetHeight,nameWidth:e.firstElementChild.clientWidth,nameScroll:e.firstElementChild.scrollWidth,viewport:innerWidth,document:document.documentElement.scrollWidth})')
        assert value['target']>=44 and value['nameScroll']<=value['nameWidth']+1 and value['document']<=value['viewport']+1,value
        expect(card.get_by_text(concentration,exact=False).first).to_be_visible()
        if (width,font) in ((320,125),(390,100)):
            if width==390: page.screenshot(path=str(out/'VAULT-GOLD-CENTRAL-APLICATIVO.png'))
            card.screenshot(path=str(out/f'VAULT-GOLD-CENTRAL-{width}-{font}.png'))
        return value

    for width in (320,360,390,430):
        for font in (100,125):
            run(f'Central Próximas {width}px {font}%',lambda:geometry(width,font))

    def history():
        page.set_viewport_size({'width':390,'height':844})
        filt.get_by_role('button',name='Histórico').click()
        expect(filt.get_by_role('button',name='Histórico')).to_have_attribute('aria-pressed','true')
        expect(page.get_by_text('Carregando histórico…')).to_have_count(0,timeout=10000)
        assert page.get_by_text('Histórico indisponível',exact=False).count()==0
        return {'cards':page.locator('.vault-dose-card').count()}

    run('Central Histórico filtro e carregamento',history)
    page.set_viewport_size({'width':390,'height':844})
    page.goto(q.ORIGIN+'/mais')
    search=page.get_by_role('searchbox',name='Buscar seção de Mais')
    expect(search).to_be_visible(timeout=15000)
    expect(page.get_by_role("status",name="Abrindo o Vault")).to_have_count(0,timeout=30000)
    page.screenshot(path=str(out/'VAULT-GOLD-MAIS-NATURAL.png'),full_page=True)

    def find(term, label, ident):
        search.fill(term)
        page.get_by_role('navigation',name='Seções de Mais').get_by_role('link',name=re.compile(label)).click(timeout=6000)
        target=page.locator('#mais-recurso-'+ident)
        expect(target).to_be_visible()
        expect(target).to_be_focused()
        assert target.evaluate('e=>{for(let n=e.parentElement;n;n=n.parentElement) if(n.tagName==="DETAILS"&&!n.open)return false; return true}')
        if ident=='backup':
            page.screenshot(path=str(out/'VAULT-GOLD-MAIS-BACKUP.png'))
        return {'target':ident}

    for term,label,ident in [('digital','Biometria','biometria'),('backup','Segurança e recuperação','backup'),('aparencia','Tema do Vault','tema'),('planilha','Exportar dados','exportar')]:
        run(f'Mais busca {term}',lambda:find(term,label,ident))
    search.fill('')
    page.evaluate('document.querySelectorAll("#mais-workspace details").forEach(e=>e.open=true); window.scrollTo(0,0)')
    page.screenshot(path=str(out/'VAULT-GOLD-MAIS-ABERTO.png'),full_page=True)
    browser.close()

assert all(x['result']=='PASS' for x in results)
