#!/usr/bin/env python3
"""Independent approved-concept gate; not a replacement for R4 or native acceptance.

Source: owner-approved 1795884254425.png, 1080 x 3273,
SHA256 49691de5cccbd8ead507dc22cb49d3323bb01475af1c0bec8cfb30e379f9be1a.
Landmarks manually read in original pixels (rounded to nearest 2px).
Comparison uses relative card coordinates, not chat viewport scale. All records
below are synthetic. 44px hit target is intentionally larger than painted face.
"""
import argparse, json, threading, traceback
from pathlib import Path
from datetime import datetime
from zoneinfo import ZoneInfo
from playwright.sync_api import sync_playwright, expect
import qa_h01_recovery as x

REFERENCE = {
    'source':'1795884254425.png',
    'sha256':'49691de5cccbd8ead507dc22cb49d3323bb01475af1c0bec8cfb30e379f9be1a',
    'size':[1080,3273],
    'comfort':{'card':[64,498,1016,973],'railRight':127,'titleX':270,'iconX':151,
               'iconWidth':96,'action':[784,848,974,937],'panel':[270,836,983,950],
               'stockDividerX':514,'stockCenterX':642,'recipeY':704,'docsY':760},
    'compact':{'card':[64,1796,1016,2059],'railRight':127,'titleX':260,'iconX':151,
               'iconWidth':84,'action':[799,1939,983,2026],'stockIconX':534},
}
# Explicit bounded approximation: bitmap reference is not an inspectable Figma
# file. 3px rounding on source, plus ~8px allowance for native fonts/icons.
# At 320/360 or 125% font, accessibility/wrapping takes precedence over height;
# no absolute height limit for long, exceptional, or enlarged text.
TOL = {'rail':.022,'axis':.025,'icon':.025,'actionWidth':.026,'faceHeight':.016,
       'cardHeight':.045,'stockTrack':.045,'panelRight':.025}
DAY='2026-11-28'
def fixtures():
    rows=x.fixtures(DAY)
    names={'normal':'QA ALFA','ignored':'QA BETA','taken':'QA GAMA'}
    for kind,name in names.items():
        m=rows[kind];m['nome']=name;x.h.NAMES[kind]=name
        m['dosagem']='1 mg';m['laboratorio_etiqueta']={'normal':'Lab A','ignored':'EMS','taken':'Lab C'}[kind]
        ref=m['catalog_snapshot']['reference'];ref['canonicalName']=name
        m['catalog_snapshot']['lookup_key']=name.lower()
        ingredient={'normal':'cloridrato de composto A','ignored':'cloridrato de composto B','taken':'cloridrato de composto C'}[kind]
        ref['activeIngredients']=[ingredient];ref['regulatoryRules'][0]['substance']=ingredient
        if kind=='ignored':
            doc=dict(x.q.TABLES['documents'][0]);doc.update(id=x.h.uid(6,909),entidade_id=m['id'])
            m['document_id']=doc['id'];x.q.TABLES['documents'].append(doc)
        if kind=='taken':
            # Incomplete product presentation with applicable independent class.
            # No medication-specific exception or clinical claim.
            ref['presentations']=[];m['tipo_receita']='amarela'
            ref['regulatoryRules'][0].update(prescriptionModelCode='notificacao_a',prescriptionModel='Notificação A',vaultPrescriptionType='amarela',regulatoryClass='QA A')
    for t in x.q.TABLES['tratamentos']:
        if t['id']==x.q.TREAT_A:t['nome']='Tratamento QA'
    return rows

