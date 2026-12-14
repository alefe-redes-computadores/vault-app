# Guardian XXII-R2 — Fase G / checkpoint de implementação

Estado: DRAFT / HOLD MERGE E PROMOÇÃO. Não é certificação.
Baseline: 45b32f8a9069f4d02485ae98ec0ff3463c49475b; tree 297efc8dee3f9e8b85b88875336bebf43810ad91.
Branch única: engineering/guardian-xxii-phase-g.
Patrimônio: VAULT-XXII-Auditoria.html, VAULT-XXII-Matrizes.xlsx, VAULT-XXII-Evidencias.zip; 157/157 hashes verificados nesta sucessão. Inventários e resultados desfavoráveis mantidos na Biblioteca; não houve novo inventário.

## Integrações
- 584f1a6121153a0025f317e8a717fbf2f952de31: replay canônico ampliado; R5 transitório com retry limitado; dias ordenado e alertas indexados; elegibilidade documental antes do vencedor.
- 7c93473ecaaa7a893be1935ef6bf6dda40b275f0: visibilidade de retirada e separação explícita; leitura de recibo ampliada; dispensa contextual antes do limite e testes direcionados.
- Este delta: reutilização de destinos do Mapa no Brain (19 entradas comuns) e oportunidade documental de fornecimento baseada exclusivamente em relações reais e escopo.

## Pendências bloqueantes
- pontual.patch não aplicado: exige decisão explícita, persistência de proveniência, edição e prova remota; não inferir origem habitual nem alterar dados em produção.
- Replay com contagem de estoque explícita: recusa conservadora até provar intenção por recibo completo; não certificado. Idempotência completa, todos os consumidores e ACK real ainda precisam de validação.
- R5: recuperar automaticamente todos os estados recuperáveis no host, revisar UX manual sem contornar autoridade; continuidade de formulários após interrupção e revisão dos bloqueios globais.
- G02: equivalência e benchmarks na candidata, PERF11, processamento e memória.
- G03: registro semântico completo, permissões, demais relações, projeções compartilhadas e descoberta progressiva. Oportunidade adicional não significa cobertura integral.
- G04: H01, testes cumulativos V63/V70/TS/Macro02/RX04, Web/Android, revisão independente e homologação física.

## Execução e proteção
Clone local indisponível por DNS; execução de comandos do repositório depende do runner GitHub. CI direcionado reutiliza testes existentes com dados sintéticos, sem build/publicação. Não declarar PASS antes do readback. Nenhuma alteração em main, Supabase, RLS, migrations, dados pessoais, build B2418 ou promoção anterior. Rollback da candidata por revert de commits na branch; sem force push. Gate completo somente após consolidar contratos.

## Incremento G01 — fornecimento independente (candidata)
Primeiro laboratório 49348498690: seis suítes direcionadas e TS SUCCESS no HEAD 97c070f4001a5c7ab35d67bb6fff9a5ff82e8359. Incorporado o princípio de pontual.patch com decisão transacional sobre cadastro atual, proveniência humana no campo de observações existente (transportado por R6), proteção em edição e interface sem toque adicional. Compra independente sem plano próprio não governa retorno público de outro evento. Clientes legados que não enviam a opção preservam origem pública conhecida no escritor novo; compatibilidade de editores anteriores e persistência remota real ainda não comprovadas. Nenhuma migration. Teste novo inclui rollback, fila, ACK sintético e edição. Ainda HOLD.

## XXII-R2 — regressão de fixture e prova PostgreSQL
Run 49350148736 FAIL: cenário independente executado após outras intenções pendentes, recusa legítima M02_RESIDUAL_CLINICAL_PENDING. Isolado o cenário em execução separada da mesma suíte; preservada e testada a recusa anterior ao ACK e retomada posterior. Acrescentado cenário de recibo independente ao laboratório PG17 R7 existente, sem alterar migrations nem expectativas históricas. R5: após recuperação positiva, solicitar nova resolução canônica mesmo se evento de atualização não alcançar consumidor; sem concessão pelo retorno da recuperação. Gates novos ainda pendentes.

## MASTER P0 — queue eligibility and automatic wake
PR #72 comment 7708360875. Prior HEAD 48f5db338f0743d7d45949ddf59593637e1eb3c9: run 49351807987 SUCCESS (targeted, PostgreSQL R7 independent receipt and TS). Local eligibility reason for actual skip paths, exact queue revision guard, diagnosis and event-driven wake of the existing processor for a known device. No change to epoch policy, canonical request or ACK. No polling for authority-only holds. New tests pending; full processor-to-ACK-to-recovery UI and physical incident attribution not certified.

## MASTER P0 — reason-aware access, exact guard
Run 49352839698: directed and PostgreSQL PASS, TypeScript failed TS2367 (visibility narrowed across async work). Visibility rechecked through function at each boundary; no guard removed. Known-device routine recovery no longer has generic manual verification CTA in the recovery panel. First authorization of an unrecognized device retains an explicit action; denial and incompatible/ambiguous queue explain the condition without a misleading action. Fresh resolution after verification stays mandatory. Full candidate and physical proof pending.

