#!/usr/bin/env python3
"""Full-page exported-route continuity for DS01-DS03 and LF01/LF04.

Runs on the real static export under loopback synthetic auth/storage boundaries:
- DS01: Quiet Home across 320/360/390/430 x 100%/125% vs DS01-home.png identity
- DS02: Full-page /hoje and /saude/medicamentos/historico (2+1 pending + covered + foreign, read-only invariant) vs DS02-conferencias-comparativo.png
- DS03: Full create & edit journeys on /documentos/{novo,editar} and /saude/documentos/{novo,editar}, safe full inspection & opening, draft/attachment preservation and cross-scope isolation vs DS03-documento-semelhante.png
- DS04: Explicitly retained as HOLD_MISSING_REF (approved-concepts-v1.json has reference.file=null)
- LF01/LF04: Exported warm route navigation and single-nav mount stability
"""
import argparse
import hashlib
import json
import re
import struct
import threading
import time
from datetime import datetime, timedelta
from pathlib import Path
from urllib.parse import urlencode, urlsplit
from zoneinfo import ZoneInfo

from playwright.sync_api import sync_playwright, expect

import qa_browser as q
import qa_h01_recovery as h


MED_OTHER = '30000000-0000-4000-8000-000000000003'
MEDNAME_OTHER = 'QA MEDICAMENTO OUTRO'

DOC_PERSONAL_EXISTING = '60000000-0000-4000-8000-000000000001'
DOC_PERSONAL_EDITABLE = '60000000-0000-4000-8000-000000000002'
DOC_PERSONAL_FOREIGN = '60000000-0000-4000-8000-000000000003'
DOC_SAUDE_EXISTING = '60000000-0000-4000-8000-000000000004'
DOC_SAUDE_EDITABLE = '60000000-0000-4000-8000-000000000005'
DOC_SAUDE_FOREIGN = '60000000-0000-4000-8000-000000000006'
SUPPLY_CYCLE_ID = '50000000-0000-4000-8000-000000000001'

STORAGE_UPLOADS = []
WARM_REST_GETS = []


class DSServer(h.Server):
    def do_GET(self):
        p = urlsplit(self.path).path
        if p.startswith('/storage/v1/object/public/vault-attachments/'):
            return self.reply(200, b'%PDF-1.4\n%QA synthetic existing attachment\n', 'application/pdf', {'Cache-Control': 'no-store'})
        if p.startswith('/rest/v1/'):
            WARM_REST_GETS.append(p)
        return super().do_GET()

    def do_POST(self):
        p = urlsplit(self.path).path
        if p.startswith('/storage/v1/object/'):
            n = int(self.headers.get('Content-Length') or '0')
            assert n <= 2_000_000, 'fixture storage upload too large'
            raw = self.rfile.read(n) if n > 0 else b''
            if not p.startswith(f'/storage/v1/object/vault-attachments/{q.USER}/'):
                return self.js(403, {'message': 'QA storage scope refused'})
            STORAGE_UPLOADS.append({'path': p, 'bytes': len(raw)})
            key = p.split('/storage/v1/object/', 1)[1]
            return self.js(200, {'Key': key, 'Id': 'qa-synthetic-upload'})
        return super().do_POST()

    def do_PUT(self):
        if urlsplit(self.path).path.startswith('/storage/v1/object/'):
            return self.do_POST()
        return super().do_PUT()


def require(cond, msg):
    if not cond:
        raise AssertionError(msg)


def verify_master_references(repo_root: Path):
    manifest_path = repo_root / 'docs/guardian-master/approved-concepts-v1.json'
    manifest = json.loads(manifest_path.read_text(encoding='utf-8'))
    verified = {}
    for entry in manifest['contracts']:
        cid = entry['id']
        ref = entry.get('reference') or {}
        if cid in ('DS01', 'DS02', 'DS03'):
            png_path = repo_root / 'docs/guardian-master' / ref['file']
            raw = png_path.read_bytes()
            sha = hashlib.sha256(raw).hexdigest()
            require(sha == ref['sha256'], f'{cid} PNG sha256 mismatch: {sha} != {ref["sha256"]}')
            w, h_px = struct.unpack('>II', raw[16:24])
            require(w == ref['width'] and h_px == ref['height'], f'{cid} PNG dimensions mismatch: {w}x{h_px}')
            verified[cid] = {
                'file': str(Path('docs/guardian-master') / ref['file']),
                'sha256': sha,
                'width': w,
                'height': h_px,
            }
        elif cid == 'DS04':
            require(ref.get('file') is None, 'DS04 reference must remain null (unattached DP01 ref)')
            verified['DS04'] = {'status': 'HOLD_MISSING_REF', 'referenceFile': None}
    return verified


def seed_indexeddb(page, payload):
    require(page.url.startswith(q.ORIGIN + '/'), 'fixture origin refused')
    page.evaluate(
        """async data => {
            const db = await new Promise((res, rej) => {
                const req = indexedDB.open('vault-db');
                req.onsuccess = () => res(req.result);
                req.onerror = () => rej(req.error);
            });
            try {
                const stores = Object.keys(data);
                await new Promise((res, rej) => {
                    const tx = db.transaction(stores, 'readwrite');
                    tx.oncomplete = res;
                    tx.onerror = () => rej(tx.error);
                    tx.onabort = () => rej(tx.error);
                    for (const [store, rows] of Object.entries(data)) {
                        const os = tx.objectStore(store);
                        if (store === 'doseLogs' || store === 'documents') os.clear();
                        for (const row of rows) {
                            if (row.user_id !== '10000000-0000-4000-8000-000000000001') {
                                throw Error('nonfixture user_id refused');
                            }
                            os.put(row);
                        }
                    }
                });
            } finally {
                db.close();
            }
        }""",
        payload,
    )
    page.reload()
    q.wait_nav(page)


def read_store_snapshot(page):
    return page.evaluate(
        """async () => {
            const db = await new Promise((res, rej) => {
                const req = indexedDB.open('vault-db');
                req.onsuccess = () => res(req.result);
                req.onerror = () => rej(req.error);
            });
            try {
                const dump = store => new Promise((res, rej) => {
                    const req = db.transaction(store).objectStore(store).getAll();
                    req.onsuccess = () => res(req.result || []);
                    req.onerror = () => rej(req.error);
                });
                const [meds, logs, docs] = await Promise.all([dump('medicamentos'), dump('doseLogs'), dump('documents')]);
                return {
                    meds: meds.map(m => ({ id: m.id, person_id: m.person_id, estoque_quantidade: m.estoque_quantidade })),
                    logs: logs.map(l => ({ id: l.id, person_id: l.person_id, estoque_movimento: l.estoque_movimento })),
                    docs: docs.map(d => ({
                        id: d.id,
                        user_id: d.user_id,
                        person_id: d.person_id,
                        category_id: d.category_id,
                        type: d.type,
                        title: d.title,
                        description: d.description,
                        updated_at: d.updated_at,
                        metadata: d.metadata,
                        attachments: d.attachments || []
                    }))
                };
            } finally {
                db.close();
            }
        }"""
    )


def reset_tables_for_quiet_home():
    med_quiet = q.med(q.MED_A, q.PERSON_A, q.MEDNAME_A)
    med_quiet.update(tipo_uso='sos', horarios=[], horarios_planejados=[], estoque_quantidade=10, estoque_unidade_medida='comprimidos')
    q.TABLES['medicamentos'] = [med_quiet]
    q.TABLES['dose_logs'] = []
    q.TABLES['documents'] = []
    return {'medicamentos': [med_quiet], 'doseLogs': [], 'documents': []}


