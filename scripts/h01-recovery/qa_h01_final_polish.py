#!/usr/bin/env python3
"""H01 polish: real export, synthetic owner-scoped fixtures, full failure collection.
No production writes; baseline mode captures the same fixtures without candidate assertions.
Text baselines derive from the first rendered glyph Range + Canvas font-box ascent;
glyph ink bounds are reported separately. Historical gates remain untouched.
"""
import argparse, copy, json, threading, traceback
from datetime import datetime
from pathlib import Path
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect
import qa_h01_recovery as x

DAY='2026-11-28'
def fixtures():
    rows=x.fixtures(DAY)
    def extra(kind, **values):
        n=len(rows)+101
        m=copy.deepcopy(rows['normal'])
        name='QA POLISH '+kind.upper().replace('_',' ')
        m.update(id=x.h.uid(3,700+n),nome=name,document_id=None,data_receita='',tratamento_ids=[],**values)
        ref=m['catalog_snapshot']['reference']
        ref.update(id=x.h.uid(5,700+n),canonicalName=name,regulatoryIdentity={'referenceType':'product','productId':x.h.uid(5,700+n)})
        m['catalog_snapshot']['lookup_key']=name.lower()
        rows[kind]=m; x.h.NAMES[kind]=name
        x.q.TABLES['medicamentos'].append(m)
        return m
    extra('unknown',estoque_quantidade=None)
    extra('low',estoque_quantidade=7,tipo_uso='sos',estoque_horarios=[])
    extra('period',tipo_uso='temporario',estoque_horarios=[])
    extra('factory_only',laboratorio_etiqueta='Laboratório QA sem princípio ativo').pop('catalog_snapshot')
    extra('no_factory',laboratorio_etiqueta='')
    extra('factory_wrap',laboratorio_etiqueta='Laboratório de Produção Farmacêutica Sintética de QA e Referência Extensa')
    m=extra('declared',tipo_receita='comum',laboratorio_etiqueta='');m.pop('catalog_snapshot')
    m=extra('b2');m['catalog_snapshot']['reference']['regulatoryRules'][0].update(prescriptionModel='Notificação B2',prescriptionModelCode='notificacao_b2',vaultPrescriptionType='azul')
    # Canonical authority encodes B (B1 family) as notificacao_b, and B2 separately.
    m=extra('b1',tipo_receita='azul');m['catalog_snapshot']['reference']['regulatoryRules'][0].update(prescriptionModel='Notificação B',prescriptionModelCode='notificacao_b',vaultPrescriptionType='azul')
    # Add the physical residual shapes, without changing the original 18 fixtures.
    def liquid(kind, qty, regime, strength='0,4 mg/mL'):
        m=extra(kind,dosagem=strength,formato='gota',estoque_quantidade=qty,
                estoque_unidade_medida='gotas',estoque_unidade_por_dose=5,tipo_uso=regime,
                estoque_horarios=[] if regime!='continuo' else ['20:00'])
        ref=m['catalog_snapshot']['reference']
        ref['presentations']=[{'label':strength+' SOL OR', 'value':float(strength.split()[0].replace(',','.')),'unit':'mg/ml'}]
        return m
    liquid('drops_period',115,'temporario')
    m=liquid('drops_sos',73,'sos','2,5 mg/mL')
    m['tratamento_ids']=[x.q.TREAT_A,x.h.uid(8,900)]
    for t in x.q.TABLES['tratamentos']:
        if t['id'] in m['tratamento_ids']:t.setdefault('medicamento_ids',[]).append(m['id'])
    liquid('drops_unknown',None,'temporario')
    liquid('drops_negative',-3,'continuo')
    extra('capsules_positive',formato='capsula',estoque_unidade_medida='cápsulas',estoque_quantidade=17)
    extra('long_strength',dosagem='250 mg + 125 mg + 50 mg por 5 mL')
    return rows