def observe(c):
    return c.evaluate("""e=>{
      const q=s=>e.querySelector(s), rect=n=>{if(!n)return null;let r=n.getBoundingClientRect();return {x:r.x,y:r.y,w:r.width,h:r.height,right:r.right,bottom:r.bottom,cx:r.x+r.width/2,cy:r.y+r.height/2}};
      const action=q('[data-vault-r4-main-action]>button,[data-vault-h01-completed]');
      const style=action?getComputedStyle(action,'::before'):null;
      const title=q('[data-vault-med360-entry=name]>span:first-child'), meta=q('[data-vault-h01-identity-meta]');
      const ingredient=q('[data-vault-r5-active-ingredient]'),badge=q('[data-vault-h01-manufacturer]');
      const boxes={card:rect(e),rail:rect(e.firstElementChild),title:rect(title),meta:rect(meta),ingredient:rect(ingredient),badge:rect(badge),icon:rect(q('[data-vault-med-flow-icon]')),dose:rect(q('[data-vault-h01-dose]')),stock:rect(q('[data-vault-h01-stock]')),doseIcon:rect(q('[data-vault-h01-dose] svg')),stockIcon:rect(q('[data-vault-h01-stock] svg')),action:rect(action),panel:rect(q('[data-vault-r5-operational]')),recipe:rect(q('[data-vault-v34x-receita-cadastro]')),docs:rect(q('[data-vault-r5-comfort-context]')),chips:rect(q('[data-vault-h01-chips]')),doseValue:rect(q('[data-vault-h01-dose] [data-vault-h01-fact-value]')),stockValue:rect(q('[data-vault-h01-stock] [data-vault-h01-fact-value]'))};
      return {...boxes,face:style&&{content:style.content,height:parseFloat(style.height),background:style.backgroundColor,radius:style.borderRadius},actionText:action?.innerText,railText:e.firstElementChild?.innerText,railVisible:q('[data-vault-h01-rail-label]')?.innerText.replace(/\s+/g,' ').trim(),railOrigin:q('[data-vault-h01-rail]')?.getAttribute('data-vault-h01-rail-origin'),railDescription:q('[data-vault-h01-rail]')?.getAttribute('aria-description'),badgeText:badge?.innerText,badgeColor:badge&&getComputedStyle(badge).color,badgeFactory:!!badge?.querySelector('[data-vault-guardian-factory]'),facts:q('[data-vault-h01-aligned-strip]')?.innerText,aria:q('[data-vault-h01-aligned-strip]')?.getAttribute('aria-label'),stockValueLineHeight:parseFloat(getComputedStyle(q('[data-vault-h01-stock] [data-vault-h01-fact-value]')||action).lineHeight),labelOverflow:!!action&&action.scrollWidth>action.clientWidth+1,bodyOverflow:e.scrollWidth>e.clientWidth+1};
    }""")

def validate(row,mode,width,scale,kind):
    errors=[]
    def req(ok,key):
        if not ok:errors.append(key)
    def near(a,b,tol,key):req(abs(a-b)<=tol,f'{key}: {a:.4f} expected {b:.4f} ± {tol:.4f}')
    c=row['card'];w=c['w'];r=REFERENCE[mode];rw=r['card'][2]-r['card'][0]
    norm=lambda x:(x-c['x'])/w
    refnorm=lambda x:(x-r['card'][0])/rw
    req(row['action'] and row['action']['h']>=43 and row['action']['w']>=43,'44px accessible CTA')
    req(not row['labelOverflow'] and not row['bodyOverflow'],'overflow')
    req(row['badgeFactory'],'Factory icon preserved')
    req(row['badge']['w']>row['ingredient']['h'],'Factory label present')
    if row['face'] and row['action']:
        req(row['face']['content']!='none' and 0<row['face']['height']<row['action']['h'],'painted face independent of accessible area')
    else:req(False,'missing painted face')
    if mode=='comfort' and row['stockValue']:
        req(row['stockValue']['h']<=row['stockValueLineHeight']+2,'quantity and unit on one line')
    if kind=='ignored':req('Ignorada' in row['facts'] and 'Dose ignorada' not in row['facts'] and 'Dose ignorada' in row['aria'],'short visual ignored with original factual aria')
    if kind=='taken':
        # A documentary class can outrank the matching personal declaration
        # visually, but does not establish applicability or official confirmation.
        description=(row['railDescription'] or '').casefold()
        req(row['railOrigin']=='catalog-review'
            and (row['railVisible'] or '').casefold()=='notificação a'
            and 'classe documentada no catálogo; aplicabilidade ao cadastro não confirmada.' in description
            and 'não representa confirmação oficial' in description
            and 'referência do catálogo: notificação a' in description
            and 'conferir aplicabilidade' in description
            and 'documento de receita' in description
            and 'cad.' not in row['railText'].casefold()
            and 'cat.' not in row['railText'].casefold(),
            'applicable catalogue class outranks matching personal declaration')
    # Proportions at standard readable widths; other cells remain real structural checks.
    if scale==1 and width>=390:
        near(row['rail']['w']/w,refnorm(r['railRight']),TOL['rail'],'rail width')
        near(norm(row['title']['x']),refnorm(r['titleX']),TOL['axis'],'identity axis')
        near(norm(row['icon']['x']),refnorm(r['iconX']),TOL['icon'],'icon axis')
        near(row['icon']['w']/w,r['iconWidth']/rw,TOL['icon'],'icon proportion')
        near(row['action']['w']/w,(r['action'][2]-r['action'][0])/rw,TOL['actionWidth'],'CTA width')
        near(row['face']['height']/w,(r['action'][3]-r['action'][1])/rw,TOL['faceHeight'],'painted CTA height')
        if kind in ('normal','ignored'):
            near(c['h']/w,(r['card'][3]-r['card'][1])/rw,TOL['cardHeight'],'ordinary card density')
            req(abs(row['ingredient']['cy']-row['badge']['cy'])<=5,'Factory inline')
            req(row['badge']['x']>=row['ingredient']['right']+3,'Factory visual separation')
        if mode=='compact':
            near(norm(row['stockIcon']['x']),refnorm(r['stockIconX']),TOL['stockTrack'],'compact stock icon track')
        else:
            near(norm(row['panel']['x']),refnorm(r['panel'][0]),TOL['axis'],'panel left')
            near(norm(row['panel']['right']),refnorm(r['panel'][2]),TOL['panelRight'],'panel right')
            req(abs(row['doseValue']['y']-row['stockValue']['y'])<=2,'value baseline')
            if kind in ('normal','ignored'):
                req(row['recipe'] and row['docs'],'recipe and document row')
                req(5<=row['docs']['y']-row['recipe']['bottom']<=11,'recipe to links gap')
                req(5<=row['panel']['y']-row['docs']['bottom']<=11,'links to panel gap')
    return errors