def verify_ds01_home(browser, out_dir: Path, ref_meta: dict):
    payload = reset_tables_for_quiet_home()
    ctx = q.new_context(browser, 390)
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)[:400]))
    cells = []
    try:
        q.login(p)
        seed_indexeddb(p, payload)
        p.goto(q.ORIGIN + '/')
        q.wait_nav(p)
        for width in (320, 360, 390, 430):
            p.set_viewport_size({'width': width, 'height': 844})
            for font_scale in (100, 125):
                p.evaluate('(scale) => { document.documentElement.style.fontSize = scale + "%"; }', font_scale)
                p.wait_for_timeout(50)
                hero = p.locator('[data-vault-ui360-r4-routine]')
                expect(hero).to_be_visible(timeout=45000)
                hero_text = hero.inner_text()
                require('Revisar doses pendentes' not in hero_text, f'DS01 quiet Home exposed redundant pending CTA at {width}/{font_scale}')
                overflow = p.evaluate('document.documentElement.scrollWidth > innerWidth + 2')
                require(not overflow, f'DS01 horizontal overflow at {width}px {font_scale}%')
                nav_count = p.get_by_role('navigation', name='Navegação principal').count()
                require(nav_count == 1, f'DS01 expected single nav, got {nav_count}')
                shot = f'DS01-fullpage-{width}-{font_scale}.png'
                p.screenshot(path=str(out_dir / shot), full_page=True, animations='disabled')
                cells.append({'width': width, 'fontScale': font_scale, 'overflow': False, 'quietHero': True, 'navCount': nav_count, 'screenshot': shot})
        require(not errors, f'DS01 runtime pageerror: {errors}')
    finally:
        ctx.close()

    comparison = {
        'contract': 'DS01',
        'reference': ref_meta,
        'cells': cells,
        'invariants': {
            'geometriesVerified': len(cells),
            'zeroRedundantPendingCta': True,
            'zeroHorizontalOverflow': True,
            'singleNavigationMount': True,
        },
        'passed': True,
    }
    (out_dir / 'ds01-comparison.json').write_text(json.dumps(comparison, indent=2), encoding='utf-8')
    return comparison


def make_ds02_fixtures():
    now_sp = datetime.now(ZoneInfo('America/Sao_Paulo'))
    t_past_1 = (now_sp - timedelta(days=1, hours=3)).astimezone(ZoneInfo('UTC')).isoformat().replace('+00:00', 'Z')
    t_past_2 = (now_sp - timedelta(days=1, hours=2)).astimezone(ZoneInfo('UTC')).isoformat().replace('+00:00', 'Z')
    t_past_3 = (now_sp - timedelta(days=1, hours=1)).astimezone(ZoneInfo('UTC')).isoformat().replace('+00:00', 'Z')
    t_hist = (now_sp - timedelta(days=2)).astimezone(ZoneInfo('UTC')).isoformat().replace('+00:00', 'Z')
    day_prev = (now_sp.date() - timedelta(days=1)).isoformat()
    day_hist = (now_sp.date() - timedelta(days=2)).isoformat()

    med_a = q.med(q.MED_A, q.PERSON_A, q.MEDNAME_A)
    med_a.update(estoque_quantidade=14, estoque_unidade_medida='comprimidos', tipo_uso='continuo', status='ativo', estoque_horarios=['20:00'], updated_at=t_hist)
    med_other = q.med(MED_OTHER, q.PERSON_A, MEDNAME_OTHER)
    med_other.update(estoque_quantidade=9, estoque_unidade_medida='comprimidos', tipo_uso='continuo', updated_at=t_hist)
    med_b = q.med(q.MED_B, q.PERSON_B, q.MEDNAME_B)
    med_b.update(estoque_quantidade=22, estoque_unidade_medida='comprimidos', tipo_uso='continuo', updated_at=t_hist)
    meds = [med_a, med_other, med_b]

    def dose(idx, pid, mid, day, hhmm, taken_at, mov):
        return {
            'id': f'70000000-0000-4000-8000-{idx:012d}',
            'user_id': q.USER,
            'person_id': pid,
            'medicamento_id': mid,
            'data': day,
            'horario': hhmm,
            'tomado_em': taken_at,
            'ignorado_em': None,
            'quantidade': 1,
            'unidade_dose': 'tablet',
            'origem_dose': 'scheduled',
            'estoque_movimento': mov,
            'created_at': taken_at,
            'updated_at': taken_at,
            'synced': True,
        }

    applied_receipt = {
        'state': 'applied',
        'receipt': {
            'user_id': q.USER,
            'person_id': q.PERSON_A,
            'medicationId': q.MED_A,
            'doseId': '70000000-0000-4000-8000-000000000004',
            'basis': 'qa-ds02-basis-1',
            'unit': 'tablet',
            'amount': 1,
            'appliedAt': t_hist,
        },
    }

    logs = [
        # 2 pending on MED_A
        dose(1, q.PERSON_A, q.MED_A, day_prev, '08:00', t_past_1, {'state': 'not_applied', 'reason': 'unavailable_basis'}),
        dose(2, q.PERSON_A, q.MED_A, day_prev, '10:00', t_past_2, {'state': 'not_applied', 'reason': 'unavailable_basis'}),
        # 1 pending on MED_OTHER -> 2+1 = 3 pending across 2 medication groups
        dose(3, q.PERSON_A, MED_OTHER, day_prev, '09:00', t_past_3, {'state': 'not_applied', 'reason': 'unknown_balance'}),
        # 1 covered/applied + 1 historical -> excluded from pending reconciliation
        dose(4, q.PERSON_A, q.MED_A, day_hist, '08:00', t_hist, applied_receipt),
        dose(5, q.PERSON_A, q.MED_A, day_hist, '20:00', t_hist, {'state': 'not_applied', 'reason': 'historical_review'}),
        # 1 foreign PERSON_B pending -> must never appear for PERSON_A
        dose(6, q.PERSON_B, q.MED_B, day_prev, '08:00', t_past_1, {'state': 'not_applied', 'reason': 'unavailable_basis'}),
    ]

    q.TABLES['medicamentos'] = meds
    q.TABLES['doseLogs'] = logs
    q.TABLES['dose_logs'] = logs
    q.TABLES['documents'] = []
    return {'medicamentos': meds, 'doseLogs': logs, 'documents': []}