JS=r"""e=>{
const q=s=>e.querySelector(s), qa=s=>[...e.querySelectorAll(s)];
const rect=n=>{if(!n)return null;const r=n.getBoundingClientRect();return{x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom}};
const visible=n=>!!n&&n.getClientRects().length&&getComputedStyle(n).display!=='none'&&getComputedStyle(n).visibility!=='hidden';
const firstText=n=>{
 if(!visible(n))return null;
 const w=document.createTreeWalker(n,NodeFilter.SHOW_TEXT);
 while(w.nextNode()){let t=w.currentNode,i=t.data.search(/\S/);if(i<0||!visible(t.parentElement)||t.parentElement.closest('.sr-only,[aria-hidden=true]')&&t.parentElement.closest('.sr-only'))continue;
 let r=document.createRange();r.setStart(t,i);r.setEnd(t,i+1);let a=r.getBoundingClientRect();if(!a.width||!a.height)continue;
 const cs=getComputedStyle(t.parentElement),c=document.createElement('canvas').getContext('2d');
 c.font=cs.fontWeight+' '+cs.fontSize+' '+cs.fontFamily;
 const mt=c.measureText(t.data[i]),baseline=a.top+mt.fontBoundingBoxAscent;
 return {text:t.data.trim(),x:a.x,y:a.y,w:a.width,h:a.height,baseline,inkTop:baseline-mt.actualBoundingBoxAscent,inkBottom:baseline+mt.actualBoundingBoxDescent,font:cs.fontSize,lineHeight:cs.lineHeight};
 }return null
};
const metric=s=>{const n=q(s);return n?{rect:rect(n),first:firstText(n),text:n.innerText,aria:n.getAttribute('aria-label')}:null};
const title=q('[data-vault-med360-entry=name] span[title]');
const chips=qa('[data-vault-h01-chips] :is([data-vault-r5-context=regime],[data-vault-r5-context=tratamento])').map(n=>{const c=getComputedStyle(n);return {rect:rect(n),icon:rect(n.querySelector('svg')),first:firstText(n),text:n.innerText,padding:[c.paddingTop,c.paddingRight,c.paddingBottom,c.paddingLeft],border:c.borderTopWidth,radius:c.borderTopLeftRadius,weight:c.fontWeight,gap:c.gap,background:c.backgroundColor,color:c.color}});
const rail=q('[data-vault-h01-rail]')||q('button[aria-label^="Ver classificação da receita"]');
const note=q('[data-vault-h01-stock-note]'),stock=q('[data-vault-h01-stock]');
const manufacturer=q('[data-vault-h01-manufacturer]'),ingredient=q('[data-vault-r5-active-ingredient]');
const rn=q('[data-vault-h01-rail-label]');
const railUnwrapped=(()=>{if(!rn)return null;const clone=rn.cloneNode(true);clone.style.cssText='position:absolute!important;visibility:hidden!important;white-space:nowrap!important;inline-size:max-content!important;max-inline-size:none!important;max-height:none!important;min-inline-size:0!important;';clone.textContent=rn.textContent;rail.appendChild(clone);const r=rect(clone);clone.remove();return r.h})();
const rangeRects=n=>{if(!n)return [];const r=document.createRange();r.selectNodeContents(n);return [...r.getClientRects()].filter(a=>a.width>0&&a.height>0).map(a=>({x:a.x,y:a.y,right:a.right,bottom:a.bottom}))};
const name=q('[data-vault-h01-title-line] > span[title]:first-child'),strength=q('[data-vault-h01-strength]'),chevron=q('[data-vault-h01-identity-chevron]');
const out={card:rect(e),title:rect(title),titleFirst:firstText(title),meta:metric('[data-vault-h01-identity-meta]'),ingredient:rect(ingredient),factory:rect(manufacturer),factoryText:manufacturer?.innerText||'',chips,
regime:q('[data-vault-h01-regime]')?.getAttribute('data-vault-h01-regime')||null,
railUnwrapped,railCapacity:rail?rail.clientHeight-parseFloat(getComputedStyle(rail).paddingTop)-parseFloat(getComputedStyle(rail).paddingBottom)-parseFloat(getComputedStyle(rail).gap)-q('[data-vault-h01-rail-info]').getBoundingClientRect().height:null,
nameGlyphs:rangeRects(name),strengthGlyphs:rangeRects(strength),chevron:rect(chevron),menu:rect(q('[data-vault-med360-entry=menu]')),titleLine:rect(q('[data-vault-h01-title-line]')),
doseIcon:rect(q('[data-vault-h01-dose] svg')),stockIcon:rect(q('[data-vault-h01-stock] svg')),
stockStack:rect(q('[data-vault-h01-stock-values]')),
rail:rect(rail),railLabel:metric('[data-vault-h01-rail-label]'),railInfo:rect(q('[data-vault-h01-rail-info]')),railAria:rail?.getAttribute('aria-description'),railName:rail?.getAttribute('aria-label'),railOrigin:rail?.getAttribute('data-vault-h01-rail-origin'),railGlyphs:(()=>{const n=q('[data-vault-h01-rail-label]');if(!n)return [];const w=document.createTreeWalker(n,NodeFilter.SHOW_TEXT),out=[];while(w.nextNode()){const t=w.currentNode;if(!t.textContent.trim())continue;const rr=document.createRange();rr.selectNodeContents(t);for(const a of rr.getClientRects())if(a.width&&a.height)out.push({x:a.x,y:a.y,right:a.right,bottom:a.bottom,font:getComputedStyle(t.parentElement).fontSize});}return out;})(),
dose:metric('[data-vault-h01-dose]'),stock:metric('[data-vault-h01-stock]'),doseLabel:metric('[data-vault-h01-dose] [data-vault-h01-fact-label]'),stockLabel:metric('[data-vault-h01-stock] [data-vault-h01-fact-label]'),doseValue:metric('[data-vault-h01-dose] [data-vault-h01-fact-value]'),stockValue:metric('[data-vault-h01-stock] [data-vault-h01-fact-value]'),
strip:metric('[data-vault-h01-aligned-strip]'),note:metric('[data-vault-h01-stock-note]'),noteInStock:!!note&&!!stock?.contains(note),
action:metric('[data-vault-r4-main-action] > button,[data-vault-h01-completed]'),panel:metric('[data-vault-r5-operational]'),
overflow:e.scrollWidth>e.clientWidth+1,outside:[],text:e.innerText};
for(const n of qa('[data-vault-h01-identity-meta],[data-vault-h01-manufacturer],[data-vault-h01-chips] button,[data-vault-h01-fact-label],[data-vault-h01-fact-value],[data-vault-h01-stock-note]')){
 if(!visible(n))continue;let r=rect(n),a=out.card;
 if(r.x<a.x-1||r.right>a.right+1||r.y<a.y-1||r.bottom>a.bottom+1||n.scrollWidth>n.clientWidth+2&&getComputedStyle(n).display!=='inline')out.outside.push(n.innerText);
}
return out
}"""