## MASTER P0 — one item, shared dispatch path
The queue processor now invokes a shared dispatch gate with the exact existing transport/finalizer; local eligibility changes are guarded by full row revision/payload and cannot dispatch a superseded row. Preserved the original non-clinical owner/delegation paths instead of generalizing the protected clinical owner guard. Added integrated synthetic test: mismatched epoch preserves a single actual Dexie intent, real gate re-evaluates under the legitimate current enrollment, actual compound transport/finalizer checks exact ACK, real device recovery and actual UI hook reach a fresh positive authority state. Auth and snapshot comparison ports are synthetic; physical incident and cumulative gates not certified until readback.

## G03 — canonical capabilities and reusable projection
Run 49354139447 SUCCESS at 63120bd2ab3ca05a9d26c06f39b7e84185f11176; MASTER P0 one-item marker verified and independent review requested. This delta derives all 61 unique routes from canonical Map and the 3 existing Brain-only destinations. 22 curated resources and 39 directory-only resources remain differentiated: no expanded duplicate menu or entitlement grant. Added explicit historical prescription link projection with date, account, person, medication and two distinct existing record IDs. Shared provider snapshot projection reused by Home/Brain via WeakMap, no authority cache. New synthetic tests pending. Broader contextual action coverage and durable session drafts still outstanding.

## G01 — durable local care draft journal
Existing `vital_drafts` store reused; no schema migration, remote write or localStorage clinical payload. Account/person guard, CAS revision, seven-day expiry, scoped hydration; durable rows restore as unconfirmed drafts without receipts/credits and require explicit review. Confirmed rows are omitted from journal. Actual Dexie test closes and reopens database, checks ownership, CAS, expiry and no clinical/queue writes. Existing UI now connects to journal and exposes write failure; browser synthetic fixture uses isolated Dexie/auth ports. Current editor fields are checkpointed on the existing modal close/history callback, not guaranteed on forced process termination while typing. No physical Android certification; no claim of full continuity coverage. New tests pending.

## Cumulative certification checkpoint
Run 49355962992 SUCCESS, marker XXII_CANONICAL_CAPABILITY_REGISTRY_SCOPED_RELATIONS_SHARED_PROJECTION_PASS. Run 49356496224 SUCCESS, marker XXII_CARE_DRAFT_JOURNAL_REOPEN_SCOPE_CAS_EXPIRY_NO_CLINICAL_WRITE_PASS. Reused the existing Phase F cumulative workflow on the single Phase G branch (no parallel release or signing); added source-matched G02 benchmarks against baseline 45b32f8, with exact Home callbacks, actual alert producers, paired timing, equality and all samples/maxima. No threshold of existing gates changed. These runs do not constitute authorization to merge. Full browser/export, H01, V63/V70, PERF11 and additional equivalence evidence pending. Draft editor forced kill while typing and broader contextual coverage remain known limitations.

## Cumulative gate correction
Run 49357072601: RX04, P0 authority and care civil-time suites PASS, TSC PASS; V63/V70 aggregate blocked by obsolete literal extraction in stability-reconciliation test, browser fixture fails to resolve Dexie in virtual namespace, projection benchmark canceled at 20-min performance job limit before any samples emitted. Retain failed run. Fix actual processor extraction to execute new gate plus existing send/finalizer, keep all nine historical assertions and add authority/superseded negatives. Fix esbuild resolveDir; retain actual Dexie browser fixture. Move exact source-matched history benchmark to already provisioned Chromium in browser job (real IndexedDB, same 72 comparisons, 96 alerts, full sample/maxima and same P95 gate; no extra runner or threshold relaxation). PERF11 separate unchanged. New cumulative run pending. No claim of publication or complete G01–G04.

## G01–G04 — consolidated continuity and relation increment
Run 49363930327 SUCCESS and run 49363930250: clinical SUCCESS (V63 595/595, V70, TSC, RX04), performance SUCCESS (historical and Premium PERF11), RC01/CD07/BR04 actual browser 932 assertions PASS, exact source matched history/alert benchmark PASS with 168 equal projections (10k history P95 296.9→7.7ms; 500/5000 alerts 20.539→4.079ms; smallest alerts P95 0.094→0.103ms). Browser-and-exports FAIL at J01 because the isolated fixture did not expose persons and vital_drafts, not a grant to bypass journal. The delta adds those stores and scoped person seed to existing synthetic Dexie. Adds 220ms coalesced valid open-editor draft checkpoint, stable editor seed, visibility/pagehide best effort, duplicate/scope/invalid slot guards, actual browser reload after confirmed local checkpoint and explicit canonical confirmation afterwards. No absolute guarantee for process termination before an IndexedDB commit; no automatic clinical records. Adds two explicit discovery relations: independent acquisition provenance and canonical consultation/exam order, using scope, temporal validity and ID links. Gates pending on new HEAD; retain prior failure and all existing thresholds. No productive changes.