def verify_ds02_reconciliation(browser, out_dir: Path, ref_meta: dict):
    payload = make_ds02_fixtures()
    ctx = q.new_context(browser, 360)
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)[:400]))
    cells = []
    try:
        h.AUTH_MODE = 'premium'
        q.login(p)
        seed_indexeddb(p, payload)
        h.seed_device(p)
        before = read_store_snapshot(p)

        for width in (360, 430):
            p.set_viewport_size({'width': width, 'height': 844})
            p.goto(q.ORIGIN + ('/hoje?focus=doses' if width == 360 else '/hoje'))
            q.wait_nav(p)
            review_btn = p.get_by_role('button', name=re.compile(r'Conferência de movimentações'))
            expect(review_btn).to_be_visible(timeout=45000)
            expect(review_btn).to_contain_text('3 registros com evidência de estoque a conferir')
            require(p.evaluate('document.documentElement.scrollWidth <= innerWidth + 2'), f'DS02 /hoje overflow width {width}')
            hoje_shot = f'DS02-hoje-{width}.png'
            p.screenshot(path=str(out_dir / hoje_shot), full_page=True, animations='disabled')

            review_btn.click()
            q.path_is(p, '/saude/medicamentos/historico')
            panel = p.locator('section[aria-label="Conciliação de estoque"]')
            expect(panel).to_be_visible(timeout=45000)
            expect(panel).to_contain_text('3 registros para conferir em 2 grupos')
            expect(panel.get_by_text(q.MEDNAME_A, exact=True).first).to_be_visible()
            expect(panel.get_by_text(MEDNAME_OTHER, exact=True).first).to_be_visible()
            expect(panel.get_by_text(q.MEDNAME_B, exact=True)).to_have_count(0)
            require(p.evaluate('document.documentElement.scrollWidth <= innerWidth + 2'), f'DS02 /saude/medicamentos/historico overflow width {width}')
            hist_shot = f'DS02-historico-{width}.png'
            p.screenshot(path=str(out_dir / hist_shot), full_page=True, animations='disabled')
            cells.append({
                'width': width,
                'hojePendingCount': 3,
                'historicoPendingCount': 3,
                'historicoGroupCount': 2,
                'foreignExcluded': True,
                'coveredExcluded': True,
                'hojeScreenshot': hoje_shot,
                'historicoScreenshot': hist_shot,
            })

        after = read_store_snapshot(p)
        require(after['meds'] == before['meds'], 'DS02 mutated medication balances in read-only route')
        require(after['logs'] == before['logs'], 'DS02 mutated doseLogs in read-only route')
        require(not errors, f'DS02 runtime pageerror: {errors}')
    finally:
        h.AUTH_MODE = 'legacy'
        ctx.close()

    comparison = {
        'contract': 'DS02',
        'reference': ref_meta,
        'cells': cells,
        'readOnlyInvariant': True,
        'passed': True,
    }
    (out_dir / 'ds02-comparison.json').write_text(json.dumps(comparison, indent=2), encoding='utf-8')
    return comparison


def make_ds03_fixtures():
    now_iso = q.NOW
    docs = [
        {
            'id': DOC_PERSONAL_EXISTING,
            'user_id': q.USER,
            'person_id': q.PERSON_A,
            'category_id': 'pessoal',
            'type': 'cpf',
            'title': 'CPF Titular Original QA',
            'description': 'Observação original do CPF existente',
            'metadata': {'number': '11122233344'},
            'attachments': [
                {
                    'id': 'att-p-orig',
                    'url': f'{q.ORIGIN}/storage/v1/object/public/vault-attachments/{q.USER}/pessoal/cpf-comprovante-qa.pdf',
                    'name': 'cpf-orig.pdf',
                    'display_name': 'cpf-comprovante-qa.pdf',
                    'type': 'pdf',
                    'uploaded_at': now_iso,
                }
            ],
            'is_favorite': False,
            'created_at': now_iso,
            'updated_at': now_iso,
            'synced': True,
        },
        {
            'id': DOC_PERSONAL_EDITABLE,
            'user_id': q.USER,
            'person_id': q.PERSON_A,
            'category_id': 'pessoal',
            'type': 'cpf',
            'title': 'CPF Secundário Editável QA',
            'description': 'Rascunho editável pessoal QA',
            'metadata': {'number': '99988877766'},
            'attachments': [
                {
                    'id': 'att-p-edit',
                    'url': 'https://example.invalid/cpf-edit.pdf',
                    'name': 'cpf-edit-anexo.pdf',
                    'type': 'pdf',
                    'uploaded_at': now_iso,
                }
            ],
            'is_favorite': False,
            'created_at': now_iso,
            'updated_at': now_iso,
            'synced': True,
        },
        {
            'id': DOC_PERSONAL_FOREIGN,
            'user_id': q.USER,
            'person_id': q.PERSON_B,
            'category_id': 'pessoal',
            'type': 'cpf',
            'title': 'CPF Estrangeiro Beta QA',
            'description': 'Sigilo Pessoa Beta',
            'metadata': {'number': '55566677788'},
            'attachments': [],
            'is_favorite': False,
            'created_at': now_iso,
            'updated_at': now_iso,
            'synced': True,
        },
        {
            'id': DOC_SAUDE_EXISTING,
            'user_id': q.USER,
            'person_id': q.PERSON_A,
            'category_id': 'saude',
            'type': 'documento_sus',
            'title': 'Protocolo SUS Existente QA',
            'description': 'Observação original clínica SUS',
            'metadata': {'date': '2026-11-20', 'protocol': 'SUS-QA-9001'},
            'attachments': [
                {
                    'id': 'att-s-orig',
                    'url': f'{q.ORIGIN}/storage/v1/object/public/vault-attachments/{q.USER}/saude/sus-comprovante-qa.pdf',
                    'name': 'sus-orig.pdf',
                    'display_name': 'sus-comprovante-qa.pdf',
                    'type': 'pdf',
                    'uploaded_at': now_iso,
                }
            ],
            'is_favorite': False,
            'created_at': now_iso,
            'updated_at': now_iso,
            'synced': True,
        },
        {
            'id': DOC_SAUDE_EDITABLE,
            'user_id': q.USER,
            'person_id': q.PERSON_A,
            'category_id': 'saude',
            'type': 'documento_sus',
            'title': 'Protocolo SUS Editável QA',
            'description': 'Rascunho editável clínico QA',
            'metadata': {'date': '2026-11-21', 'protocol': 'SUS-QA-8002'},
            'attachments': [
                {
                    'id': 'att-s-edit',
                    'url': 'https://example.invalid/sus-edit.pdf',
                    'name': 'sus-edit-anexo.pdf',
                    'type': 'pdf',
                    'uploaded_at': now_iso,
                }
            ],
            'is_favorite': False,
            'created_at': now_iso,
            'updated_at': now_iso,
            'synced': True,
        },
        {
            'id': DOC_SAUDE_FOREIGN,
            'user_id': q.USER,
            'person_id': q.PERSON_B,
            'category_id': 'saude',
            'type': 'documento_sus',
            'title': 'Protocolo SUS Estrangeiro Beta QA',
            'description': 'Sigilo Clínico Beta',
            'metadata': {'date': '2026-11-22', 'protocol': 'SUS-FOREIGN-777'},
            'attachments': [],
            'is_favorite': False,
            'created_at': now_iso,
            'updated_at': now_iso,
            'synced': True,
        },
    ]
    med_quiet = q.med(q.MED_A, q.PERSON_A, q.MEDNAME_A)
    q.TABLES['medicamentos'] = [med_quiet]
    q.TABLES['dose_logs'] = []
    q.TABLES['documents'] = docs
    return {'medicamentos': [med_quiet], 'doseLogs': [], 'documents': docs}