def check(g,kind,mode):
    errors=[]
    def ok(v,msg):
        if not v: errors.append(msg)
    def baseline(a,b):
        return a and b and a.get('first') and b.get('first') and abs(a['first']['baseline']-b['first']['baseline'])<=2
    ok(not g['overflow'] and not g['outside'],'content overflow '+str(g['outside']))
    ok(g['title'] and g['chips'] and abs(g['title']['x']-g['chips'][0]['rect']['x'])<=2,'title/chip X')
    if g['meta'] and g['title']:
        ok(abs(g['meta']['rect']['x']-g['title']['x'])<=2,'title/meta X')
    if g['factory'] and g['title']:
        if not g['ingredient'] or g['factory']['y']>g['ingredient']['bottom']-1:
            ok(abs(g['factory']['x']-g['title']['x'])<=2,'factory wrapped X')
    if kind=='factory_only':ok(not g['ingredient'] and g['factory'],'factory without ingredient')
    if kind=='no_factory':ok(not g['factory'],'unexpected factory')
    if kind=='unknown':
        ok((g['stockValue'] or g['stock']) and '—' in (g['stockValue'] or g['stock'])['text'],'unknown must be dash')
        ok('Estoque não registrado' in (g['strip']['aria'] or ''),'unknown accessible meaning')
    if kind=='low':ok(g['note'] and g['noteInStock'] if mode=='comfort' else not g['note'],'low stock estimate location')
    if kind in ('drops_period','drops_sos','capsules_positive'):
        expected={'drops_period':'115 gotas','drops_sos':'73 gotas','capsules_positive':'17 cáps.'}[kind]
        ok(expected in (g['stockValue'] or g['stock'])['text'],'physical quantity/unit missing: '+expected)
    if kind=='drops_unknown':ok('—' in (g['stockValue'] or g['stock'])['text'] and 'Estoque não registrado' in (g['strip']['aria'] or ''),'unknown drop balance')
    if kind=='drops_negative':ok('-3' in (g['stockValue'] or g['stock'])['text'],'negative drops not preserved')
    if g['note']:
        ok(g['noteInStock'],'stock note outside stock')
        if mode=='comfort' and g['stockValue']:
            ok(-0.5<=g['note']['rect']['y']-g['stockValue']['rect']['bottom']<=4,'estimate must immediately follow quantity')
            ok(g['stockStack'] and g['note']['rect']['bottom']<=g['stockStack']['bottom']+1,'estimate outside value stack')
    if mode=='comfort' and g['strip'] and g['doseLabel'] and g['stockLabel']:
        strip=g['strip']['rect'];top=min(g['doseLabel']['rect']['y'],g['stockLabel']['rect']['y'])
        bottom=max((g[k]['rect']['bottom'] for k in ('doseValue','stockValue','note') if g[k]),default=top)
        ok(top-strip['y']>=1 and strip['bottom']-bottom>=1,'operational balanced padding missing')
        ok(abs((top-strip['y'])-(strip['bottom']-bottom))<=2,'operational padding imbalance')
    if g['chevron']:
        ch=g['chevron'];line=g['titleLine'];menu=g['menu']
        ok(ch['w']>0 and ch['h']>0 and line and ch['x']>=line['x']-1 and ch['right']<=line['right']+1,'title chevron absent or clipped')
        def overlaps(a,b):
            return min(a['right'],b['right'])-max(a['x'],b['x'])>1 and min(a['bottom'],b['bottom'])-max(a['y'],b['y'])>1
        ok(not any(overlaps(ch,r) for r in g['nameGlyphs']+g['strengthGlyphs']),'chevron overlaps name/strength')
        ok(not any(overlaps(a,b) for a in g['nameGlyphs'] for b in g['strengthGlyphs']),'name and strength overlap')
        ok(not menu or not overlaps(ch,menu),'chevron overlaps independent menu')
    else:ok(False,'title chevron absent')
    if g['chips']:
        a=g['chips'][0]
        for b in g['chips'][1:]:
            for k in ('padding','border','radius','weight','gap'):
                ok(a[k]==b[k],'chip style mismatch '+k)
            if abs(a['rect']['y']-b['rect']['y'])<=2:
                ok(a['first'] and b['first'] and abs(a['first']['baseline']-b['first']['baseline'])<=2,'chip baseline')
        ok(a['background'] not in ('rgba(0, 0, 0, 0)','transparent'),'transparent regime')
    if mode=='comfort':
        ok(baseline(g['doseLabel'],g['stockLabel']),'dose/stock label baseline')
        ok(baseline(g['doseValue'],g['stockValue']),'dose/stock first glyph baseline')
    else:
        ok(baseline(g['dose'],g['stock']),'compact first glyph baseline')
    if g['action']:
        ok(g['action']['rect']['h']>=43,'CTA under 44px')
        if mode=='comfort' and g['panel']:
            a,b=g['action']['rect'],g['panel']['rect']
            ok(abs(a['y']+a['h']/2-b['y']-b['h']/2)<=3,'CTA panel center')
        if mode=='compact' and g['stock']:
            # Compact intentionally uses display:contents for its operational group.
            # Its action occupies a separate track, not a painted panel.
            ok(g['action']['rect']['x']>=g['stock']['rect']['right']-1,'compact CTA track overlap')
    if g['rail']:
        a,b,c=g['rail'],g['railLabel'],g['railInfo']
        ok(b and c,'rail label/info missing')
        if b and c:
            r=b['rect'];ok(r['y']>=a['y']-1 and r['bottom']<=a['bottom']+1 and r['x']>=a['x']-1 and r['right']<=a['right']+1,'rail label clipped')
            ok(bool(g['railGlyphs']) and all(x['x']>=a['x']-1 and x['right']<=a['right']+1 and x['y']>=a['y']-1 and x['bottom']<=c['y']+1 and float(x['font'].rstrip('px'))>=(9 if mode=='compact' else 10) for x in g['railGlyphs']),'rail glyph clipping/size')
            ok(' '.join(b['text'].split()).casefold()==(g['railName'] or '').removeprefix('Ver classificação da receita: ').casefold(),'full visible regulatory label differs from accessible name')
            ok(r['bottom']<=c['y']+1,'rail label overlaps info')
            if g['railGlyphs']:
                gl=min(t['x'] for t in g['railGlyphs']);gr=max(t['right'] for t in g['railGlyphs'])
                gt=min(t['y'] for t in g['railGlyphs']);gb=max(t['bottom'] for t in g['railGlyphs'])
                ok(abs((gl+gr)/2-(a['x']+a['right'])/2)<=1.5,'rail actual glyph transverse center')
                ok(abs((gt+c['bottom'])/2-(a['y']+a['bottom'])/2)<=2,'rail actual glyph/info composition center')
                ok(1<=c['y']-gb<=5,'rail actual glyph/info spacing')
            # Owner physical mandate supersedes centering label alone: center the
            # full label+info composition, while preserving the original 2px limit.
            ok(abs((r['y']+c['bottom'])/2-(a['y']+a['h']/2))<=2,'rail text/info composition not centered')
            ok(abs(r['x']+r['w']/2-a['x']-a['w']/2)<=1.5,'rail transverse label center')
            ok(abs(c['x']+c['w']/2-a['x']-a['w']/2)<=1.5,'rail transverse icon center')
            ok(2<=c['y']-r['bottom']<=5,'rail info spacing')
            ok(r['y']-a['y']>=1 and a['bottom']-c['bottom']>=1,'rail end clearance')
            if mode=='compact' and g['railUnwrapped']<=g['railCapacity']+0.25:
                ok(len(g['railGlyphs'])==1,'compact rail wrapped despite available space')
            if mode=='comfort':ok(len(g['railGlyphs'])==1,'comfort rail must stay one line')
            ok(not any(k in b['text'].upper() for k in ('CAT.','CAD.')),'technical suffix')
        if g['railOrigin']=='declared':ok('não confirmada oficialmente' in (g['railAria'] or ''),'declared promoted')
        if kind in ('b2','b1'):
            expected='notificação b2' if kind=='b2' else 'notificação b'
            ok(' '.join((b or {}).get('text','').split()).casefold()==expected and g['railOrigin'] in ('official','catalog-review'),'catalogue B1/B2 distinction lost')
    return errors