def main():
    a=argparse.ArgumentParser();a.add_argument('--out',type=Path,required=True);a.add_argument('--evidence',type=Path,required=True);a.add_argument('--sha',required=True);a.add_argument('--probe',action='store_true');args=a.parse_args()
    x.q.ROOT=args.out.resolve();x.require((x.q.ROOT/'index.html').is_file(),'real export missing');args.evidence.mkdir(parents=True,exist_ok=True)
    fixtures();server=x.q.ThreadingHTTPServer(('127.0.0.1',8765),x.Server);threading.Thread(target=server.serve_forever,daemon=True).start()
    report={'sha':args.sha,'reference':REFERENCE,'tolerances':TOL,'cases':{},'failures':{}}
    try:
      with sync_playwright() as pw:
        browser=pw.chromium.launch(headless=True)
        for width in ([390] if args.probe else x.WIDTHS):
          for auth in (['legacy'] if args.probe else ('legacy','premium')):
            x.AUTH_MODE=auth;ctx=x.q.new_context(browser,width);p=ctx.new_page();key=f'{width}-{auth}'
            try:
              n=len(x.ENROLL_READS);p.clock.install(time=datetime.fromisoformat(DAY+'T12:00:00').replace(tzinfo=ZoneInfo('America/Sao_Paulo')))
              x.q.login(p);x.h.seed_fixture(p);x.seed_device(p);p.goto(x.q.ORIGIN+'/saude/medicamentos');x.q.wait_nav(p);expect(x.h.card(p,x.h.NAMES['normal'])).to_be_visible(timeout=45000)
              p.get_by_role('button',name='Lista',exact=True).click();x.check_modal(p,auth,automatic_stock=True);x.require(auth in x.ENROLL_READS[n:],'authority RPC not observed')
              for scale in ([1] if args.probe else (1,1.25)):
                for mode,label in [('compact','Compactos'),('comfort','Conforto')]:
                  x.scale_text(p,1);p.get_by_role('button',name=label,exact=True).click();expect(x.h.card(p,x.h.NAMES['normal']).locator(f'[data-vault-executive-density="{mode}"]')).to_be_visible();x.scale_text(p,scale)
                  cell=f'{key}-{scale}-{mode}';report['cases'][cell]={}
                  for kind in ('normal','ignored','taken'):
                    c=x.h.card(p,x.h.NAMES[kind]);c.evaluate("e=>e.scrollIntoView({block:'center',behavior:'instant'})");p.wait_for_timeout(250)
                    row=observe(c);report['cases'][cell][kind]=row
                    errors=validate(row,mode,width,scale,kind)
                    if errors:report['failures'][cell+'-'+kind]=errors
                    c.screenshot(path=str(args.evidence/f'{cell}-{kind}.png'),animations='disabled')
                  print('DESIGN',cell,'FAIL' if any(k.startswith(cell+'-') for k in report['failures']) else 'PASS',flush=True)
                  (args.evidence/'design-partial.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
            except Exception as exc:report['failures'][key]=[str(exc),traceback.format_exc()];print('DESIGN ERROR',key,str(exc),flush=True)
            finally:ctx.close()
        browser.close()
    finally:server.shutdown()
    report['status']='FAIL' if report['failures'] else 'PASS'
    report['expectedCells']=2 if args.probe else 32
    if len(report['cases'])!=report['expectedCells']:report['status']='FAIL';report['failures']['coverage']=['incomplete cells']
    (args.evidence/'design-measurements.json').write_text(json.dumps(report,indent=2,ensure_ascii=False))
    print('DESIGN RESULT',report['status'],len(report['cases']),json.dumps(report['failures'],ensure_ascii=False),flush=True)
    raise SystemExit(report['status']!='PASS')
if __name__=='__main__':main()