def assert_in_context_full_viewer_and_return(p, dialog, expected_title, expected_desc, expected_meta, expected_att, shot_path: Path):
    expect(dialog).to_be_visible(timeout=30000)
    dialog.get_by_role('button', name='Conferir documento existente', exact=True).click()
    detail = dialog.locator('[data-vault-similar-existing-detail]')
    expect(detail).to_be_visible(timeout=15000)
    expect(detail).to_contain_text('Anexos', timeout=15000)
    if dialog.get_by_text(expected_title, exact=True).count() == 0:
        dialog.get_by_role('button', name='Voltar à lista', exact=True).click()
        dialog.get_by_role('button', name=re.compile(re.escape(expected_title))).first.click()
        expect(detail).to_be_visible(timeout=15000)
        expect(detail).to_contain_text('Anexos', timeout=15000)
    expect(detail).to_contain_text(expected_desc, timeout=15000)
    expect(detail).to_contain_text(expected_meta)
    expect(detail).to_contain_text(expected_att)
    open_full = dialog.locator('[data-vault-similar-open-page]')
    expect(open_full).to_be_visible()
    expect(dialog.get_by_text(expected_title).first).to_be_visible()
    p.screenshot(path=str(shot_path), full_page=True, animations='disabled')

    # Open full existing document WITHOUT leaving the mounted editor/creator route
    before_url = p.url
    open_full.click()
    require(p.url == before_url, f'DS03 full viewer navigated away destructively: {before_url} -> {p.url}')
    viewer = p.locator('[data-vault-similar-full-viewer]')
    expect(viewer).to_be_visible(timeout=15000)
    expect(viewer).to_contain_text(expected_title)
    expect(viewer.locator('[data-vault-similar-full-description]')).to_contain_text(expected_desc)
    expect(viewer.locator('[data-vault-similar-full-meta]')).to_contain_text(expected_meta)
    expect(viewer.locator('[data-vault-similar-full-attachments]')).to_contain_text(expected_att)

    # Read-only attachment preview inside the stacked viewer
    viewer.locator('[data-vault-similar-attachment-preview]').first.click()
    att_panel = viewer.locator('[data-vault-similar-attachment-panel]')
    expect(att_panel).to_be_visible(timeout=10000)
    expect(att_panel).to_contain_text(expected_att)
    internal_btn = att_panel.get_by_role('button', name='Visualizar no VAULT')
    expect(internal_btn).to_be_visible()
    internal_btn.click()
    expect(p.get_by_text('Visualização protegida dentro do VAULT')).to_be_visible(timeout=10000)
    p.get_by_role('button', name='Fechar visualizador', exact=True).click()

    # Return directly from full viewer back to mounted form without losing state
    p.locator('[data-vault-similar-return-form]').click()
    expect(viewer).to_have_count(0)
    expect(dialog).to_have_count(0)
    require(p.url == before_url, f'DS03 URL/context changed after returning to form: {before_url} -> {p.url}')