def screenshot_unobscured(p,c,path):
    """Capture the actual card with no fixed header/footer occlusion.
    Keep width/font unchanged; increase only vertical viewport for long cards."""
    before=p.viewport_size
    try:
        needed=c.evaluate("""e=>{const h=document.querySelector('.vault-h01-medications-header'),n=document.querySelector('nav.vault-bottom-nav');return Math.ceil(e.getBoundingClientRect().height+(h?.getBoundingClientRect().height||0)+(n?.getBoundingClientRect().height||0)+64)}""")
        if before and needed>before['height']:p.set_viewport_size({'width':before['width'],'height':needed})
        c.evaluate("""e=>{e.scrollIntoView({block:'center',behavior:'instant'});const h=document.querySelector('.vault-h01-medications-header'),n=document.querySelector('nav.vault-bottom-nav');const r=e.getBoundingClientRect(),top=h?.getBoundingClientRect().bottom||0,bottom=n?.getBoundingClientRect().top||innerHeight;if(r.top<top+6)window.scrollBy(0,r.top-top-6);else if(r.bottom>bottom-6)window.scrollBy(0,r.bottom-bottom+6)}""")
        p.wait_for_timeout(150)
        visible=c.evaluate("""e=>{const r=e.getBoundingClientRect(),h=document.querySelector('.vault-h01-medications-header'),n=document.querySelector('nav.vault-bottom-nav');return r.top>=(h?.getBoundingClientRect().bottom||0)-1&&r.bottom<=(n?.getBoundingClientRect().top||innerHeight)+1&&[r.top+2,r.bottom-2].every(y=>e.contains(document.elementFromPoint(r.left+r.width/2,y)))}""")
        x.require(visible,'screenshot would be covered by fixed chrome')
        c.screenshot(path=str(path),animations='disabled',timeout=15000)
    finally:
        if before and p.viewport_size!=before:p.set_viewport_size(before)

