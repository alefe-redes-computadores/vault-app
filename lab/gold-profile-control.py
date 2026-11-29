import sys, re
import qa_browser as q
from playwright.sync_api import expect

def profile_b_exact(p):
    q.login(p,profile=q.NAME_B)
    p.goto(q.ORIGIN+'/saude/medicamentos')
    q.wait_nav(p)
    beta=p.get_by_role('button',name=f'Abrir Gaveta de medicamentos de {q.MEDNAME_B}',exact=True)
    alfa=p.get_by_role('button',name=f'Abrir Gaveta de medicamentos de {q.MEDNAME_A}',exact=True)
    expect(beta).to_have_count(1,timeout=45000)
    expect(beta).to_be_visible()
    expect(alfa).to_have_count(0)
    q.require(q.MEDNAME_A not in p.locator('body').inner_text(),'foreign person record visible in list')
    beta.click()
    sheet=p.locator('[data-vault-med360-sheet]')
    expect(sheet).to_be_visible(timeout=15000)
    expect(sheet.get_by_text(q.MEDNAME_B,exact=False).first).to_be_visible()
    q.require(q.MEDNAME_A not in sheet.inner_text(),'foreign person record visible in drawer')
    p.keyboard.press('Escape')
    expect(sheet).to_have_count(0)
    p.goto(q.ORIGIN+'/saude/medicamentos/detalhes?id='+q.MED_B)
    expect(p.get_by_text(q.MEDNAME_B,exact=True).first).to_be_visible(timeout=45000)
    p.goto(q.ORIGIN+'/saude/medicamentos/detalhes?id='+q.MED_A)
    expect(p.get_by_text('Medicamento não encontrado',exact=False).first).to_be_visible(timeout=30000)
    expect(p.get_by_text('Voltar aos medicamentos',exact=True)).to_be_visible(timeout=30000)
    expect(p.get_by_role('button',name='Editar medicamento')).to_have_count(0)
    q.require(q.MEDNAME_A not in p.locator('body').inner_text(),'foreign person record visible via direct detail')

q.CASES=[('PROFILE-B',['GX-06','STB-07'],profile_b_exact,'Actual integrated drawer label; Beta only, actual drawer, own detail, foreign direct detail denied; synthetic loopback, not real RLS')]
sys.exit(q.main())