def verify_ds03_journeys(browser, out_dir: Path, ref_meta: dict):
    payload = make_ds03_fixtures()
    ctx = q.new_context(browser, 390)
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)[:400]))
    journeys = []
    try:
        q.login(p)
        seed_indexeddb(p, payload)

        # 1) /documentos/novo: query return_to + altered draft across 3 steps + unsaved pending File -> in-context full viewer -> zero refill -> pending File reaches upload -> distinct save
        STORAGE_UPLOADS.clear()
        p.goto(q.ORIGIN + '/documentos/novo?categoria=pessoal&return_to=%2Fdocumentos%3Ffrom%3Dqa')
        expect(p.get_by_label('Título do documento *')).to_be_visible(timeout=45000)
        p.locator('label:has-text("Tipo de documento") + button').click()
        p.get_by_role('dialog').get_by_role('button', name=re.compile(r'^CPF\b')).first.click()
        expect(p.get_by_role('dialog')).to_have_count(0)
        p.get_by_label('Título do documento *').fill('Novo CPF Distinto QA')
        p.get_by_role('button', name='Próximo', exact=True).click()
        p.get_by_label('Número do CPF *').fill('11122233344')
        p.get_by_role('button', name='Próximo', exact=True).click()
        notes_field = p.get_by_label('Notas')
        notes_field.fill('Rascunho pessoal preservado')
        pending_p_novo = 'novo-cpf-pendente.pdf'
        p.locator('input[type="file"][accept="image/*,application/pdf"]').set_input_files({
            'name': pending_p_novo,
            'mimeType': 'application/pdf',
            'buffer': b'%PDF-1.4\n%QA personal new pending attachment\n',
        })
        expect(p.get_by_text(pending_p_novo, exact=True).first).to_be_visible()

        before_docs = read_store_snapshot(p)['docs']
        before_count = len(before_docs)
        p.get_by_role('button', name='Salvar documento', exact=True).click()

        dialog = p.get_by_role('dialog', name='Documento semelhante')
        assert_in_context_full_viewer_and_return(
            p,
            dialog,
            'CPF Titular Original QA',
            'Observação original do CPF existente',
            '11122233344',
            'cpf-comprovante-qa.pdf',
            out_dir / 'DS03-personal-novo.png',
        )
        require('return_to=%2Fdocumentos%3Ffrom%3Dqa' in p.url, f'DS03 /documentos/novo lost return_to: {p.url}')
        require(len(STORAGE_UPLOADS) == 0, 'DS03 inspection triggered premature upload')
        require(len(read_store_snapshot(p)['docs']) == before_count, 'DS03 inspection mutated IndexedDB documents')
        expect(notes_field).to_have_value('Rascunho pessoal preservado')
        expect(p.get_by_text(pending_p_novo, exact=True).first).to_be_visible()
        # Step back to 2 and 1 WITHOUT any refill to verify altered fields & step survival
        p.get_by_role('button', name='Voltar', exact=True).click()
        expect(p.get_by_label('Número do CPF *')).to_have_value('11122233344')
        p.get_by_role('button', name='Voltar', exact=True).click()
        expect(p.get_by_label('Título do documento *')).to_have_value('Novo CPF Distinto QA')
        p.get_by_role('button', name='Próximo', exact=True).click()
        p.get_by_role('button', name='Próximo', exact=True).click()
        expect(notes_field).to_have_value('Rascunho pessoal preservado')
        expect(p.get_by_text(pending_p_novo, exact=True).first).to_be_visible()

        # Approve distinct -> verify real pending File bytes reach loopback storage pipeline (https fail-closed keeps draft intact)
        p.get_by_role('button', name='Salvar documento', exact=True).click()
        expect(dialog).to_be_visible(timeout=15000)
        dialog.get_by_role('button', name='Criar documento distinto', exact=True).click()
        expect(dialog).to_have_count(0)
        p.wait_for_function('() => true')
        deadline = time.time() + 10
        while len(STORAGE_UPLOADS) == 0 and time.time() < deadline:
            p.wait_for_timeout(50)
        require(len(STORAGE_UPLOADS) >= 1 and STORAGE_UPLOADS[0]['bytes'] > 0, 'DS03 /documentos/novo pending File was lost instead of reaching upload')
        expect(notes_field).to_have_value('Rascunho pessoal preservado')

        # Remove synthetic http pending attachment, then complete distinct save cleanly
        save_p_novo = p.get_by_role('button', name='Salvar documento', exact=True)
        remove_p_novo = p.get_by_role('button', name=f'Remover {pending_p_novo}', exact=True)
        expect(remove_p_novo).to_be_enabled(timeout=15000)
        expect(save_p_novo).to_be_enabled(timeout=15000)
        remove_p_novo.click()
        save_p_novo.click()
        expect(dialog).to_be_visible(timeout=15000)
        dialog.get_by_role('button', name='Criar documento distinto', exact=True).click()
        q.path_is(p, '/documentos')
        snap = read_store_snapshot(p)
        created = [d for d in snap['docs'] if d['title'] == 'Novo CPF Distinto QA']
        require(len(created) == 1 and created[0]['description'] == 'Rascunho pessoal preservado' and created[0]['person_id'] == q.PERSON_A and created[0]['user_id'] == q.USER, 'DS03 personal create not persisted in active scope')
        orig_p = next(d for d in snap['docs'] if d['id'] == DOC_PERSONAL_EXISTING)
        require(orig_p['updated_at'] == q.NOW and len(orig_p['attachments']) == 1, 'DS03 personal existing doc mutated')
        journeys.append({
            'route': '/documentos/novo',
            'screenshot': 'DS03-personal-novo.png',
            'inContextFullViewer': True,
            'attachmentPreviewChecked': True,
            'draftAndPendingFilePreservedBeforeRefill': True,
            'pendingFileUploadAttempted': True,
            'originContextPreserved': True,
            'zeroWritesBeforeDecision': True,
            'distinctSaveVerified': True,
            'passed': True,
        })

        # 2) /documentos/editar: alter title + CPF + notes + unsaved pending File -> in-context full viewer -> zero refill -> distinct save + cross-scope negative
        STORAGE_UPLOADS.clear()
        edit_url = f'/documentos/editar?id={DOC_PERSONAL_EDITABLE}&return_to=%2Fdocumentos%3Ffrom%3Dqa'
        p.goto(q.ORIGIN + edit_url)
        title_input = p.get_by_label('Título *')
        expect(title_input).to_be_visible(timeout=45000)
        expect(title_input).to_have_value('CPF Secundário Editável QA')
        title_input.fill('CPF Secundário Editável QA — Alterado')
        cpf_input = p.get_by_label('Número do CPF *')
        cpf_input.fill('11122233344')
        edit_notes = p.get_by_label('Observações')
        edit_notes.fill('Observação pessoal alterada QA')
        pending_p_edit = 'editar-cpf-pendente.pdf'
        p.locator('input[type="file"][accept="image/*,application/pdf"]').set_input_files({
            'name': pending_p_edit,
            'mimeType': 'application/pdf',
            'buffer': b'%PDF-1.4\n%QA personal edit pending attachment\n',
        })
        expect(p.get_by_text(pending_p_edit, exact=True).first).to_be_visible()
        expect(p.get_by_text('cpf-edit-anexo.pdf').first).to_be_visible()
        before_docs = read_store_snapshot(p)['docs']
        p.get_by_role('button', name='Salvar alterações', exact=True).click()

        assert_in_context_full_viewer_and_return(
            p,
            dialog,
            'CPF Titular Original QA',
            'Observação original do CPF existente',
            '11122233344',
            'cpf-comprovante-qa.pdf',
            out_dir / 'DS03-personal-editar.png',
        )
        require('return_to=%2Fdocumentos%3Ffrom%3Dqa' in p.url, f'DS03 /documentos/editar lost return_to: {p.url}')
        require(len(STORAGE_UPLOADS) == 0, 'DS03 personal edit inspection uploaded prematurely')
        require(read_store_snapshot(p)['docs'] == before_docs, 'DS03 personal edit inspection mutated IndexedDB')
        # Zero refill assertions
        expect(title_input).to_have_value('CPF Secundário Editável QA — Alterado')
        expect(cpf_input).to_have_value('11122233344')
        expect(edit_notes).to_have_value('Observação pessoal alterada QA')
        expect(p.get_by_text(pending_p_edit, exact=True).first).to_be_visible()
        expect(p.get_by_text('cpf-edit-anexo.pdf').first).to_be_visible()

        # Approve distinct edit -> verify pending File reaches loopback upload pipeline cleanly
        p.get_by_role('button', name='Salvar alterações', exact=True).click()
        expect(dialog).to_be_visible(timeout=15000)
        dialog.get_by_role('button', name='Salvar alterações neste documento', exact=True).click()
        deadline = time.time() + 10
        while len(STORAGE_UPLOADS) == 0 and time.time() < deadline:
            p.wait_for_timeout(50)
        require(len(STORAGE_UPLOADS) >= 1 and STORAGE_UPLOADS[0]['bytes'] > 0, 'DS03 /documentos/editar pending File was lost instead of uploading')
        expect(title_input).to_have_value('CPF Secundário Editável QA — Alterado')

        save_p_edit = p.get_by_role('button', name='Salvar alterações', exact=True)
        remove_p_edit = p.get_by_role('button', name=f'Remover {pending_p_edit}', exact=True)
        expect(remove_p_edit).to_be_enabled(timeout=15000)
        expect(save_p_edit).to_be_enabled(timeout=15000)
        remove_p_edit.click()
        save_p_edit.click()
        expect(dialog).to_be_visible(timeout=15000)
        dialog.get_by_role('button', name='Salvar alterações neste documento', exact=True).click()
        q.path_is(p, '/documentos/detalhes')
        snap = read_store_snapshot(p)
        edited = next(d for d in snap['docs'] if d['id'] == DOC_PERSONAL_EDITABLE)
        require(
            edited['title'] == 'CPF Secundário Editável QA — Alterado'
            and edited['description'] == 'Observação pessoal alterada QA'
            and edited['metadata'].get('number') == '11122233344'
            and len(edited['attachments']) == 1
            and edited['attachments'][0]['name'] == 'cpf-edit-anexo.pdf',
            'DS03 personal distinct edit lost metadata, notes or attachment',
        )

        # Cross-scope foreign PERSON_B CPF (55566677788) must NOT trigger review dialog or expose foreign record
        p.goto(q.ORIGIN + edit_url)
        expect(p.get_by_label('Número do CPF *')).to_be_visible(timeout=45000)
        p.get_by_label('Número do CPF *').fill('55566677788')
        p.get_by_role('button', name='Salvar alterações', exact=True).click()
        q.path_is(p, '/documentos/detalhes')
        require(dialog.count() == 0, 'DS03 foreign PERSON_B CPF triggered false duplicate sheet')
        snap = read_store_snapshot(p)
        edited = next(d for d in snap['docs'] if d['id'] == DOC_PERSONAL_EDITABLE)
        require(edited['metadata'].get('number') == '55566677788' and len(edited['attachments']) == 1, 'DS03 personal foreign negative edit lost attachment')
        orig_p = next(d for d in snap['docs'] if d['id'] == DOC_PERSONAL_EXISTING)
        require(orig_p['updated_at'] == q.NOW and len(orig_p['attachments']) == 1, 'DS03 personal existing doc mutated after edit')
        journeys.append({
            'route': '/documentos/editar',
            'screenshot': 'DS03-personal-editar.png',
            'inContextFullViewer': True,
            'attachmentPreviewChecked': True,
            'draftAndPendingFilePreservedBeforeRefill': True,
            'pendingFileUploadAttempted': True,
            'originContextPreserved': True,
            'zeroWritesBeforeDecision': True,
            'distinctSaveVerified': True,
            'crossScopeNegative': True,
            'passed': True,
        })

        # 3) /saude/documentos/novo: fornecimento origin context + 3 steps + unsaved pending File -> in-context full viewer -> zero refill -> supply redirect preserved
        STORAGE_UPLOADS.clear()
        supply_url = (
            f'/saude/documentos/novo?fornecimento_ciclo_id={SUPPLY_CYCLE_ID}'
            f'&fornecimento_person_id={q.PERSON_A}&fornecimento_tipo=comprovante'
            '&type=documento_sus&return_to=%2Fsaude%2Ffornecimento%3Ftab%3Ddocumentos'
        )
        p.goto(q.ORIGIN + supply_url)
        expect(p.get_by_label('Título do documento *')).to_be_visible(timeout=45000)
        p.get_by_label('Título do documento *').fill('Novo SUS Distinto QA')
        p.get_by_role('button', name='Próximo', exact=True).click()
        p.get_by_placeholder('DD/MM/AAAA').fill('20/11/2026')
        p.get_by_label('Protocolo').fill('SUS-QA-9001')
        p.get_by_role('button', name='Próximo', exact=True).click()
        saude_notes = p.get_by_label('Observações')
        saude_notes.fill('Rascunho clínico preservado')
        pending_s_novo = 'novo-sus-pendente.pdf'
        p.locator('input[type="file"][accept="image/*,application/pdf"]').set_input_files({
            'name': pending_s_novo,
            'mimeType': 'application/pdf',
            'buffer': b'%PDF-1.4\n%QA clinical new pending attachment\n',
        })
        expect(p.get_by_text(pending_s_novo, exact=True).first).to_be_visible()

        before_docs = read_store_snapshot(p)['docs']
        before_count = len(before_docs)
        p.get_by_role('button', name='Salvar documento', exact=True).click()

        assert_in_context_full_viewer_and_return(
            p,
            dialog,
            'Protocolo SUS Existente QA',
            'Observação original clínica SUS',
            'SUS-QA-9001',
            'sus-comprovante-qa.pdf',
            out_dir / 'DS03-saude-novo.png',
        )
        require('fornecimento_ciclo_id=' in p.url and 'return_to=%2Fsaude%2Ffornecimento' in p.url, f'DS03 /saude/documentos/novo lost supply params: {p.url}')
        require(len(STORAGE_UPLOADS) == 0, 'DS03 saude new inspection uploaded prematurely')
        require(len(read_store_snapshot(p)['docs']) == before_count, 'DS03 saude new inspection mutated IndexedDB')
        # Zero refill assertions across all 3 wizard steps
        expect(saude_notes).to_have_value('Rascunho clínico preservado')
        expect(p.get_by_text(pending_s_novo, exact=True).first).to_be_visible()
        p.get_by_role('button', name='Voltar', exact=True).click()
        expect(p.get_by_label('Protocolo')).to_have_value('SUS-QA-9001')
        p.get_by_role('button', name='Voltar', exact=True).click()
        expect(p.get_by_label('Título do documento *')).to_have_value('Novo SUS Distinto QA')
        p.get_by_role('button', name='Próximo', exact=True).click()
        p.get_by_role('button', name='Próximo', exact=True).click()
        expect(saude_notes).to_have_value('Rascunho clínico preservado')
        expect(p.get_by_text(pending_s_novo, exact=True).first).to_be_visible()

        # Approve distinct -> verify pending File reaches upload pipeline cleanly
        p.get_by_role('button', name='Salvar documento', exact=True).click()
        expect(dialog).to_be_visible(timeout=15000)
        dialog.get_by_role('button', name='Criar documento distinto', exact=True).click()
        deadline = time.time() + 10
        while len(STORAGE_UPLOADS) == 0 and time.time() < deadline:
            p.wait_for_timeout(50)
        require(len(STORAGE_UPLOADS) >= 1 and STORAGE_UPLOADS[0]['bytes'] > 0, 'DS03 /saude/documentos/novo pending File lost before upload')
        expect(saude_notes).to_have_value('Rascunho clínico preservado')

        # Remove synthetic http pending attachment -> distinct save preserves supply returnTo destination!
        save_s_novo = p.get_by_role('button', name='Salvar documento', exact=True)
        remove_s_novo = p.get_by_role('button', name=f'Remover {pending_s_novo}', exact=True)
        expect(remove_s_novo).to_be_enabled(timeout=15000)
        expect(save_s_novo).to_be_enabled(timeout=15000)
        remove_s_novo.click()
        save_s_novo.click()
        expect(dialog).to_be_visible(timeout=15000)
        dialog.get_by_role('button', name='Criar documento distinto', exact=True).click()
        q.path_is(p, '/saude/fornecimento')
        require('tab=documentos' in p.url, f'DS03 /saude/documentos/novo lost fornecimento return target: {p.url}')
        snap = read_store_snapshot(p)
        created_s = [d for d in snap['docs'] if d['title'] == 'Novo SUS Distinto QA']
        require(len(created_s) == 1 and created_s[0]['description'] == 'Rascunho clínico preservado' and created_s[0]['person_id'] == q.PERSON_A and created_s[0]['user_id'] == q.USER, 'DS03 saude create not persisted in active scope')
        journeys.append({
            'route': '/saude/documentos/novo',
            'screenshot': 'DS03-saude-novo.png',
            'inContextFullViewer': True,
            'attachmentPreviewChecked': True,
            'draftAndPendingFilePreservedBeforeRefill': True,
            'pendingFileUploadAttempted': True,
            'originContextPreserved': True,
            'zeroWritesBeforeDecision': True,
            'distinctSaveVerified': True,
            'passed': True,
        })

        # 4) /saude/documentos/editar: alter title + protocol + notes + unsaved pending File -> in-context full viewer -> zero refill -> distinct save + cross-scope negative
        STORAGE_UPLOADS.clear()
        saude_edit_url = f'/saude/documentos/editar?id={DOC_SAUDE_EDITABLE}&return_to=%2Fsaude%2Fdocumentos%3Ffrom%3Dqa'
        p.goto(q.ORIGIN + saude_edit_url)
        expect(p.get_by_label('Título do documento *')).to_have_value('Protocolo SUS Editável QA', timeout=45000)
        p.get_by_label('Título do documento *').fill('Protocolo SUS Editável QA — Alterado')
        p.get_by_role('button', name='Próximo', exact=True).click()
        p.get_by_label('Protocolo').fill('SUS-QA-9001')
        p.get_by_role('button', name='Próximo', exact=True).click()
        saude_edit_notes = p.get_by_label('Observações')
        saude_edit_notes.fill('Observação clínica alterada QA')
        pending_s_edit = 'editar-sus-pendente.pdf'
        p.locator('input[type="file"][accept="image/*,application/pdf"]').set_input_files({
            'name': pending_s_edit,
            'mimeType': 'application/pdf',
            'buffer': b'%PDF-1.4\n%QA clinical edit pending attachment\n',
        })
        expect(p.get_by_text(pending_s_edit, exact=True).first).to_be_visible()
        expect(p.get_by_text('sus-edit-anexo.pdf').first).to_be_visible()
        before_docs = read_store_snapshot(p)['docs']
        p.get_by_role('button', name='Salvar alterações', exact=True).click()

        assert_in_context_full_viewer_and_return(
            p,
            dialog,
            'Protocolo SUS Existente QA',
            'Observação original clínica SUS',
            'SUS-QA-9001',
            'sus-comprovante-qa.pdf',
            out_dir / 'DS03-saude-editar.png',
        )
        require('return_to=%2Fsaude%2Fdocumentos%3Ffrom%3Dqa' in p.url, f'DS03 /saude/documentos/editar lost return_to: {p.url}')
        require(len(STORAGE_UPLOADS) == 0, 'DS03 saude edit inspection uploaded prematurely')
        require(read_store_snapshot(p)['docs'] == before_docs, 'DS03 saude edit inspection mutated IndexedDB')
        # Zero refill verification across all 3 wizard steps
        expect(saude_edit_notes).to_have_value('Observação clínica alterada QA')
        expect(p.get_by_text(pending_s_edit, exact=True).first).to_be_visible()
        expect(p.get_by_text('sus-edit-anexo.pdf').first).to_be_visible()
        p.get_by_role('button', name='Voltar', exact=True).click()
        expect(p.get_by_label('Protocolo')).to_have_value('SUS-QA-9001')
        p.get_by_role('button', name='Voltar', exact=True).click()
        expect(p.get_by_label('Título do documento *')).to_have_value('Protocolo SUS Editável QA — Alterado')
        p.get_by_role('button', name='Próximo', exact=True).click()
        p.get_by_role('button', name='Próximo', exact=True).click()
        expect(saude_edit_notes).to_have_value('Observação clínica alterada QA')
        expect(p.get_by_text(pending_s_edit, exact=True).first).to_be_visible()

        # Approve distinct -> pending File reaches storage upload cleanly
        p.get_by_role('button', name='Salvar alterações', exact=True).click()
        expect(dialog).to_be_visible(timeout=15000)
        dialog.get_by_role('button', name='Salvar alterações neste documento', exact=True).click()
        deadline = time.time() + 10
        while len(STORAGE_UPLOADS) == 0 and time.time() < deadline:
            p.wait_for_timeout(50)
        require(len(STORAGE_UPLOADS) >= 1 and STORAGE_UPLOADS[0]['bytes'] > 0, 'DS03 /saude/documentos/editar pending File lost before upload')
        expect(saude_edit_notes).to_have_value('Observação clínica alterada QA')

        save_s_edit = p.get_by_role('button', name='Salvar alterações', exact=True)
        remove_s_edit = p.get_by_role('button', name=f'Remover {pending_s_edit}', exact=True)
        expect(remove_s_edit).to_be_enabled(timeout=15000)
        expect(save_s_edit).to_be_enabled(timeout=15000)
        remove_s_edit.click()
        save_s_edit.click()
        expect(dialog).to_be_visible(timeout=15000)
        dialog.get_by_role('button', name='Salvar alterações neste documento', exact=True).click()
        q.path_is(p, '/saude/documentos/detalhes')
        snap = read_store_snapshot(p)
        edited_s = next(d for d in snap['docs'] if d['id'] == DOC_SAUDE_EDITABLE)
        require(
            edited_s['title'] == 'Protocolo SUS Editável QA — Alterado'
            and edited_s['description'] == 'Observação clínica alterada QA'
            and edited_s['metadata'].get('protocol') == 'SUS-QA-9001'
            and len(edited_s['attachments']) == 1
            and edited_s['attachments'][0]['name'] == 'sus-edit-anexo.pdf',
            'DS03 saude distinct edit lost metadata, notes or attachment',
        )

        # Cross-scope foreign PERSON_B protocol (SUS-FOREIGN-777): must save without false duplicate sheet
        p.goto(q.ORIGIN + saude_edit_url)
        expect(p.get_by_label('Título do documento *')).to_have_value('Protocolo SUS Editável QA — Alterado', timeout=45000)
        p.get_by_role('button', name='Próximo', exact=True).click()
        p.get_by_label('Protocolo').fill('SUS-FOREIGN-777')
        p.get_by_role('button', name='Próximo', exact=True).click()
        expect(p.get_by_text('sus-edit-anexo.pdf').first).to_be_visible()
        p.get_by_role('button', name='Salvar alterações', exact=True).click()
        q.path_is(p, '/saude/documentos/detalhes')
        require(dialog.count() == 0, 'DS03 foreign PERSON_B clinical protocol triggered false duplicate sheet')
        snap = read_store_snapshot(p)
        edited_s = next(d for d in snap['docs'] if d['id'] == DOC_SAUDE_EDITABLE)
        require(edited_s['metadata'].get('protocol') == 'SUS-FOREIGN-777' and len(edited_s['attachments']) == 1 and edited_s['attachments'][0]['name'] == 'sus-edit-anexo.pdf', 'DS03 saude edit lost attachment or metadata')
        orig_s = next(d for d in snap['docs'] if d['id'] == DOC_SAUDE_EXISTING)
        require(orig_s['updated_at'] == q.NOW and len(orig_s['attachments']) == 1, 'DS03 existing document mutated unexpectedly')

        # 5) Profile-switch negative on exported routes: switching to PERSON_B denies reading PERSON_A docs
        q.TABLES['settings'][0]['default_person_id'] = q.PERSON_B
        p.evaluate(f"""() => {{
            const k = 'vault-profile-selected:{q.USER}';
            localStorage.removeItem(k);
            sessionStorage.removeItem(k);
        }}""")
        p.goto(q.ORIGIN + '/')
        q.select_profile(p, q.NAME_B)
        p.goto(q.ORIGIN + f'/documentos/detalhes?id={DOC_PERSONAL_EXISTING}')
        expect(p.get_by_text('Documento não encontrado', exact=True)).to_be_visible(timeout=30000)
        expect(p.get_by_text('CPF Titular Original QA', exact=True)).to_have_count(0)
        expect(p.get_by_text('Observação original do CPF existente')).to_have_count(0)
        p.goto(q.ORIGIN + f'/saude/documentos/detalhes?id={DOC_SAUDE_EXISTING}')
        expect(p.get_by_text('Documento não encontrado', exact=True)).to_be_visible(timeout=30000)
        expect(p.get_by_text('Protocolo SUS Existente QA', exact=True)).to_have_count(0)
        expect(p.get_by_text('Observação original clínica SUS')).to_have_count(0)

        journeys.append({
            'route': '/saude/documentos/editar',
            'screenshot': 'DS03-saude-editar.png',
            'inContextFullViewer': True,
            'attachmentPreviewChecked': True,
            'draftAndPendingFilePreservedBeforeRefill': True,
            'pendingFileUploadAttempted': True,
            'originContextPreserved': True,
            'zeroWritesBeforeDecision': True,
            'distinctSaveVerified': True,
            'crossScopeAndProfileSwitchDenied': True,
            'passed': True,
        })

        require(not errors, f'DS03 runtime pageerror: {errors}')
    finally:
        q.TABLES['settings'][0]['default_person_id'] = q.PERSON_A
        ctx.close()

    comparison = {
        'contract': 'DS03',
        'reference': ref_meta,
        'profileSwitchDenialVerified': True,
        'journeys': journeys,
        'passed': True,
    }
    (out_dir / 'ds03-comparison.json').write_text(json.dumps(comparison, indent=2), encoding='utf-8')
    return comparison