def check_compact_tracks(rows):
    errors=[]
    ref=rows.get('normal')
    if not ref:return ['normal track reference missing']
    for kind,g in rows.items():
        for key in ('doseIcon','stockIcon','action'):
            def box(a):
                return (a.get('rect') if key=='action' else a) if a else None
            a,b=box(g.get(key)),box(ref.get(key))
            if a and b:
                dx=(a['x']-g['card']['x'])-(b['x']-ref['card']['x'])
                if abs(dx)>2:errors.append(f'{kind}: {key} X differs {dx:.3f}px')
        if g.get('doseIcon') and g.get('stockIcon') and abs(g['doseIcon']['y']-g['stockIcon']['y'])>2:errors.append(f'{kind}: icon Y mismatch')
        if g.get('title') and g.get('doseIcon') and abs(g['title']['x']-g['doseIcon']['x'])>2:errors.append(f'{kind}: dose icon/title axis mismatch')
    return errors

def main():
    a=argparse.ArgumentParser();a.add_argument('--out',type=Path,required=True);a.add_argument('--evidence',type=Path,required=True);a.add_argument('--sha',required=True);a.add_argument('--baseline',action='store_true');a.add_argument('--probe',action='store_true');args=a.parse_args()
    x.q.ROOT=args.out.resolve();x.require((x.q.ROOT/'index.html').is_file(),'real export missing');args.evidence.mkdir(parents=True,exist_ok=True)
    rows=fixtures();server=x.q.ThreadingHTTPServer(('127.0.0.1',8765),x.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
    report={'sha':args.sha,'baseline':args.baseline,'cases':{},'failures':{},'fixtures':list(rows),'baselineMethod':'Range first rendered glyph + Canvas fontBoundingBoxAscent; ink extents recorded separately'}
    try:
      with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        for width in ([390] if args.probe else x.WIDTHS):
          for auth in (['legacy'] if args.probe else ('legacy','premium')):
            x.AUTH_MODE=auth;ctx=x.q.new_context(browser,width);p=ctx.new_page();key=f'{width}-{auth}'
            try:
              n=len(x.ENROLL_READS);p.clock.install(time=datetime.fromisoformat(DAY+'T12:00:00').replace(tzinfo=ZoneInfo('America/Sao_Paulo')))
              x.q.login(p);x.h.seed_fixture(p);x.seed_device(p);p.goto(x.q.ORIGIN+'/saude/medicamentos');x.q.wait_nav(p);expect(x.h.card(p,x.h.NAMES['normal'])).to_be_visible(timeout=45000)
              p.get_by_role('button',name='Lista',exact=True).click();x.check_modal(p,auth);x.require(auth in x.ENROLL_READS[n:],'authority RPC not observed')
              # Exercise the actual progressive-list control, never alter production pagination.
              import re
              for _ in range(len(rows)):
                more=p.get_by_role('button',name=re.compile(r'^Mostrar mais \d+ medicamentos$'))
                if not more.count():break
                more.first.click()
              expect(p.locator('article[data-vault-medication-flow="true"]')).to_have_count(len(rows),timeout=15000)
              for scale in ([1] if args.probe else (1,1.25)):
                for mode,label in [('compact','Compactos'),('comfort','Conforto')]:
                  x.scale_text(p,1);p.get_by_role('button',name=label,exact=True).click();expect(x.h.card(p,x.h.NAMES['normal']).locator(f'[data-vault-executive-density="{mode}"]')).to_be_visible();x.scale_text(p,scale);p.wait_for_timeout(180)
                  cell=f'{key}-{scale}-{mode}';report['cases'][cell]={}
                  for kind in rows:
                    try:
                      c=x.h.card(p,x.h.NAMES[kind]);expect(c).to_be_visible(timeout=10000);g=c.evaluate(JS);report['cases'][cell][kind]=g
                      if not args.baseline:
                        errors=check(g,kind,mode)
                        if errors:report['failures'][cell+'-'+kind]=errors
                      if kind=='normal' or (width==390 and scale==1 and auth=='legacy'):
                        screenshot_unobscured(p,c,args.evidence/(cell+'-'+kind+'.png'))
                    except Exception as exc:report['failures'][cell+'-'+kind]=[str(exc),traceback.format_exc()]
                  if mode=='compact' and not args.baseline:
                    track_errors=check_compact_tracks(report['cases'][cell])
                    if track_errors:report['failures'][cell+'-track']=track_errors
                    # Ordinary standard-size rails must be single-line. Only the
                    # exceptional long label and enlarged text may require wrapping.
                    if scale==1:
                        for kind in rows:
                            g=report['cases'][cell].get(kind)
                            if g and len(g['railGlyphs'])!=1:
                                report['failures'].setdefault(cell+'-'+kind,[]).append('ordinary standard-scale rail not single-line')
                  print('POLISH',cell,'FAIL' if any(k.startswith(cell+'-') for k in report['failures']) else 'PASS',flush=True)
                  (args.evidence/'partial.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
            except Exception as exc:report['failures'][key]=[str(exc),traceback.format_exc()]
            finally:ctx.close()
        browser.close()
    finally:server.shutdown()
    count=2 if args.probe else 32
    if len(report['cases'])!=count or any(len(c)!=len(rows) for c in report['cases'].values()):report['failures']['coverage']=['incomplete matrix']
    report['status']='FAIL' if report['failures'] else 'PASS'
    (args.evidence/'measurements.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
    print('POLISH RESULT',report['status'],len(report['cases']),len(report['failures']),flush=True)
    raise SystemExit(report['status']!='PASS')
if __name__=='__main__':main()
))
                if not more.count():break
                more.first.click()
              x.require(p.locator('article[data-vault-medication-flow="true"]').count()==len(rows),'fixture count after progressive reveal')
              for scale in ([1] if args.probe else (1,1.25)):
                for mode,label in [('compact','Compactos'),('comfort','Conforto')]:
                  x.scale_text(p,1);p.get_by_role('button',name=label,exact=True).click();expect(x.h.card(p,x.h.NAMES['normal']).locator(f'[data-vault-executive-density="{mode}"]')).to_be_visible();x.scale_text(p,scale);p.wait_for_timeout(180)
                  cell=f'{key}-{scale}-{mode}';report['cases'][cell]={}
                  for kind in rows:
                    try:
                      c=x.h.card(p,x.h.NAMES[kind]);expect(c).to_be_visible(timeout=10000);g=c.evaluate(JS);report['cases'][cell][kind]=g
                      if not args.baseline:
                        errors=check(g,kind,mode)
                        if errors:report['failures'][cell+'-'+kind]=errors
                      if kind=='normal' or (width==390 and scale==1 and auth=='legacy'):
                        screenshot_unobscured(p,c,args.evidence/(cell+'-'+kind+'.png'))
                    except Exception as exc:report['failures'][cell+'-'+kind]=[str(exc),traceback.format_exc()]
                  if mode=='compact' and not args.baseline:
                    track_errors=check_compact_tracks(report['cases'][cell])
                    if track_errors:report['failures'][cell+'-track']=track_errors
                    # Ordinary standard-size rails must be single-line. Only the
                    # exceptional long label and enlarged text may require wrapping.
                    if scale==1:
                        for kind in rows:
                            g=report['cases'][cell].get(kind)
                            if g and len(g['railGlyphs'])!=1:
                                report['failures'].setdefault(cell+'-'+kind,[]).append('ordinary standard-scale rail not single-line')
                  print('POLISH',cell,'FAIL' if any(k.startswith(cell+'-') for k in report['failures']) else 'PASS',flush=True)
                  (args.evidence/'partial.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
            except Exception as exc:report['failures'][key]=[str(exc),traceback.format_exc()]
            finally:ctx.close()
        browser.close()
    finally:server.shutdown()
    count=2 if args.probe else 32
    if len(report['cases'])!=count or any(len(c)!=len(rows) for c in report['cases'].values()):report['failures']['coverage']=['incomplete matrix']
    report['status']='FAIL' if report['failures'] else 'PASS'
    (args.evidence/'measurements.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
    print('POLISH RESULT',report['status'],len(report['cases']),len(report['failures']),flush=True)
    raise SystemExit(report['status']!='PASS')
if __name__=='__main__':main()