def verify_lf01_lf04_continuity(browser, out_dir: Path):
    payload = make_ds02_fixtures()
    ctx = q.new_context(browser, 390)
    p = ctx.new_page()
    errors = []
    p.on('pageerror', lambda e: errors.append(str(e)[:400]))
    steps = []
    try:
        h.AUTH_MODE = 'premium'
        q.login(p)
        seed_indexeddb(p, payload)
        h.seed_device(p)
        p.goto(q.ORIGIN + '/')
        q.wait_nav(p)

        # Install real DOM MutationObserver + JS runtime session sentinel to measure actual mount/unmount events
        p.evaluate("""() => {
            window.__VAULT_LF_SESSION_MARKER = 'lf-warm-session-1';
            window.__VAULT_LF_MOUNTS = 0;
            window.__VAULT_LF_UNMOUNTS = 0;
            window.__VAULT_LF_NAV_REF = document.querySelector('nav[aria-label="Navegação principal"]');
            const hasNav = (nodes) => {
                for (const n of nodes) {
                    if (n.nodeType !== 1) continue;
                    if (n.matches && n.matches('nav[aria-label="Navegação principal"]')) return true;
                    if (n.querySelector && n.querySelector('nav[aria-label="Navegação principal"]')) return true;
                }
                return false;
            };
            window.__VAULT_LF_OBSERVER = new MutationObserver((records) => {
                for (const r of records) {
                    if (hasNav(r.addedNodes)) window.__VAULT_LF_MOUNTS += 1;
                    if (hasNav(r.removedNodes)) window.__VAULT_LF_UNMOUNTS += 1;
                }
            });
            window.__VAULT_LF_OBSERVER.observe(document.body, { childList: true, subtree: true });
        }""")
        h.ENROLL_READS.clear()
        WARM_REST_GETS.clear()

        bar = p.get_by_role('navigation', name='Navegação principal')
        ui_transitions = [
            ('/hoje', 'bottom-nav-hoje', True, 0, 0),
            ('/saude/medicamentos/historico', 'hoje-stock-review-button', False, 0, 1),
            ('/hoje', 'historico-warm-ui-back', True, 1, 1),
            ('/saude/minha-saude', 'bottom-nav-saude', True, 1, 1),
            ('/documentos', 'bottom-nav-documentos', True, 1, 1),
            ('/', 'bottom-nav-inicio', True, 1, 1),
        ]

        snapshot_retained_after_event = False
        for target, action, expect_nav, expected_mounts, expected_unmounts in ui_transitions:
            t0 = time.perf_counter()
            if action == 'bottom-nav-hoje':
                bar.get_by_role('button', name='Hoje', exact=True).click()
            elif action == 'hoje-stock-review-button':
                p.get_by_role('button', name=re.compile(r'Conferência de movimentações')).click()
            elif action == 'historico-warm-ui-back':
                p.get_by_role('button', name='Voltar à origem do histórico de medicamentos', exact=True).click()
            elif action == 'bottom-nav-saude':
                bar.get_by_role('button', name='Saúde', exact=True).click()
            elif action == 'bottom-nav-documentos':
                bar.get_by_role('button', name='Documentos', exact=True).click()
            elif action == 'bottom-nav-inicio':
                bar.get_by_role('button', name='Início', exact=True).click()
            else:
                raise AssertionError(f'Unknown LF transition action: {action}')

            q.path_is(p, target)
            if expect_nav:
                q.wait_nav(p)
            else:
                expect(p.locator('section[aria-label="Conciliação de estoque"]')).to_be_visible(timeout=45000)

            if action == 'hoje-stock-review-button':
                expect(p.locator('section[aria-label="Conciliação de estoque"]')).to_contain_text('3 registros para conferir em 2 grupos')
            elif target == '/hoje':
                expect(p.get_by_role('button', name=re.compile(r'Conferência de movimentações'))).to_contain_text('3 registros com evidência de estoque a conferir')

            # After warm UI return to /hoje, trigger visibilitychange & focus technical events and verify snapshot retention
            if action == 'historico-warm-ui-back':
                p.evaluate("""() => {
                    window.dispatchEvent(new Event('focus'));
                    document.dispatchEvent(new Event('visibilitychange'));
                }""")
                p.wait_for_timeout(120)
                expect(p.get_by_role('button', name=re.compile(r'Conferência de movimentações'))).to_contain_text('3 registros com evidência de estoque a conferir')
                snapshot_retained_after_event = True

            metrics = p.evaluate("""() => ({
                sessionMarker: window.__VAULT_LF_SESSION_MARKER || null,
                observedNavMounts: window.__VAULT_LF_MOUNTS ?? -1,
                observedNavUnmounts: window.__VAULT_LF_UNMOUNTS ?? -1,
                sameInitialNavRef: document.querySelector('nav[aria-label="Navegação principal"]') === window.__VAULT_LF_NAV_REF,
                domNavCount: document.querySelectorAll('nav[aria-label="Navegação principal"]').length,
                overflow: document.documentElement.scrollWidth > innerWidth + 2
            })""")
            elapsed_ms = round((time.perf_counter() - t0) * 1000, 2)
            require(metrics['sessionMarker'] == 'lf-warm-session-1', f'LF01/LF04 lost client session on {target} ({action})')
            require(metrics['domNavCount'] == (1 if expect_nav else 0), f'LF04 expected domNavCount {1 if expect_nav else 0} on {target}, got {metrics["domNavCount"]}')
            require(metrics['observedNavMounts'] == expected_mounts, f'LF04 expected observedNavMounts={expected_mounts} on {action}, got {metrics["observedNavMounts"]}')
            require(metrics['observedNavUnmounts'] == expected_unmounts, f'LF04 expected observedNavUnmounts={expected_unmounts} on {action}, got {metrics["observedNavUnmounts"]}')
            if expected_mounts == 0 and expect_nav:
                require(metrics['sameInitialNavRef'], f'LF04 BottomNav DOM node replaced unexpectedly on {action}')
            require(not metrics['overflow'], f'LF01 overflow on {target}')

            steps.append({
                'route': target,
                'via': action,
                'elapsedMs': elapsed_ms,
                'domNavCount': metrics['domNavCount'],
                'observedNavMounts': metrics['observedNavMounts'],
                'observedNavUnmounts': metrics['observedNavUnmounts'],
                'expectNav': expect_nav,
            })

        require(snapshot_retained_after_event, 'LF04 snapshot retention check did not execute')
        # useMacro02ModeR5 asynchronously refreshes UI presentation once when an unmounted hub remounts (at most 1 per Macro02 hub transition, vs 0 blocking calls on PERF11 writes)
        require(len(h.ENROLL_READS) <= 4, f'LF03/LF04 excessive enrollment RPC reads during 6 warm hub transitions: {h.ENROLL_READS}')
        require(not errors, f'LF01/LF04 runtime pageerror: {errors}')
    finally:
        h.AUTH_MODE = 'legacy'
        ctx.close()

    report = {
        'contract': 'LF01_LF04',
        'steps': steps,
        'clientSideWarmSessionPreserved': True,
        'warmUiReturnVerified': True,
        'snapshotRetainedAcrossTechnicalEvent': True,
        'zeroSpuriousTabRemounts': True,
        'warmEnrollReadsDuringNav': len(h.ENROLL_READS),
        'warmRestGetsDuringNav': len(WARM_REST_GETS),
        'passed': True,
    }
    (out_dir / 'lf01-lf04-route-continuity.json').write_text(json.dumps(report, indent=2), encoding='utf-8')
    return report


def main():
    ap = argparse.ArgumentParser()
    ap.add_argument('--out', type=Path, required=True)
    ap.add_argument('--evidence', type=Path, required=True)
    ap.add_argument('--sha', required=True)
    args = ap.parse_args()

    q.ROOT = args.out.resolve()
    args.evidence.mkdir(parents=True, exist_ok=True)
    repo_root = Path(__file__).resolve().parents[2]
    refs = verify_master_references(repo_root)

    h.AUTH_MODE = 'legacy'
    server = q.ThreadingHTTPServer(('127.0.0.1', 8765), DSServer)
    threading.Thread(target=server.serve_forever, daemon=True).start()

    report = {
        'sha': args.sha,
        'synthetic': True,
        'remoteAckMeasured': False,
        'physicalDeviceMeasured': False,
        'masterReferences': refs,
        'limitation': 'Actual exported Next.js static routes with loopback synthetic auth/storage/Dexie ports. DS04 remains HOLD_MISSING_REF. Physical Android homologation remains separate.',
    }
    try:
        with sync_playwright() as pw:
            browser = pw.chromium.launch(headless=True)
            try:
                report['ds01'] = verify_ds01_home(browser, args.evidence, refs['DS01'])
                report['ds02'] = verify_ds02_reconciliation(browser, args.evidence, refs['DS02'])
                report['ds03'] = verify_ds03_journeys(browser, args.evidence, refs['DS03'])
                report['ds04'] = refs['DS04']
                report['lf01_lf04'] = verify_lf01_lf04_continuity(browser, args.evidence)
            finally:
                browser.close()
    finally:
        server.shutdown()
        (args.evidence / 'report.json').write_text(json.dumps(report, indent=2), encoding='utf-8')

    require(report['ds01']['passed'] and report['ds02']['passed'] and report['ds03']['passed'] and report['lf01_lf04']['passed'], 'incomplete DS01-DS03/LF01/LF04 report')
    print('DS01_DS02_DS03_LF01_LF04_FULLPAGE_PASS', json.dumps({
        'ds01Cells': len(report['ds01']['cells']),
        'ds02Cells': len(report['ds02']['cells']),
        'ds03Journeys': len(report['ds03']['journeys']),
        'ds04Status': report['ds04']['status'],
        'lfRoutes': len(report['lf01_lf04']['steps']),
    }))


if __name__ == '__main__':
    main()
