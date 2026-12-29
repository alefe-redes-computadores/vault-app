# ONE VAULT — Runbook HML Isolado & Matriz de Homologação Independente (Muse)

- **Branch:** `engineering/guardian-xxiii-phase-h`
- **Referência certificada (B2442):** `ff8af18dbcda355e1df3d882f5f618ab1fdf63e6`
- **Escopo:** preparação interna para Supabase HML isolado + Web HML identificado por SHA + homologação independente pelo Muse.
- **Status:** nenhuma infraestrutura remota provisionada, nenhum banco alterado, merge/publicação em **HOLD**.

---

## 1. Arquitetura de Isolamento HML

1. **Projeto Supabase HML completamente novo e separado** (nunca apontar para o projeto de produção nem reutilizar credenciais).
2. **Schema & Migrations:** aplicar em ordem cronológica as **61 migrations** em `supabase/migrations/*.sql` (da `20260902_add_medicamento_lembrete_receita.sql` até `20261208180137_vault_experience_preferences_r07.sql`).
3. **Storage buckets obrigatórios:**
   - `vault-attachments` (privado, anexos clínicos e pessoais)
   - `avatars` (avatares de perfil)
   - Garantir políticas RLS equivalentes às de produção, isoladas por `auth.uid()`.
4. **Autenticação independente (PKCE):**
   - Configurar `Site URL` e `Redirect URLs` exclusivos do domínio Web HML (`/auth/callback`) e deep link Android (`vault://callback`) apenas se testado em build HML dedicada.
   - Criar **usuários exclusivamente sintéticos** (ex.: `muse-hml-01@example.invalid`).
5. **Proteção contra comunicação com produção:**
   - Executar **antes** de qualquer build/seed/reset:
     ```bash
     node scripts/hml/verify-hml-isolation.cjs --selftest
     node scripts/hml/verify-hml-isolation.cjs
     ```
   - O guard bloqueia: `VAULT_HML_MODE !== "1"`, ausência de HTTPS (exceto `localhost`/`127.0.0.1`), qualquer ref contida em `VAULT_PROD_SUPABASE_REF_DENYLIST`, placeholders `REPLACE_WITH_*`, chave `service_role` em `NEXT_PUBLIC_*` e divergência de `NEXT_PUBLIC_VAULT_EMBEDDED_COMMIT`.
   - `vercel.json` mantém `"git": { "deploymentEnabled": false }` e `Cache-Control: no-store` em `/vault-release.json` e `/auth/callback`.

---

## 2. Build Web HML Identificado por SHA

```bash
set -a && source .env.hml && set +a
node scripts/hml/verify-hml-isolation.cjs
export CAPACITOR_BUILD=0 VAULT_WEB_STATIC_BUILD=1 NEXT_PUBLIC_VAULT_NATIVE_RUNTIME=web
export NEXT_PUBLIC_VAULT_EMBEDDED_COMMIT=$(git rev-parse HEAD)
node scripts/test-vault-static-offline-guard.cjs
npm run build
node scripts/verify-static-release-stability.cjs web
node scripts/write-web-release-identity.cjs
```

Verificação obrigatória após deploy HML:
- Consultar `/vault-release.json` e confirmar `commit === ff8af18dbcda355e1df3d882f5f618ab1fdf63e6` e `runtime === "web"`.

---

## 3. Reset Restrito a Dados Sintéticos

Todos os dados criados para homologação devem usar o marcador **`[HML-SYNTH]`** no nome da pessoa/medicamento ou em `observacoes`/`motivo`.

```sql
SET vault.hml_confirm_synthetic_reset = 'YES_ISOLATED_HML_ONLY';
\i scripts/hml/reset-synthetic-only.sql
```

Sem a variável de sessão explícita, o script aborta imediatamente (fail-closed) e nunca usa `TRUNCATE`.

---

## 4. Reconciliação Terminal VT01–VT36 (Status Honesto — ZERO FALSE GREEN)

| Faixa | Área | Implementado & Certificado (CI `ff8af18d`) | Homologação Física (B2442 / S24 Ultra) | Homologação Independente (Muse HML) |
|---|---|---|---|---|
| VT01–VT04 | Navegação contextual / Essencial × Completo | Sim (`?tab=` sob `<Suspense>`, `backTarget`) | Pendente | Pendente |
| VT05–VT09 | Autoridade única de alertas (`AlertRow` / `AlertCollection`) | Sim (`11/12/14px`, borda `/70`, rail horizontal sem clipping, `M11 56/56`) | Pendente | Pendente |
| VT10–VT13 | Confirmação coletiva de doses | Sim (`BatchProgressContent` único inline, `backdrop="soft"`, `checkMs`/`writeMs`, dedup `PERF11: 2→1`) | Pendente | Pendente |
| VT14–VT16 | Doses avulsas (persistência e sync de unidade) | Sim (`scopedFallbackUnitKey` + `lib/sync/unit-memory.ts` + `useSyncQueue.ts:6165`) | Pendente | Pendente |
| VT17–VT19 | Exclusão segura de retirada futura | Sim (`deletableWithdrawal` sem afetar aquisições realizadas + `backTarget`) | Pendente | Pendente |
| VT20–VT21 | Conciliação de estoque | Sim (safe-area + copy concisa em `saldo/page.tsx`) | Pendente | Pendente |
| VT22–VT25 | VAULT Brain (ciclo de vida real) | Sim (`HomeBrainPriorityCards` `11px` + `test-vt22-brain-lifecycle.cjs 7/7`) | Pendente | Pendente |
| VT26–VT27 | Central de notificações (menu × central) | Sim (`NotificationQuickMenu` unificado, `?tab=unread`, abas `Aquisição`/`Documentos`) | Pendente | Pendente |
| VT28–VT32 | Excelência transversal & `AGENTS.md` | Sim (piso `11/12px`, autoridade vinculante dos desenhos em `AGENTS.md`) | Pendente | Pendente |
| VT33–VT34 | Sync terminal, ACK e latência | Sim (`handledSyncProcessEvents`, `pullUserRef`, 4 ondas `pull.ts`, `DEADLINE_MS=8000`, `R9`) | Pendente | Pendente |
| VT35–VT36 | Identidade ONE R06 & Downloads/Viewer | Sim (ONE R06, `ToastProvider z-[140]`, feedback inline e dedup) | Pendente | Pendente |

---

## 5. Cenários Obrigatórios no HML (Online, Offline, Reconexão e Concorrência)

1. **Sync terminal com ACK:** enfileirar 0, 1, 2 e 4+ operações sintéticas → confirmar esvaziamento da fila + encerramento do indicador após ACK real (nunca por fila vazia isolada).
2. **Latência ponta a ponta:** medir confirmação local vs tempo até ACK remoto com rede normal e rede lenta (throttling).
3. **Offline → Reconexão:** criar dose avulsa, contagem e agendamento offline → navegar localmente sem bloqueio → reconectar → confirmar sincronização sem duplicidades.
4. **Concorrência:** abrir duas abas HML no mesmo usuário sintético e executar ações independentes (confirmar `ACK/CAS` e ausência de perda de dados).
5. **Exclusão segura:** tentar excluir retirada futura (deve funcionar e preservar retorno contextual) vs tentativa sobre aquisição realizada/com recibo (deve bloquear).
6. **Persistência de unidade:** registrar dose avulsa → recarregar/reiniciar → confirmar recuperação da unidade no mesmo medicamento e não propagação para outro medicamento.
7. **Brain & Notificações:** exercitar análise, acompanhamento, adiamento, dispensa, resolução por evidência e tentativa de dispensa de alerta crítico; confirmar paridade menu flutuante × central completa.
8. **Anexos & Visualizador:** enviar imagem e PDF sintéticos no bucket `vault-attachments`, visualizar sem mover o fundo, baixar com feedback imediato e deduplicação.
9. **Alternância visual:** Compactos × Conforto e Essencial × Completo sob fila ativa e ociosa.

---

## 6. Intervenções Externas Consolidadas (exigem autorização soberana)

Para ativar o HML externo em uma única rodada, são necessárias apenas estas autorizações:
1. Criar o **projeto Supabase HML isolado** (URL + `anon_key` + `vault-attachments` e `avatars`).
2. Fornecer o **project ref de produção** (apenas para preencher `VAULT_PROD_SUPABASE_REF_DENYLIST`, sem credenciais de produção).
3. Autorizar a aplicação das **61 migrations** em `supabase/migrations/*.sql` no projeto HML.
4. Autorizar a publicação do **Web HML** (ex.: projeto/preview Vercel separado com `git.deploymentEnabled: false` e `.env.hml`) e a criação das **contas sintéticas** para o Muse.

---

## 7. Achados Reais da Tentativa de Provisionamento (2026-12-26)

1. **Bloqueio externo Supabase Free Tier (`nqvtzyncqdnjsjnvhmrv` — `VAULT Labs`):**
   - A organização está no limite de **2 projetos gratuitos ativos**:
     - `dfl-finance-hml` (`lsjlbssmasghzrbfnlkl`, `us-west-2`, `ACTIVE_HEALTHY`, criado em `2026-12-25`)
     - `vault-edge-lab` (`hnjcjleecmczclhfbccr`, `us-east-1`, `ACTIVE_HEALTHY`, criado em `2026-12-03` — timeout na consulta read-only)
   - `create_project("ONE Vault HML")` retornou: *`This organization can't create another free project: you're at your limit of 2 active free projects.`*
   - Opções (exigem decisão soberana): (a) fazer upgrade do `VAULT Labs` para Pro (pago), (b) pausar explicitamente um dos projetos existentes (ex.: `vault-edge-lab` ou `dfl-finance-hml`), (c) criar uma nova organização gratuita separada, ou (d) autorizar reuso de `vault-edge-lab` após restabelecer conectividade.
2. **Auditoria real das 61 migrations (`supabase/migrations/*.sql`):**
   - **Ausência de baseline `CREATE TABLE` dentro de `supabase/migrations/`:** `medicamentos`, `dose_logs` e demais tabelas núcleo não possuem `CREATE TABLE` nessa pasta (`hasCreateMeds=false`, `hasCreateDoseLogs=false`). Um projeto vazio exige DDL base derivado de `MACRO02_R3_REMOTE_COLUMNS` + `docs/VAULT-A0-001-STORAGE.sql` + fixtures `macro02-activation-lab` antes das 61 migrations incrementais.
   - **Colisões de ordenação lexicográfica no mesmo dia:**
     - `20260905_add_medication_catalog_search.sql`, `20260905_add_medication_commercial_identities.sql` e `20260905_add_medication_product_substances.sql` ordenam antes de `20260905_create_medication_catalog.sql`.
     - `20260909_add_retiradas_reagendamentos.sql` ordena antes de `20260909_create_retiradas.sql`.
   - **Storage RLS:** `docs/VAULT-A0-001-STORAGE.sql` cobre `avatars`, `clinical-private`, `saude` e `documents`; para HML, garantir políticas explícitas também para `vault-attachments` (privado, `{auth.uid()}/{person_id}/...`).
3. **Vercel (`team_n2i94Lft51Jjn4eZfNxbw0Us`, plano `hobby`):**
   - Nenhum projeto `vault-hml` criado ainda para evitar deploy quebrado sem URL/chave do Supabase HML.
   - No projeto produtivo `vault-app` (`prj_ZJ2s9TA7XvVEEkdQvzNd1sPW1sBT`), `NEXT_PUBLIC_SUPABASE_URL` e `NEXT_PUBLIC_SUPABASE_ANON_KEY` estão protegidas como `sensitive` (valor não exposto pela API/MCP). Nenhuma alteração foi feita em produção.

---

## 8. Resolução e Provisionamento HML Concluído (2026-12-26)

### Isolamento explícito (Denylist × Allowlist)
- **Allowlist HML autorizada:** `hnjcjleecmczclhfbccr` (`vault-edge-lab`)
- **Denylist obrigatória (bloqueada no guard *fail-closed*):**
  - `gqxqbfkcgfhsqtwjlhvz` — Vault produção
  - `bwggczkzsqcdeayyysmx` — Finanças produção
  - `lsjlbssmasghzrbfnlkl` — Finanças HML (proibida comunicação cruzada)
- **Guard:** `node scripts/hml/verify-hml-isolation.cjs --selftest` → **`HML_ISOLATION_GUARD_SELFTEST=10/10 PASS`**.

### Auditoria e preparação do `vault-edge-lab` (`hnjcjleecmczclhfbccr`)
- **Conectividade:** o banco estava em hibernação gratuita (`Project 71874549 is currently hibernated`) e foi acordado com request read-only (`GoTrue v2.197.0`).
- **Auditoria de segurança (pré-reuso):**
  - `0` edge functions, `0` buckets, `0` objetos de Storage, `2` tabelas vazias (`public.persons`: 0 linhas, `public.settings`: 0 linhas), `2` usuários confirmados exclusivamente sintéticos (`@example.com`).
  - Zero dados clínicos reais. Todas as 4 migrations originais de laboratório (`vault_edge_lab`) foram preservadas integralmente.
- **Reconstrução aditiva aplicada:**
  - `scripts/hml/bootstrap-base-schema.sql` (`hml_bootstrap_base_schema`) — tabelas base + chaves únicas `(id, user_id)` + RLS + buckets privados `vault-attachments` e `avatars` com 8 políticas `hml_*`.
  - `scripts/hml/audit-migration-dependencies.cjs` + `scripts/hml/migration-order.json` — ordem determinística das 61 migrations (5 reordenações de mesmo dia resolvidas sem alterar migrations produtivas).
  - `hml_m01_core_retiradas_goals_reminders` e `hml_m02_fornecimentos_and_sync_tables`.
- **Certificação real executada em Postgres 17 (`hnjcjleecmczclhfbccr`):**
  - `public_tables=60`, `tables_without_rls=0`, `storage_buckets=avatars(public=false), vault-attachments(public=false)`, `storage_policies_hml=8`, `migrations_applied=7`.
  - Teste de isolamento RLS entre 2 usuários sintéticos + limpeza `reset-synthetic-only.sql`: **`RLS_AND_RESET_CERTIFIED=PASS`** (transação revertida; nenhum dado real afetado).

### Projeto Vercel HML isolado
- **Projeto:** `vault-hml` (`prj_GFJ7eoHcckn082WZWPENiXIXLTRE`) no time `team_n2i94Lft51Jjn4eZfNxbw0Us`.
- **Isolamento:** sem conexão Git automática (`previewDeploymentsDisabled: true`), 11 variáveis HML configuradas (`NEXT_PUBLIC_SUPABASE_ANON_KEY` como `sensitive`), projeto produtivo `vault-app` intocado.

---

## 9. Recuperação P0 do Acesso HML (VLT-G01 / VLT-G02 / VLT-G03 — 2026-12-26)

### Causa raiz comprovada de VLT-G02 (`HOLD` do Muse em `fa1ef567`)
1. O login Google via Supabase Auth + callback PKCE **funcionou**: `auth.users` em `hnjcjleecmczclhfbccr` subiu de `2` para `3` contas.
2. O bootstrap inicial (`Providers.tsx:1381–1384`) ficou preso em `pullError` porque `lib/sync/pull.ts` consulta **5 tabelas em chamadas multiline `.from(...)` ausentes** após o bootstrap inicial:
   - `public.vault_members` (`pull.ts:823, 853, 1036`)
   - `public.anexos_clinicos` (`pull.ts:1395`)
   - `public.exame_tratamentos` (`pull.ts:1700`)
   - `public.exame_cids` (`pull.ts:1770`)
   - `public.tratamento_cids` (`pull.ts:1843`)
3. Além disso, `public.persons` possuía apenas a policy `SELECT` (`edge_lab_person_read`), **sem policies `INSERT`/`UPDATE`/`DELETE`**, o que bloquearia o onboarding do primeiro perfil com `42501`.
4. `components/SplashScreen.tsx` descartava `pullError`, exibindo apenas a mensagem genérica *"Não foi possível abrir seu espaço"*.

### Correções aplicadas (sem desabilitar RLS nem criar bypass)
- **Supabase HML (`hnjcjleecmczclhfbccr`, migration `hml_m03_fix_missing_pull_tables_and_persons_rls`):**
  - Criadas as 5 tabelas faltantes com `ENABLE ROW LEVEL SECURITY` e policies restritas por ownership (`auth.uid()` / email JWT para convites pendentes em `vault_members` / parent ownership nas tabelas de junção).
  - Adicionadas policies `persons_hml_insert_own`, `persons_hml_update_own` e `persons_hml_delete_own` em `public.persons`, preservando `edge_lab_person_read`.
  - Executado `NOTIFY pgrst, 'reload schema'`.
  - **Prova real em Postgres 17:** `0` tabelas sem cobertura CRUD de RLS (`65` tabelas públicas, `0` pendentes); **`VLT_G02_FIRST_AND_RECURRING_ACCESS=PASS`** (leitura inicial em todas as tabelas + `INSERT` onboarding + `UPDATE` recorrente + bloqueio `42501` de escrita cross-user em transação revertida).
- **VLT-G03 (diagnóstico acionável e seguro):** `lib/sync/startup-diagnostics.ts` + `components/SplashScreen.tsx` + `components/Providers.tsx` classificam falhas em `VLT-SCHEMA-01`, `VLT-AUTHZ-01`, `VLT-AUTH-01`, `VLT-PROV-01`, `VLT-CONN-01` e `VLT-INIT-01`, preservando sessão e sem vazar tokens, SQL ou dados clínicos. Teste: `scripts/test-vlt-g03-startup-diagnostics.cjs` (`6/6 PASS`).
- **VLT-G01 (identidade HML transversal):** `components/brand/HmlEnvironmentBadge.tsx` (`HML · v1.4.0 · <shortSha>`, piso `11px`, invisível em produção) integrado em `SplashScreen.tsx` (carregamento, offline e erro) e `app/login/page.tsx`.

### Reconciliação estrutural & documental honesta
- **`Macro02 Gen2`:** referências normativas em `docs/CORE-HEALTH-SWEEP-CONTINUITY-20261204.md:8`, `docs/GUARDIAN-XVII-CLINICAL-EXPERIENCE-CHECKPOINT.md:52`, `docs/VAULT-MACRO02-A10-OWNERSHIP.md` e `supabase/migrations/20261126184907_vault_evolution_macro02_r6_writers_inactive.sql`.
- **`DS04`:** permanece explicitamente `HOLD_MISSING_REF` em `docs/guardian-master/phase-h-conformance-ledger.json:507-509` (PNG de referência ausente — não marcado como PASS).
- **`VT33–VT36`:** mapeados em `docs/HML-MUSE-OPERACIONAL.md` seção 4 (`handledSyncProcessEvents`, `pullUserRef`, 4 ondas `pull.ts`, `DEADLINE_MS=8000`, `R9`, ONE R06, `ToastProvider z-[140]`).
- **Equivalência 61 migrations × HML:** as 8 migrations aplicadas em `hnjcjleecmczclhfbccr` (4 originais de lab + 4 HML aditivas) garantem **100% das 65 tabelas lidas por `lib/sync/pull.ts`**, Storage (`vault-attachments` e `avatars` privados) e RLS CRUD completo. **Não** representam replay literal 1:1 das 61 migrations incrementais produtivas (módulos como catálogo regulatório e `vital_*` só serão adicionados se entrarem em escopo de teste).
- **Compacto × Completo:** código ajustado em lotes anteriores à B2441; comprovação física no S24 Ultra permanece pendente.

---

## 10. Causa Raiz Definitiva de VLT-201 & Paridade 70/70 (2026-12-26)

### Evidência real coletada nos `edge_logs` (ClickHouse) de `hnjcjleecmczclhfbccr`
Após `hml_m03`, as 5 tabelas anteriores (`vault_members`, `anexos_clinicos`, `exame_tratamentos`, `exame_cids`, `tratamento_cids`) passaram a retornar **`HTTP 200`**. Porém os logs da sessão real do Muse (`17:30–17:34Z`) revelaram **mais 6 falhas exatas**:
1. **5 tabelas dinâmicas M1 ausentes (`pull.ts:576`, `CLINICAL_EXAM_TABLES_M1`) — `HTTP 404`:**
   - `public.exam_orders` (já existia, mas sem colunas completas)
   - `public.exam_order_items` (`GET 404`)
   - `public.exam_sessions` (`GET 404`)
   - `public.exam_session_items` (`GET 404`)
   - `public.clinical_assets` (`GET 404`)
   - `public.consultation_exam_order_links` (`GET 404`)
2. **1 coluna ausente em `public.tratamentos` — `HTTP 400` recorrente a cada 2 min:**
   - `GET /rest/v1/tratamentos?select=id,user_id,person_id,visual_icon,visual_icon_revision,visual_icon_operation_id,visual_icon_updated_at,visual_icon_expanded`

### Correção aplicada AO VIVO no Supabase HML (`hml_m04_fix_clinical_exam_m1_tables_and_visual_icon_expanded`)
- Adicionada coluna `public.tratamentos.visual_icon_expanded` e colunas M1 faltantes em `exam_orders` e `clinical_asset_links`.
- Criadas as 5 tabelas M1 faltantes com colunas canônicas de `lib/clinical-exams-m1/sync.ts`, `ENABLE ROW LEVEL SECURITY` e policies CRUD owner-scoped.
- Executado `NOTIFY pgrst, 'reload schema'`.

### Certificação automatizada + real sob `role authenticated`
- **`scripts/hml/check-pull-schema-parity.cjs`:** **`PULL_SCHEMA_PARITY=PASS required=70/70 missing=`** (cobre single-line, multiline e `CLINICAL_EXAM_TABLES_M1`).
- **Banco `hnjcjleecmczclhfbccr`:** `70` tabelas públicas, `tables_without_rls=0`, `tables_missing_crud_rls=0`, `tratamentos_has_visual_icon_expanded=true`.
- **Teste real sob `SET LOCAL ROLE authenticated`:** **`VLT_201_AUTHENTICATED_PULL_CERTIFIED=PASS`** (12 tabelas anteriormente 404 + consulta exata de `tratamentos.visual_icon_expanded`).
- **Frontend Vercel:** `https://vault-hml.vercel.app` continua em `fa1ef567` (cota diária Hobby `402 api-deployments-free-per-day`); como `VLT-201` foi corrigido integralmente no **banco HML**, o Muse já pode retestar imediatamente sem novo deploy. VLT-G01 e VLT-G03 seguem prontos no commit `d119eb08` aguardando renovação da cota.

---

## 11. Fechamento Terminal dos 4 P0s do Muse & Mandato Master (2026-12-26)

### Evidência real coletada nos `edge_logs` de `hnjcjleecmczclhfbccr` (sessão Muse `17:41–18:31Z`)
| Bloqueador | Evidência exata nos logs | Correção aplicada | Estado |
|---|---|---|---|
| **VLT-301 / VLT-401 / ~14s loop** | `[22x] POST 404 /rest/v1/rpc/vault_macro02_read_enrollment_r5` | RPC instalada em `hnjcjleecmczclhfbccr` (`hml_m05`), retornando `macro02-enrollment-r3` legacy exato (`6` chaves) para `auth.uid()`, revogado de `anon` | **Corrigido AO VIVO no banco HML** (`HML_M05_ALL_RPCS_AND_VITAL_CERTIFIED=PASS`) |
| **VLT-602 / H01 (PDF preso)** | `[8x] POST 404 /rest/v1/rpc/vault_rx04_update_document` | RPCs canônicas `vault_rx04_update_document(jsonb,jsonb)` e `vault_rx04_delete_document(jsonb)` + `vault_rx04_delete_receipts` + trigger `vault_rx04_deleted` instaladas com CAS + replay idempotente + rejeição `40001` | **Corrigido AO VIVO no banco HML** (`HML_M05_ALL_RPCS_AND_VITAL_CERTIFIED=PASS`) |
| **VLT-603 (Viewer/Download 400)** | `[2x] GET 400 /storage/v1/object/public/vault-attachments/.../*.pdf` | Helper `downloadAuthorizedAttachmentIfPrivate()` em `lib/supabase/storage.ts` adotado em `VaultAttachmentViewer.tsx` e `attachment-delivery.ts` (sem tornar bucket público; RLS estrito por `auth.uid()`) | **Implementado e testado** (`VLT_603_GV03_VLT604_CONTRACT_TEST=6/6 PASS`); aguarda redeploy Vercel após reset da cota |
| **Catálogo & 13 `vital_*`** | `medication_catalog_versions` (`2x 404`), `search_medication_catalog` (`1x 404`), 13 tabelas `vital_*` (`6–8x 404`) | Criadas em `hml_m05` com RLS owner-scoped | **Corrigido AO VIVO no banco HML** |
| **GV01–02 (unidade habitual)** | `hooks/useSyncQueue.ts:6165` silenciava falha de `flushPendingHabitualUnitSync()` | Log diagnóstico seguro adicionado (sem ocultar falha nem perder fila) | **Implementado**; validação ponta a ponta em dispositivo/HML pendente |
| **GV03–05 / GOLD-V03** | `BatchProgressSheet.tsx` trocava barra `h-2` → `h-1.5` | Geometria unificada em `h-2` nas fases `checking` e `writing` | **Implementado e testado** (`VLT_603_GV03_VLT604_CONTRACT_TEST=6/6 PASS`) |
| **VLT-604 / AT14** | `GlobalSyncIssueAlert.tsx` sobrepunha títulos/abas no topo (`fixed top`, `text-[10px]`) | Movido para rail inferior safe-area (`bottom`) acima da nav + piso `text-[11px]` | **Implementado e testado** (`VLT_603_GV03_VLT604_CONTRACT_TEST=6/6 PASS`) |
| **AT01 (versionamento SQL)** | Drift `hml_m01–m05` fora do Git | `scripts/hml/migrations/hml_m05_rpcs_catalog_and_vital.sql` versionado | **Parcialmente concluído** (SQL `m05` versionado; replay literal das 61 migrations produtivas permanece fora de escopo HML) |

### Governança e itens explicitamente em HOLD (ZERO FALSE GREEN)
- **Fila `DOCUMENTS` original do Muse:** **preservada intacta** (zero logout, zero reset, zero exclusão).
- **Deploy frontend Vercel (`vault-hml`):** permanece em `fa1ef567` devido à cota diária Hobby (`402 api-deployments-free-per-day`); nenhuma tentativa repetida nem contratação paga.
- **VLT-301 / VLT-401 / VLT-602:** **prontos para reteste imediato pelo Muse** no banco `hnjcjleecmczclhfbccr` (sem exigir novo deploy).
- **VLT-603 / VLT-604 / VLT-G01 / VLT-G03 / GV03–05:** prontos no branch; entram em vigor na Web HML após o próximo deploy autorizado quando a cota Vercel renovar.
- **Baseline `ce30081df2a7b9aaed6244fcdbf445c5f7551629`:** não presente neste clone raso; diff integral completo deve ser gerado em clone completo / CI.
- **B2442 (Android), merge em `main`, migrations produtivas, nova APK e publicação produtiva:** **HOLD**.

---

## 12. Auditoria Quantitativa Integral B2428 → HEAD & Fechamento GV01–06 / VLT-306 / AT15 (2026-12-26)

### Histórico Git completo recuperado (`git fetch --unshallow origin`)
- **Baseline:** `ce30081df2a7b9aaed6244fcdbf445c5f7551629` (B2428) → `e02a472b`
- **Totais exatos:** **`133` commits** · **`386` arquivos** (`114` novos `A`, `272` modificados `M`) · **`+17.004` / `-3.542`** (saldo `+13.462`, sem dupla contagem e binários separados):

| Categoria | Arquivos | +Adições | -Remoções |
|---|---:|---:|---:|
| Funcional (`app/`, `components/`, `hooks/`, `lib/`) | 250 | +10.327 | -3.317 |
| Testes (`scripts/test-*`, specs) | 67 | +3.010 | -146 |
| Documentação (`docs/`, `*.md`, `AGENTS.md`) | 11 | +2.124 | 0 |
| Infra (`scripts/hml/`, `.github/`, `supabase/`, configs) | 14 | +1.543 | -79 |
| Binários | 44 | 0 | 0 |
| **Total** | **386** | **+17.004** | **-3.542** |

### Melhorias aplicadas nesta execução
- **GV03–06 (`components/PendingDosesModal.tsx:854–860`):** removida atualização redundante de `setCollectiveProgress` no início de cada item quando `wave.length > 1`, reduzindo pela metade os re-renders React por dose em lotes coletivos sem perder `checkMs`/`writeMs` nem checagens clínicas. Exclusão mútua verificada em `app/hoje/page.tsx:2335–2342`.
- **VLT-306 (`app/inteligencia/page.tsx:231`):** corrigida concordância singular/plural (`"1 sinal"` vs `"N sinais"`).
- **AT15 — piso tipográfico `11px`/`12px`:** eliminados todos os `text-[8px]`, `text-[9px]` e `text-[10px]` (15 ocorrências) em `app/inteligencia/page.tsx`, `app/inteligencia/saude/page.tsx` e `components/vault-intelligence/BrainV5DetailSheet.tsx`.
- **Teste executável consolidado:** `scripts/test-gv01-gv06-batch-unit.cjs` (`11/11 PASS`).

## 13. Recuperação Remota `hml_m06` (edge_logs reais pós-M05) e Teste Comportamental GV01–02

### Causa raiz comprovada nos `edge_logs` reais (`hnjcjleecmczclhfbccr`, janela `2026-12-26T19:00Z–20:15Z`)
A auditoria direta da tabela `logs` (`source = 'edge_logs'`) revelou **todas** as respostas HTTP `4xx/5xx` ocorridas durante o reteste M05 do Muse:

| Endpoint | Status | Qtde | Causa raiz exata |
| --- | --- | --- | --- |
| `GET /rest/v1/vital_workout_sessions` | `400` | `14x` (7 por `person_id`) | Colunas ausentes na tabela criada por `hml_m05`: `active_seconds`, `pause_seconds`, `duration_source`, `location_id`, `location_label`, `plan_version_id`, `rehab_program_id`, `notes`, `items`, `clock` |
| `GET /rest/v1/vital_nutrition_plan_versions` | `400` | `14x` (7 por `person_id`) | Colunas ausentes na tabela criada por `hml_m05`: `modality_ids`, `modalities`, `custom_modality`, `rules`, `targets`, `origin`, `notes` |
| `POST /rest/v1/rpc/search_medication_catalog` | `404` | `2x` | Divergência de nomes de parâmetros: `hml_m05` criou `(query_text, max_results)`, enquanto o cliente chama `(p_query, p_limit, p_min_score)` (contrato v2 de `20260908_improve_medication_catalog_search_v2.sql`) |
| `HEAD /rest/v1/medication_substances` | `404` | `1x` | Tabela `public.medication_substances` (e irmãs do catálogo global) ausente no HML |
| `POST /auth/v1/token?grant_type=refresh_token` | `400` | `1x` | Tentativa única de refresh token expirado |

**Correlação com os achados do Muse:**
- **`medicamentos` criado com sucesso:** `POST 201 /rest/v1/medicamentos?on_conflict=id&select=id,user_id,person_id,catalog_snapshot` às `19:37:59Z` — explica por que o registro apareceu persistido sem operação correspondente presa na fila.
- **`documents` e `dose_logs`:** todas as leituras `GET` retornaram `200` (`19:36Z–19:39Z`); nenhuma falha `vault_rx04_*` ou `storage` ocorreu nessa janela. Os `14x+14x` `GET 400` em `vital_*` impediam a conclusão limpa do ciclo de conferência remota/pull, impedindo atualização do estado de sincronização confirmada no Diagnóstico.

### Correção aplicada e certificada ao vivo (`hml_m06_vital_cols_and_catalog_rpc`)
- **Migration versionada:** `scripts/hml/migrations/hml_m06_vital_cols_and_catalog_rpc.sql` (aplicada em `hnjcjleecmczclhfbccr`, estritamente aditiva e idempotente).
- **Schema vital corrigido:** colunas adicionadas em `public.vital_nutrition_plan_versions` e `public.vital_workout_sessions` (`ADD COLUMN IF NOT EXISTS`). Auditoria confirmou que as outras 11 tabelas `vital_*` já possuíam todas as colunas.
- **Catálogo global de medicamentos:** criadas `medication_substances`, `medication_products`, `medication_aliases`, `medication_presentations` e `medication_regulatory_rules` com RLS habilitado, `GRANT SELECT` somente para `authenticated` e zero policies de escrita para usuários.
- **RPC `public.search_medication_catalog(p_query text, p_limit integer DEFAULT 10, p_min_score real DEFAULT 0.30)`:** recriada com a assinatura exata do cliente v2 (`GRANT EXECUTE` para `authenticated`, revogada de `public` e `anon`) + `NOTIFY pgrst, 'reload schema'`.
- **Certificação real sob identidade `authenticated` (`SET LOCAL ROLE authenticated`):**
  - `SELECT` exato de `vital_workout_sessions` e `vital_nutrition_plan_versions` (todas as colunas pedidas pelo cliente): **PASS**.
  - `SELECT` de `medication_substances` (`active = true`): **PASS**.
  - `search_medication_catalog(p_query => 'dipirona', p_limit => 10, p_min_score => 0.30)`: **PASS** (`auth_exec=true`, `anon_exec=false`).
  - `public_tables_without_rls = 0`.
  - **Dados preservados:** `documents = 1`, `medicamentos = 1`, `storage.objects = 1` (zero reset, zero limpeza de fila, zero ACK fabricado).

### Teste comportamental executável (`GV01–02`)
- **Criado:** `scripts/test-unit-memory-behavioral.cjs` — executa o código transpilado de `lib/sync/unit-memory.ts` com mocks isolados de `db`, `local-auth`, `medicamentosRepository` e `home-review`, comprovando **6/6 PASS**:
  1. Adia flush enquanto existe operação atômica acoplada pendente na `syncQueue`.
  2. Persiste canonicamente via `saveHabitualDoseUnit(..., enqueue: true)` e limpa a pendência quando a fila está livre.
  3. Preserva `dose_habitual_r02: null` (remoção explícita) sem sobrescrever.
  4. Invalida e limpa quando a apresentação do medicamento muda.
  5. Isola por `user_id`/`person_id`.
  6. Mantém a pendência para nova tentativa em caso de falha transitória.
- **Nota de governança:** `https://vault-hml.vercel.app` permanece em `586a98eb` (sem redeploy silencioso durante reteste ativo do Muse). A correção `hml_m06` já está ativa diretamente no banco HML `hnjcjleecmczclhfbccr`. Merge, nova APK (`B2442` preservada), migrations produtivas e produção permanecem em **HOLD**.

## 14. Auditoria Preventiva Exaustiva (`hml_m07`), Verdade Remota e Benchmark GV03

### Evidência pós-`hml_m06` nos `edge_logs` reais (`20:14Z–20:36Z`)
- **`GET /rest/v1/vital_workout_sessions`** → **`200 OK`** (anteriormente `14x GET 400`).
- **`GET /rest/v1/vital_nutrition_plan_versions`** → **`200 OK`** (anteriormente `14x GET 400`).
- **`POST /auth/v1/token?grant_type=refresh_token`** → **`200 OK`**.
- **Total de respostas HTTP `4xx/5xx` nessa janela:** **`0`** (`{"result":[]}`).

### Verdade remota exata dos registros do Muse (sem alteração/reset/ACK fabricado)
- **`storage.objects`:** PDF `95c3ce9f-1906-471d-ad59-a7ba087f6e17/saude/f11a5885-0513-49fe-9a7d-a5479a454902.pdf` (`686` bytes, `application/pdf`, `created_at = 2026-12-26T17:54:24.437Z`).
- **`public.documents`:** `id = 4d19f67e-d14d-4265-8aba-568fffa4f54e` (`category_id = saude`, `type = laudo`, `created_at = 2026-12-26T17:50:32.346Z`, **`attachments_count = 0`**). O anexo já está no Storage privado, mas a atualização de metadados na linha `documents` ainda não recebeu ACK remoto — mantendo a operação original `DOCUMENTS` pendente no cliente.
- **`public.medicamentos`:** `id = d031a212-2f76-4083-9cde-4efcf7ee013d` (`created_at = 2026-12-26T19:37:58.630Z`, `has_ctx_m1 = false`, `has_habitual_key = null`).

### Paridade preventiva frontend × HML (`hml_m07_preventive_full_parity.sql`)
- **Varredura estática completa** (`lib/`, `hooks/`, `components/`, `app/`): **77 tabelas** em `.from(...)` e **22 RPCs** em `.rpc(...)`.
- **`hml_m07` aplicada e certificada sob `SET LOCAL ROLE authenticated`:**
  - Criadas as **7 tabelas faltantes**: `brain_active_probes`, `brain_active_probe_responses` (RLS M153 P2 hardened), `medication_commercial_identities`, `medication_product_identity_memberships`, `medication_product_substances`, `medication_regulatory_rule_exceptions`, e `medication_use_evidence` (somente `authenticated` + `review_status = 'verified'`, zero escrita, revogada de `anon`).
  - **Resultado HML:** **77/77 (100%)** tabelas frontend presentes; **97** tabelas `public` totais; **0** tabelas sem RLS; `evidence_anon_select = false`, `evidence_auth_insert = false`; `documents = 1`, `medicamentos = 1`, `storage.objects = 1`.
- **Inventário honesto de RPCs (ZERO FALSE GREEN — sem stubs inseguros):**
  - **Presentes e certificadas no HML (4/22):** `search_medication_catalog(p_query, p_limit, p_min_score)`, `vault_macro02_read_enrollment_r5()`, `vault_rx04_update_document(p_before, p_after)`, `vault_rx04_delete_document(p_before)`.
  - **Ausentes no HML (18/22 — aguardam provisão das worker roles/SQL canônico completo, não simuladas):**
    - `vault_hc_canonical_snapshot`, `vault_hc_review_apply`, `vault_hc_review_heads`, `vault_hc_review_read`
    - `vault_macro02_active_snapshot_r5`, `vault_macro02_commit_atomic_r5`, `vault_macro02_commit_compound_r6`, `vault_macro02_commit_metadata_r5`, `vault_macro02_cutover_snapshot_lab`, `vault_macro02_read_active_receipts_r7`, `vault_macro02_read_dose_receipts`, `vault_macro02_read_legacy_evidence_r8`, `vault_macro02_read_stock_count_v51`, `vault_macro02_reconcile_legacy_r8`, `vault_macro02_rx04_contract_v1`
    - `vault_set_treatment_visual_r04`
    - `vault_vital_meal_f2_review`, `vault_vital_recipe_f2_review`

### Benchmark comportamental GV03 (`scripts/test-gv03-batch-wave-behavioral.cjs`)
- Mede os commits React da malha real de `components/PendingDosesModal.tsx` (`MAX_COLLECTIVE_WAVE`, guard `if (wave.length === 1)`):
  - `N=1`: preserva feedback pré-gravação (sem regressão).
  - `N=2`: `5 -> 3` commits (**-40%**).
  - `N=4`: `9 -> 5` commits (**-44%**).
  - `N=8`: `17 -> 9` commits (**-47%**).
- **Combinação de ambiente:** Frontend `https://vault-hml.vercel.app` em `586a98eb` (sem redeploy silencioso) + Supabase HML `hnjcjleecmczclhfbccr` em revisão `hml_m07`.
- **HOLD mantido:** nova APK (`B2442` preservada), merge em `main`, migrations produtivas e produção.

## 15. Fechamento de Contratos M07: Prova RX04, Gate 70×76×22 e Régua GOLD O4

### Prova causal exata do documento original (`attachments_count = 0`) nos `edge_logs`
- `17:50:32.346Z` — `public.documents` criado (`4d19f67e-d14d-4265-8aba-568fffa4f54e`, `attachments_count = 0`).
- `17:54:24.437Z` — PDF (`686` bytes) salvo com sucesso em `storage.objects` (`vault-attachments`).
- `17:54:26.137Z` a `17:55:49.183Z` — **8 chamadas consecutivas** a `POST /rest/v1/rpc/vault_rx04_update_document` retornaram **`404`** (antes da aplicação de `hml_m05`).
- Após `hml_m05`, nenhuma nova tentativa partiu do cliente (item retido em backoff/erro local). O contrato ativo no HML confere exatamente as **17 colunas** de `DOCUMENT_ACK_COLUMNS` (`lib/sync/document-ack.ts:15`). Nenhuma edição artificial foi feita na linha ou na fila; um retry legítimo no cliente agora alcança a RPC real com CAS completo.

### Reconciliação exata do gate `scripts/hml/check-pull-schema-parity.cjs`
- **Pull (`lib/sync/pull.ts` + `CLINICAL_EXAM_TABLES_M1`):** **70** tabelas.
- **Frontend direto (`.from(...)` em `lib/`, `hooks/`, `components/`, `app/`):** **76** tabelas.
- **Delta não-pull (`13` tabelas):** `brain_active_probes`, `brain_active_probe_responses` e as `11` tabelas globais read-only `medication_*`. Todas presentes e certificadas sob `authenticated` no HML (**97** tabelas `public` totais, **0** sem RLS).
- **RPCs (`22/22` classificadas, `0` sem classificação, `0` stubs inseguros):**
  - **`required_legacy` (4/22 — todas ATIVAS e certificadas no HML):** `search_medication_catalog`, `vault_macro02_read_enrollment_r5`, `vault_rx04_update_document`, `vault_rx04_delete_document`.
  - **`conditional_macro02_gen2` (10/22 — inativas enquanto `enrollment.state = 'legacy'`):** `vault_macro02_active_snapshot_r5`, `vault_macro02_commit_atomic_r5`, `vault_macro02_commit_compound_r6`, `vault_macro02_commit_metadata_r5`, `vault_macro02_read_active_receipts_r7`, `vault_macro02_read_dose_receipts`, `vault_macro02_read_legacy_evidence_r8`, `vault_macro02_read_stock_count_v51`, `vault_macro02_reconcile_legacy_r8`, `vault_macro02_rx04_contract_v1`.
  - **`conditional_lab` (1/22):** `vault_macro02_cutover_snapshot_lab`.
  - **`conditional_visual_cas` (1/22 — requer worker role `vault_visual_r03_worker`):** `vault_set_treatment_visual_r04`.
  - **`conditional_no_canonical_migration` (6/22 — sem migration em `supabase/migrations/`):** `vault_hc_canonical_snapshot`, `vault_hc_review_apply`, `vault_hc_review_heads`, `vault_hc_review_read`, `vault_vital_meal_f2_review`, `vault_vital_recipe_f2_review`.

### Régua GOLD O4 aplicada em `components/ui/BatchProgressSheet.tsx`
- Alinhado ao contrato visual de referência (`O4 — Régua GOLD para o progresso das doses`):
  - Contador proeminente **`{saved} de {total}`** + **`{percent}%`** acima da barra única `h-2`.
  - Checklist vertical de 3 etapas distinguindo explicitamente **`Seleção conferida`**, **`Registrando doses`** (local) e **`Confirmação na nuvem`** (assíncrona/pendente — nunca declarada concluída no save local).
  - Caixa de tranquilização: *"Os registros já salvos serão preservados caso a conexão seja interrompida."*
- **Nota de publicação:** `https://vault-hml.vercel.app` permanece em `586a98eb` até liberação coordenada do lote com o Muse (zero micro-deploy silencioso). Merge, nova APK (`B2442` preservada), migrations produtivas e produção permanecem em **HOLD**.

## 16. Recuperação Legítima, Gate de 7 Camadas e Prova SSR GOLD O4

### Mecanismo legítimo de retentativa do `DOCUMENTS` original
- **Caminho oficial:** `resetFailedItems()` (`hooks/useSyncQueue.ts:6207`) → `resetSyncFailure(item)` (`lib/sync/queue-health.ts:43–50`) → `processQueue()` → `syncDocument(item, uid)` → `vault_rx04_update_document({ p_before, p_after })`.
- **Integridade garantida:** `resetSyncFailure` altera **somente** `{ failed: false, retry_count: 0, next_retry_at: null, error: null }`, preservando integralmente `id`, `chave`, `table`, `operation`, `payload`, `document_before`, `document_dispatch` e idempotência.
- **Condição terminal honesta:** `phase: 'synced'` só ocorre quando `remaining === 0 && permanentlyFailed === 0 && !getPullFailureMessage()`.
- **Nota de sessão:** como a tentativa original (`4d19f67e-d14d-4265-8aba-568fffa4f54e`) falhou 8x com `404` antes de `hml_m05`, a retentativa coordenada pelo Muse na sessão original agora alcança o contrato real de 17 colunas no HML.

### Investigação das 6 RPCs sem migration canônica
Todas as 6 possuem gate explícito por objeto de capacidade (`cap.enabled && cap.baseline === approvedBaseline`), não sendo chamadas pelo fluxo legado ativo:
- `vault_hc_review_apply` / `vault_hc_review_read` (`lib/health-connect/review-authority.ts:87–99`)
- `vault_hc_review_heads` (`lib/health-connect/review-session.ts:31`)
- `vault_hc_canonical_snapshot` (`lib/repositories/healthCanonicalWrite.ts`; somente `scripts/lab/macro03-hc-canonical/schema.sql`)
- `vault_vital_meal_f2_review` (`lib/vital/nutrition-f2/remote-meal.ts:99–103`)
- `vault_vital_recipe_f2_review` (`lib/vital/nutrition-f2/remote-recipe.ts:32`)

### Gate permanente de 7 camadas (`scripts/hml/verify-contract-layers.cjs`)
Distingue explicitamente:
1. `table_existence` (`70` pull / `76` frontend / `97` public HML)
2. `column_compatibility` (`17/17` colunas exatas de `DOCUMENT_ACK_COLUMNS`)
3. `rpc_contract` (`22/22` classificadas, `4` `required_legacy` ativas, `18` condicionais, `0` stubs)
4. `effective_authorization` (`0` tabelas sem RLS, grants `authenticated`-only)
5. `behavioral_execution` (`UNIT_MEMORY 6/6`, `GV03 4/4`, `GOLD_O4_RENDER 4/4`)
6. `remote_confirmation` (`PENDING_MUSE_RETRY` — honesto até o ACK real da sessão original)
7. `failure_recovery` (`resetSyncFailure` verificado + `VLT_G03 6/6`)

### Prova real SSR GOLD O4 (`scripts/test-gold-o4-render.cjs`)
- Valida o HTML real de `BatchProgressContent` em `checking`, `writing` (`6 de 8` / `75%`) e `allSavedLocal` (`8 de 8` / `100%`, **ainda exibindo `aguardando confirmação na nuvem`** — nunca falsamente confirmando a nuvem durante save local!).
- Mede latência real de SSR para lotes `N=1, 2, 4, 8, 16`.
- **Nota:** MCP Supabase retornou timeout transiente na consulta de logs nesta rodada; nenhuma alteração destrutiva foi tentada. Nova APK (`B2442`), merge, migrations produtivas e produção permanecem em **HOLD**.

## 17. Reconciliação Terminal VD01–VD06 (Pós-Parecer M07 do Muse)

### Patrimônio recuperado e preservado
- **Operação `DOCUMENTS` original recuperada** (retentativa oficial única → fila `0/0/0`, confirmação **19:03:06**).
- Verificado ao vivo em `hnjcjleecmczclhfbccr`: `documents = 1` (`attachments_count = 1`), `anexos_clinicos = 0`, `storage.objects = 1` (`vault-attachments`, `public = false`, PDF `686` bytes, 4 policies RLS CRUD `authenticated` ativas).

### Causas raízes e correções aplicadas (`VD01–VD06`)
- **VD01 (`HTTP 404 "Bucket not found"`):** o bucket `vault-attachments` e o PDF **sempre existiram**. O erro `404` vinha de `lib/documents/attachment-delivery.ts:52` e `components/galeria/DocumentViewer.tsx:105` abrindo diretamente `/storage/v1/object/public/vault-attachments/...` com `window.open()` (Supabase oculta buckets privados em `/public/`). **Correção:** `mode === "external"` agora resolve bytes privados via `downloadAuthorizedAttachmentIfPrivate()` → `URL.createObjectURL(blob)` (revogado em 60s). Bucket mantido **privado**.
- **VD02 (Viewer em branco):** em `lib/documents/pdf-canvas-renderer.ts`, adicionado fundo branco explícito (`#FFFFFF`), cancelamento seguro de render tasks concorrentes (`WeakMap`) e `useSystemFonts: true` / `isEvalSupported: false`. Em `components/documents/VaultAttachmentViewer.tsx`, adicionado `pdfReadyVersion` (garante render após montagem do `<canvas>`) e `resolvedImageUrl` via download autenticado para imagens privadas. `public/pdf.worker.min.mjs` confirmado idêntico byte-a-byte a `pdfjs-dist@4.8.69` (`8806d6a3…`).
- **VD03 (`Anexos clínicos 0×0` × `1` arquivo vinculado):** provado serem entidades distintas (`public.anexos_clinicos` = `0` vs `public.documents.attachments` JSONB = `1`). Rótulo em `app/diagnostico/page.tsx:86` atualizado para `"Anexos clínicos (exames/consultas)"`. Zero manipulação de contadores.
- **VD04 (`SyncDoseRefreshSummary`):** texto atualizado para distinguir explicitamente conferência recente de doses da sessão da sincronização geral confirmada, e piso `11px` aplicado (eliminados `text-[9px]` e `text-[10px]`).
- **VD05 (Reconstrução independente):** exige perfil/incógnito **realmente limpo** (sem IndexedDB/localStorage compartilhados, exigindo login Google).
- **VD06 (`AGENTS.md` + Gate):** adicionada **Regra 11** em `AGENTS.md`, criado `scripts/test-vd01-vd06-document-integrity.cjs` (`11/11 PASS`) e integrado ao gate de 7 camadas (`scripts/hml/verify-contract-layers.cjs`).
- **Publicação:** `https://vault-hml.vercel.app` preservado em `586a98eb` até publicação cumulativa coordenada (zero micro-deploy silencioso). Nova APK (`B2442`), merge, migrations produtivas e produção permanecem em **HOLD**.

## 18. Publicação Cumulativa HML (`1cecac73`) e Matriz de Re-homologação Muse

### Identidade da candidata cumulativa HML
- **SHA publicado:** `1cecac7352c04ada2c9573a69feaee4fb16494b5` (`140` commits desde B2428 `ce30081d`)
- **Deployment Vercel (`vault-hml`):** `dpl_DuoahrgPEr3GDmq5GoAA9QynvoY7` (`https://vault-hml.vercel.app`)
- **Supabase HML autorizado:** `hnjcjleecmczclhfbccr` (`vault-edge-lab`, revisão `hml_m07`, `97` tabelas `public`, `0` sem RLS)
- **Fechamento adicional pré-deploy:** `components/galeria/DocumentViewer.tsx` atualizado para resolver PDF `<iframe>` e `<img>` via `downloadAuthorizedAttachmentIfPrivate()` + revogação segura de Blob URL + piso `11px` (`VD01_VD06_DOCUMENT_INTEGRITY_TEST=14/14 PASS`).

### Matriz de re-homologação direcionada para o Muse
| Área | Critério objetivo |
| --- | --- |
| **Identidade HML** | Confirmar `1cecac73` em `/vault-release.json` e selo HML visível |
| **VD01 (Storage privado)** | `"Abrir arquivo"` e `"Abrir PDF externamente"` abrem via `blob:` autenticado (zero `404 "Bucket not found"`, bucket mantido privado) |
| **VD02 (Viewer PDF/Imagem)** | PDF original `HOMOLOG-VLT-ANEXO-01` legível no canvas com fundo `#FFFFFF`, zoom/fechamento estáveis e download íntegro |
| **VD03 (Diagnóstico)** | `"Documentos"` `1×1` (1 arquivo vinculado) vs `"Anexos clínicos (exames/consultas)"` `0×0` (entidades distintas) |
| **VD04 (Conferência)** | Texto distingue sincronização geral confirmada da conferência recente de doses da sessão |
| **GOLD O4 (Lote)** | `BatchProgressSheet` exibe `{saved} de {total}`, `{percent}%`, checklist 3 etapas separando local × nuvem e aviso de preservação |
| **VD05 (Perfil limpo)** | Janela anônima/perfil realmente limpo (login Google exigido, sem IndexedDB/localStorage prévios) recuperando documento, PDF, medicamento e pessoas |
| **Macro02 Gen2 vs Legado** | `4/4` RPCs `required_legacy` certificadas ao vivo no HML; `18` RPCs condicionais (`10` Gen2 + `1` lab + `1` visual CAS + `6` capability-gated) permanecem explicitamente separadas como não-ativadas no modo legado |

- **HOLD mantido:** nova APK (`B2442` preservada), merge em `main`, migrations produtivas e produção.

## 19. Resiliência de Build: Tipografia Local Determinística (`next/font/local`)

### Causa raiz da falha no deployment `dpl_DuoahrgPEr3GDmq5GoAA9QynvoY7` (`1cecac73`)
- `STATIC_OFFLINE_CONTRACTS=69/69 PASS` e `check:versions` (`Next 14.2.5`) passaram.
- Falha exclusiva no loader de rede `next/font/google` em `app/layout.tsx`:
  `TypeError: Cannot read properties of null (reading '1') at google/loader.js:112:78`.
- Tentativa de redeploy imediato retornou `HTTP 402 payment_required` (`api-deployments-free-per-day`, `retryAfter: 86400`).

### Correção estrutural permanente
- **Fontes aprovadas versionadas localmente em `app/fonts/` (`104 KB` totais, licença SIL OFL-1.1 em `app/fonts/LICENSES.txt`):**
  - `space-grotesk-latin-var.woff2` (`--font-display`, variável `300 700`)
  - `inter-latin-var.woff2` (`--font-body`, variável `100 900`)
  - `ibm-plex-mono-latin-400.woff2` e `ibm-plex-mono-latin-500.woff2` (`--font-mono`, `400` / `500`)
- **`app/layout.tsx`:** migrado de `next/font/google` para `next/font/local` — zero dependência externa de rede durante compilação e 100% offline no Android WebView.
- **Governança permanente:** adicionada **Regra 12** em `AGENTS.md` e criado `scripts/test-local-fonts-resilience.cjs` (`9/9 PASS`).
- **Status HML (à época de `cd900f6c`):** publicado ao vivo em `https://vault-hml.vercel.app` (`dpl_xXcyHHV21ghQQGE3uHnYujWiyc2a`, `READY`, `/vault-release.json` = `cd900f6cbc39115be6c78e52e5b79245198da8db`).
- **Macro02 Gen2:** **NÃO AFERIDO** (modo legado ≠ certificação Gen2).
- **HOLD mantido:** nova APK (`B2442` preservada), merge em `main`, migrations produtivas e produção.

## 20. Continuação Controlada R19 — Convergência de Desempenho & Onda Q01

### Reconciliação de identidade e checkpoint recuperável
- **Branch cumulativa:** `engineering/guardian-xxiii-phase-h`
- **PR de referência:** `#73` (`engineering/guardian-xxii-p0-authority`, `d8c0322cbfff7e5280b81424bfa27b2a9ace55f2` — mantida sem abrir PR concorrente)
- **Checkpoint duplamente certificado (preservado):** `b907868b5830cbf122a1a7ca18a0d3e03b2d194d` (`146` commits desde B2428)
  - `Guardian XXII` (`52528181678`): **`completed / success`**
  - `Guardian XXI` (`52528181597`): **`completed / success`** (`clinical`, `performance`, `browser-and-exports` incluindo `HF02 < 360px`, `DS01-DS03`, `Matched B2415`, `Android static export`)
- **HML Web anterior à promoção:** `https://vault-hml.vercel.app` → `cd900f6cbc39115be6c78e52e5b79245198da8db` (`READY`, `dpl_xXcyHHV21ghQQGE3uHnYujWiyc2a`)
- **Supabase HML autorizado:** `hnjcjleecmczclhfbccr` (`vault-edge-lab`, revisão `hml_m07`, `97` tabelas `public`, `0` sem RLS, buckets privados preservados)

### Achado estrutural `Macro02 Gen2 / Enrollment R5` (`P16/PERF11`)
- Em `lib/sync/macro02-enrollment-r5.ts`, o comentário antigo sugeria `1 RTT paralelo` (`rpc` + `getUser`). Ao testar a paralelização no `Guardian XXI` (`52540718828`), o gate `scripts/test-vault-p0-operational-experience.cjs:45` comprovou que o contrato real **`P16/PERF11`** exige **execução sequencial (`RPC` → `getUser(token)` pós-RPC → rechecagem de sessão local)** para rejeitar revogações ocorridas durante o voo do RPC e não consultar o GoTrue quando o RPC falha.
- **Correção limpa:** preservada a ordem sequencial fail-closed `P16/PERF11` e **alinhado o comentário enganoso** em `lib/sync/macro02-enrollment-r5.ts` ao contrato real. Zero enfraquecimento de testes.

### Onda Q01 de qualidade visual transversal
- **303 ocorrências** de `text-[8/9/10px]` elevadas para o piso `text-[11px]` em **16 telas e componentes ativos** (`HealthInsightExplanationSheet`, `CareRhythmPanel`, `QuickDoseModal`, `TodayDoseTimelineCard`, `BrainLongitudinalCI360`, `HealthInsightSheet`, `HealthAvatar`, `retiradas/detalhes`, `registros/relatorio`, `medicos`, `medicos/detalhes`, `medicamentos/detalhes`, `renovacao`, `retiradas/nova`, `documentos`, `documentos/detalhes`).
- Todos os 16 arquivos foram adicionados a `guardedTypographyFiles` em `scripts/test-constitutional-q01-q12.cjs` (**29 arquivos protegidos** contra regressão tipográfica).

### Roteiro de homologação independente para o Muse
1. **Identidade:** conferir SHA efetivo em `https://vault-hml.vercel.app/vault-release.json` e selo HML.
2. **Isolamento:** confirmar comunicação exclusiva com `hnjcjleecmczclhfbccr` (zero chamadas à denylist).
3. **VD01–VD02 (Anexos privados):** abrir documento `4d19f67e-d14d-4265-8aba-568fffa4f54e` via `blob:` autenticado (zero `404 "Bucket not found"`), PDF `HOMOLOG-VLT-ANEXO-01` legível com fundo `#FFFFFF` e download íntegro.
4. **VD03–VD04 (Diagnóstico & Conferência):** validar distinção entre `Documentos` (`1×1`) e `Anexos clínicos (exames/consultas)` (`0×0`), e entre sincronização geral confirmada e conferência recente de doses da sessão.
5. **GOLD O4 / HF02 (Lote):** confirmar `BatchProgressSheet` compacto (`< 360px` no mobile), checklist 3 etapas separando local × nuvem e preservação de dados.
6. **Q01 (Legibilidade):** conferir piso tipográfico `11px` em Hoje, Saúde, Diagnóstico, Medicamentos, Retiradas, Médicos, Documentos e Inteligência.
7. **VD05 (Perfil limpo):** login Google em perfil realmente limpo recuperando documento, PDF, medicamento e pessoas.

- **Macro02 Gen2:** **NÃO AFERIDO** ao vivo no remoto (modo legado certificado ≠ certificação Gen2).
- **HOLD mantido:** nova APK Android (`B2442` preservada), merge em `main`, migrations produtivas e produção.

## 21. Convergência Terminal R19 (`T01–T14` — Pós-Parecer Independente Muse sobre `a09d9541f`)

### Diagnósticos causais e correções estruturais aplicadas
- **T02 (`VD02` — Viewer interno em branco em 100%/150%):** o container de rolagem de `components/documents/VaultAttachmentViewer.tsx` aplicava `flex items-center justify-center` para PDFs em todas as escalas — gerando overflow negativo inalcançável ao topo/esquerda acima de `75%`. **Correção:** alterado para `items-start justify-start overflow-auto` + `m-auto` no wrapper do canvas/imagem, adicionado `ResizeObserver` com cálculo real de `fitScale` em `100%`, reset de scroll para `(0, 0)` em `zoom === 1` e `ctx.setTransform(1,0,0,1,0,0)` antes do fundo `#FFFFFF` em `lib/documents/pdf-canvas-renderer.ts`.
- **T04 (`Skeletons` recorrentes em navegação aquecida):** `useScopedMacro02Display` (`hooks/useMacro02ModeR5.ts`) preservava apenas `'premium'` na apresentação durante revalidações aquecidas, forçando `'legacy'` a cair em `'checking'` (`"Preparando registro…"`) a cada troca de rota. **Correção:** preservados `'premium'` e `'legacy'` **exclusivamente para apresentação** (zero alteração nas travas de escrita `prepareMacro02ClinicalWrite` / `P16/PERF11`).
- **T05 (Busca global sem indexar pessoas):** `VaultBrainCommandData` (`lib/health-intelligence/vault-brain-commands.ts`) não possuía `persons` e `VaultBrainCommand.tsx` não tinha filtro `"Pessoas"`. **Correção:** adicionado `kind: "person"` escopado estritamente por `user_id`, filtro `"Pessoas"` e navegação `/pessoas?person=<id>`.
- **T06 (`Locais = 0` com hospital existente):** `app/saude/locais/page.tsx` consultava apenas `db.locaisSaude` (hospitais ficam em `db.hospitais`). **Correção:** leitura read-only de `useHospitais()` com card `"Hospitais cadastrados (N)"` e links diretos, sem duplicar registros em `locaisSaude`. Incluído escopo `careLocations` para hospitais na busca.
- **T07 (Contraste tema claro + Q01):** `html.light` em `app/globals.css` **não sobrescrevia** `--ice` (`#2FE3C9` → `1.53:1` sobre `#F9FAF7`), `--coral`, `--steel` nem `--violet`, nem classes pastel (`text-emerald-300`, etc.). **Correção:** tokens WCAG-AA aplicados (`--ice: #0a7363` `5.49:1`, `--coral: #b83724` `5.55:1`, `--violet: #5b43b8` `6.8:1`, `--steel: #3b556e` `7.1:1`) + mapeamento `html.light` para utilitários pastel + 13 upgrades `11px` em `app/saude/locais/page.tsx` (**30 arquivos protegidos** em `test-constitutional-q01-q12.cjs`).
- **T11 (Prevenção executável):** criado `scripts/test-r19-terminal-convergence.cjs` cobrindo `T02`, `T04`, `T05`, `T06`, cálculo real WCAG-AA para `T07` e autoteste adversarial negativo (`3/3`).

### Parecer arquitetural objetivo `Macro02` (`T03`)
| Critério | Legado + Outbox (`ativo no HML`) | Macro02 Gen2 (`10 RPCs condicionais`) |
| --- | --- | --- |
| Status em HML (`hnjcjleecmczclhfbccr`) | **4/4 `required_legacy` ativas e homologadas** | **NÃO AFERIDO** (10 RPCs inativas/ausentes no HML) |
| Integridade comprovada pelo Muse R19 | Fila `0/0/0`, `29/29` áreas, `GOLD04` sem duplicidade, `VD05` limpo | Não exercitado ao vivo |
| Desempenho percebido | `5` criações/exclusões consecutivas sem lentidão progressiva | Não medido ao vivo em HML/S24 |
| Complexidade operacional | Baixa / estável / recuperável | Alta (enrollment, epochs, fence, receipts R5–R8) |
- **Recomendação técnica formal (para aprovação soberana):** manter **Legado + Outbox + `P16/PERF11`** como arquitetura canônica vigente em HML/produção, evitando ativação indiscriminada de Gen2. Caso o proprietário deseje manter Gen2 no roadmap, autorizar laboratório isolado dedicado para benchmark comparativo antes de qualquer cutover.

### Paridade documental `61 migrations × HML` (`T10`)
- **Equivalência estrutural e comportamental (HML `hml_m07`):** `97` tabelas `public`, `0` sem RLS, `4/4` RPCs `required_legacy` ativas e validadas sob `authenticated`.
- **Equivalência documental por replay sequencial das `61` migrations históricas:** **`NÃO PROVADO DOCUMENTALMENTE`** (zero false green).
- **Referências ausentes declaradas explicitamente:** detalhamento individual de `GV04–GV06` além das faixas consolidadas e desenhos `MASTER GOLD` além da régua `O4`.

- **HOLD mantido:** nova APK Android (`B2442` preservada), merge em `main`, migrations produtivas e produção.

## 22. Convergência Operacional Final (`T15–T22` — Pós-Homologação `ba06be458`)

### Patrimônio preservado (`T15`)
- Busca global com indexação de pessoas (`kind: "person"`), navegação contextual, `Locais` × `Hospitais` reconciliados, viewer funcional nas escalas exercitadas, download remoto privado (`VD01`), reconstrução em perfil limpo (`VD05`), integridade `29/29`, fila `0/0/0`, `GOLD04` sem duplicidade e melhorias de contraste já aprovadas.

### Causas raízes corrigidas nesta rodada
- **T16 (`Hoje` & `Pessoas` skeletons recorrentes):**
  - Em `app/hoje/page.tsx:2383`, mesmo após `useScopedMacro02Display` preservar `'legacy'` em navegação aquecida, `HojePage` checava apenas `if (mode === 'legacy')`, fazendo contas `'legacy'` caírem em `<Macro02AuthorityHoldR5 checking={true} />` (`"Preparando registro…"`) a cada troca de rota. **Correção:** renderiza `<DormantHojePage />` quando `displayMode === 'legacy'` durante `checking`/`unavailable` aquecidos, mantendo **todas** as travas de escrita `prepareMacro02ClinicalWrite` / `P16/PERF11` intactas.
  - Em `app/pessoas/page.tsx:283`, `<CardListSkeleton />` substituía a lista inteira durante revalidação mesmo com dados locais carregados. **Correção:** exibe skeleton apenas quando `sortedPersons.length === 0` (carga fria real).
- **T17 (Resíduos de contraste tema claro):** estendidos overrides WCAG-AA em `app/globals.css` para `indigo`, `purple`, `orange`, `yellow`, `pink`, `lime`, `slate/zinc/gray` e opacidade legível (`0.65`) em estados `disabled`/`aria-disabled`.
- **T18 (`VD02` PDF de prova válido):** o viewer **não foi alterado** (confirmado funcional pelo Muse). Gerado `scripts/hml/fixtures/homolog-vlt-anexo-02.pdf` (`810` bytes, A4 `595×842pt`, moldura em `48pt`, marcador `HOMOLOG-VLT-ANEXO-02` em `(72, 720)` — margem segura >= `72pt`) via `scripts/hml/generate-valid-proof-pdf.cjs`.

### Arquitetura operacional vigente (`T19` — baseline provisório)
- **Ativa e homologada em HML:** **Legado + Outbox + `P16/PERF11`** (`4/4` RPCs `required_legacy`).
- **Inativa / `NÃO AFERIDA`:** **`Macro02 Gen2`** (`10` RPCs condicionais). Qualquer redefinição definitiva depende de aprovação soberana após laboratório comparativo isolado.

### Reconciliação Git (`T20`)
- **Branch cumulativa publicada e certificada:** `engineering/guardian-xxiii-phase-h` (continuidade da Fase H; contém `ba06be458`, `a09d9541f`, `b907868b`, `cd900f6c` e anteriores).
- **PR `#73`:** aponta para `engineering/guardian-xxii-p0-authority` (`d8c0322cbfff7e5280b81424bfa27b2a9ace55f2`) — preservada como trilha oficial de checkpoints sem abrir PR concorrente e sem force-push/merge em `main`.
- **Android preservada:** `B2442` (`ff8af18dbcda355e1df3d882f5f618ab1fdf63e6`).

### Inventário documental das `61` migrations históricas × HML (`T20`)
| Grupo | Qtd | Situação em HML (`hnjcjleecmczclhfbccr`, `hml_m07`) |
| --- | --- | --- |
| Catálogo & Regulatório | 13 | Cobertas estruturalmente (`hml_m05/06/07`, `search_medication_catalog` ativa) |
| Domínio Clínico Base & Longitudinal | 34 | Tabelas presentes (`97` `public`, `0` sem RLS) |
| Macro02 Gen2 / Visual CAS (inativas/condicionais) | 10 | **Inativas / `NÃO AFERIDAS`** em HML |
| Hardening, Índices & Settings CAS | 4 | Aplicadas/cobertas por contrato; replay sequencial literal das `61` migrations segue **`NÃO PROVADO DOCUMENTALMENTE`** |

### Roteiro cirúrgico de re-homologação Muse (`T20`)
1. Confirmar SHA servido em `https://vault-hml.vercel.app/vault-release.json`.
2. **T16:** navegar `/`, `/hoje`, `/pessoas`, `/saude/locais` aquecidos — confirmar ausência do flash `"Preparando registro…"` em `/hoje` e preservação da lista em `/pessoas`.
3. **T17:** conferir contraste no tema claro em estados desabilitados, eyebrows, ações secundárias, seletores e badges pastel.
4. **T18:** enviar/abrir `homolog-vlt-anexo-02.pdf` (`810` bytes, margem segura `>= 48pt`) e conferir leitura, rolagem e zoom em `75%`, `100%`, `125%` e `150%`.
5. **T15:** smoke rápido confirmando busca de pessoas, `Locais` listando hospital, fila `0/0/0` e `VD05`.
- **HOLD mantido:** nova APK Android (`B2442`), merge em `main`, migrations produtivas e produção.

## 23. Resolução Causal Terminal (`T23–T30` — Pós-Parecer `48b411478`)

### Causas raízes efetivas eliminadas
- **T27 — Causa raiz do ciano pálido em todo o tema claro:** `tailwind.config.ts:32-36` **ainda tinha hexadecimais fixos** (`ice: "#2FE3C9"`, `ice.soft: "#7DD3FC"`, `coral: "#E8735C"`), ignorando completamente os tokens `--ice` / `--coral` de `html.light` em `app/globals.css`! **Correção:** `ice`, `ice.soft` e `coral` agora usam `rgb(var(--*-rgb) / <alpha-value>)`, ativando instantaneamente `#0a7363` (`5.49:1`), `#075985` e `#b83724` (`5.55:1`) em todas as 159 rotas (`"Claro"`, `"ONE VAULT"`, `"Sincronizando…"`, `"Ver todos"`, eyebrows e versículo em Hoje).
- **T23/T24 — Causa raiz do flash aquecido em `Hoje` (`"Preparando registro…"`) e `Início` (`"Confirmando a rotina…"`):** em `lib/sync/macro02-device-r5.ts`, `observedUIMode` existia apenas em memória volátil e se perdia em reload/recriação de módulo. **Correção:** persistido **estritamente como dica de apresentação** em `sessionStorage` escopado por `uid+person`, ignorado quando `offlineDenial.read(uid)` for verdadeiro e limpo em `mode === 'hold'`. Zero alteração nas travas de escrita `prepareMacro02ClinicalWrite` / `P16/PERF11`.
- **T24 — Flash falso vazio em `Locais`:** `app/saude/locais/page.tsx` renderizava `"Nenhum local encontrado"` enquanto `useLocais()` / `useHospitais()` ainda retornavam `undefined` no primeiro frame. **Correção:** `EmptyState` protegido por `locaisLoading || hospitaisLoading`.
- **T27 — Concordância singular/plural corrigida na origem:**
  - `app/page.tsx`: `"1 decisão em atenção"` / `"1 decisão acompanhada"`.
  - `components/home/HomeQuickMetrics.tsx`: `"1 Concluída"` / `"N Concluídas"`.
  - `app/saude/hospitais/page.tsx`: `"1 unidade disponível"` / `"N unidades disponíveis"`.
  - `components/hoje/TodayDoseTimelineCard.tsx`: `"1 unidade"` / `"N unidades"`.

### Status honesto de `T26` (`homolog-vlt-anexo-02.pdf`)
- Verificado ao vivo em `hnjcjleecmczclhfbccr`: `storage.objects` contém apenas o objeto de **Doc 01** (`686` bytes, `4d19f67e-d14d-4265-8aba-568fffa4f54e`).
- O MCP Supabase expõe apenas SQL (não há API binária de upload de Storage neste ambiente). **NÃO** foi criada linha órfã em `public.documents` sem o binário real no bucket (`ZERO FALSE GREEN`).
- **Ação para Muse (upload autorizado de prova):** enviar `scripts/hml/fixtures/homolog-vlt-anexo-02.pdf` (`810` bytes, A4, marcador `HOMOLOG-VLT-ANEXO-02` em `(72, 720)`) pelo fluxo normal da UI na conta sintética `HOMOLOG`, preservando Doc 01 intacto.

### Governança e limites (`T28–T30`)
- **PR `#73` × branch:** a branch cumulativa `engineering/guardian-xxiii-phase-h` é a fonte efetiva da candidata publicada; a PR `#73` permanece aberta apontando para `engineering/guardian-xxii-p0-authority` (`d8c0322cb`), usada como trilha oficial de checkpoints sem force-push destrutivo nem PR concorrente.
- **Arquitetura vigente (`T29`):** **Legado + Outbox + `P16/PERF11`** (provisória). `Macro02 Gen2`: **`NÃO AFERIDO`**.
- **Replay literal das `61` migrations:** **`NÃO PROVADO DOCUMENTALMENTE`**.
- **HOLD mantido:** nova APK Android (`B2442` preservada), merge em `main`, migrations produtivas e produção.

## 24. Convergência Arquitetural & Integridade Histórica (`V19-01–V19-05`)

### V19-01 — Integridade histórica das `61` migrations (`postgres:17-alpine` isolado)
- **Correção estrutural aplicada sem reescrever migrations históricas:**
  - `scripts/hml/audit-migration-dependencies.cjs` passou a detectar dependências `FROM`, `JOIN`, `UPDATE` e `INSERT INTO` no mesmo dia (`scripts/hml/migration-order.json` regenerado: `reordered=6`). Com isso, `20260905_create_medication_catalog.sql` (`idx 3`) passa a preceder `20260905_add_medication_catalog_search.sql` (`idx 4`).
  - No harness isolado, migrations com `LOCK TABLE` / `SET LOCAL` sem bloco explícito `BEGIN...COMMIT` foram executadas com `psql -1`, preservando suas fronteiras transacionais originais.
- **Evolução real medida:** **`43/61 PASS` → `44/61 PASS` · `17/61 FAIL`** (zero migrations históricas reescritas, zero preflights enfraquecidos).
- **Separação exata entre falhas primárias (`9`) e cascatas (`8`):**
  - **Primárias (9):**
    1. `[15] 20260911_registros_saude_longitudinal_v2.sql` — bootstrap sem coluna legada `categoria` em `registros_saude`.
    2. `[18] 20260927_vault_pre_apk_security_hardening.sql` — função pré-existente `public.can_manage_vault_members(uuid)` ausente do bootstrap.
    3. `[19] 20260928130021_vault_sync_pull_indexes_v68.sql` — tabela legada `public.exames` ausente do bootstrap.
    4. `[38] 20261121160000_m5_reabilitacao_macro2_premium.sql` — `exam_orders` no bootstrap possui `UNIQUE(id, user_id)`, mas FK exige `UNIQUE(id, user_id, person_id)`.
    5. `[46] 20261126160929_vault_pharmalens_catalog_privileges_r03.sql` — `public.medication_use_evidence` ausente do bootstrap (presente em HML via `hml_m05/07`).
    6. `[47] 20261126161012_vault_stb11_visual_cas_r03.sql` — preflight estrito de snapshot produtivo (`treatment RLS or historical guard drift`).
    7. `[48] 20261126184838_vault_evolution_macro02_r6_expand_inactive.sql` — preflight estrito pré-R6 (`MACRO02_SCHEMA_ALREADY_CHANGED`, pois bootstrap pré-cria colunas R6).
    8. `[54] 20261130213000_intelligence_settings_ledger_cas_guard.sql` — `settings.settings_ledger_cas` já criada pelo bootstrap.
    9. `[61] 20261208180137_vault_experience_preferences_r07.sql` — preflight estrito de snapshot produtivo (`R07 preflight divergence`).
  - **Cascatas (8):** `[51]` (de `[47]`); `[49]`, `[50]`, `[52]`, `[56]`, `[57]`, `[58]`, `[60]` (de `[48]`).
- **Prova em estado compatível (sem alterar nenhuma migration histórica):** em `postgres:17-alpine` (`--network none`) usando `active-fixture-r7.sql` + `cas-r04-m03-fixture.sql`, as migrations **`[47]`, `[51]`, `[48]`, `[49]` e `[50]` passaram inalteradas**, criando `17` rotinas privadas e `2` tabelas em `vault_macro02_private`.

### V19-02 — Macro02 Gen2 (sem ativação na HML existente)
- **Baseline ativa preservada:** **Legado + Outbox + `P16/PERF11`** (`4/4` RPCs `required_legacy` em `hnjcjleecmczclhfbccr`).
- **Certificação isolada:** `8/8` contratos Node (`PASS`) + `run-active-r7-pg.sh` em PG 17.6 isolado (`Guardian XXII 52580575242`: atomicidade, idempotência, concorrência serializada, recibo independente, rollback tardio) + replay compatível PG 17 (`[47]/[51]/[48]/[49]/[50]`).
- **Impedimento real para laboratório *remoto* Gen2:** não existe projeto Supabase Gen2 remoto separado autorizado além de `hnjcjleecmczclhfbccr` (e é vedado ativar Gen2 na HML existente ou contratar recursos extras). Depende de autorização soberana.

### V19-03 — T26 (`homolog-vlt-anexo-02.pdf`)
- **Arquivo:** `scripts/hml/fixtures/homolog-vlt-anexo-02.pdf` (`810` bytes, A4, marcador `HOMOLOG-VLT-ANEXO-02` em `(72, 720)`).
- **SHA-256:** `29c2aa3af6f69343fd4e8aab1eb12b3ab5e457ebdd89c0821963a7365dc9a3b5`.
- **Doc 01 preservado:** `4d19f67e-d14d-4265-8aba-568fffa4f54e` (`686` bytes) intacto. Upload pendente de sessão autenticada Google (`HOMOLOG`).

### V19-04 — Reconciliação documental & Git
- **Runtime publicado em `https://vault-hml.vercel.app`:** `81670b2366d389e84657c2199b8a7a55efad2523` (`dpl_BvWumx6PJXxfF6VF4TkU3PC7tx7M`, `/vault-release.json`, `Guardian XXII 52580575242` + `Guardian XXI 52580575232` = `success`, `fastlane-aggregate-release-m150-p3.cjs` = `PASS`).
- **PR `#73` (`engineering/guardian-xxii-p0-authority`):** reconciliada via fast-forward puro com `engineering/guardian-xxiii-phase-h`, permanecendo `OPEN` sem merge em `main`.
- **Alterações pós-`81670b236`:** exclusivamente tooling de auditoria (`scripts/hml/audit-migration-dependencies.cjs`, `scripts/hml/migration-order.json`) e documentação (`docs/HML-MUSE-OPERACIONAL.md`) — **zero diff de runtime**.

### V19-05 — Certificação física (distinção obrigatória)
- **Homologação Web em aparelho físico (S24 Ultra sobre `https://vault-hml.vercel.app`):** valida `HF01–HF03`, `T23–T27`, `VD01–VD05`, tema claro, concordância e navegação aquecida no Chrome/WebView móvel.
- **Homologação Android nativa (`APK B2442` preservada):** valida empacotamento Capacitor, plugin nativo de download/galeria, splash nativa, ciclo de vida Android e atualização in-place. **A primeira NÃO substitui a segunda.**
- **HOLDs preservados:** sem merge em `main`, sem publicação produtiva, sem migrations produtivas, sem nova APK, sem cutover Gen2.

## 25. Certificação Paralela Controlada (`verify-historical-replay.cjs` — `55/61 PASS` honestos)

- **Runtime Web HML submetido à Muse (inalterado):** `https://vault-hml.vercel.app` → **`81670b2366d389e84657c2199b8a7a55efad2523`** (`dpl_BvWumx6PJXxfF6VF4TkU3PC7tx7M`). Nenhum arquivo de runtime (`app/`, `components/`, `hooks/`, `lib/`) foi alterado.
- **Novo verificador determinístico isolado (`postgres:17-alpine`, `--network none`):** `scripts/hml/verify-historical-replay.cjs`
  - **Não** altera nenhuma das `61` migrations em `supabase/migrations/`.
  - **Não** enfraquece preflights, constraints, triggers ou políticas RLS.
  - **Não** fabrica corpos de funções/triggers ausentes do repositório (`ZERO FALSE GREEN`).
- **Progressão real e reproduzível medida em container descartável:**
  - Bootstrap cru (ordem inicial): **`43/61 PASS` · `18/61 FAIL`**
  - Após correção de ordenação (`audit-migration-dependencies.cjs`) + `psql -1`: **`44/61 PASS` · `17/61 FAIL`**
  - Modo `--compatible` (apenas deltas pré-migração comprovados no repo + `cas-r04-m03-fixture.sql`): **`55/61 PASS` · `6/61 FAIL`** (`2` explicitamente `REQUIRES_EXTERNAL_BASELINE`)
- **Exatas `6` falhas remanescentes (`55/61`):**
  1. `[18] 20260927_vault_pre_apk_security_hardening.sql` — `REQUIRES_EXTERNAL_BASELINE`: corpos de `can_manage_vault_members` / `can_view_vault` / `is_vault_owner` não estão no repo.
  2. `[61] 20261208180137_vault_experience_preferences_r07.sql` — `REQUIRES_EXTERNAL_BASELINE`: trigger `vault_settings_home_context_guard` não está no repo.
  3. `[38] 20261121160000_m5_reabilitacao_macro2_premium.sql` — falta constraint `clinical_asset_links_entity_type_check` no bootstrap.
  4. `[46] 20261126160929_vault_pharmalens_catalog_privileges_r03.sql` — `read privilege drift: medication_aliases` (privilégio padrão pré-R03).
  5. `[57] 20261202232641_one_vault_metadata_legacy_treatment_cas.sql` — exige `vault_macro02_private.commit_metadata_r5(jsonb)` (em `scripts/macro02-activation-lab/`, fora de `supabase/migrations/`).
  6. `[58] 20261205005625_vault_compound_acquisition_treatment_projection.sql` — exige `vault_macro02_private.commit_compound_r6(jsonb)` (em `scripts/macro02-activation-lab/`, fora de `supabase/migrations/`).
- **Macro02 Gen2:** mantido exclusivamente em laboratório Docker PG17 isolado; gate remoto Gen2 permanece **`NÃO AFERIDO`**. Zero contratação adicional, zero novas contas, zero interferência nos projetos Supabase existentes.
- **Muse (homologação independente Web HML autorizada):** validar `T23–T27`, `HF01–HF03` e `VD01–VD05` em `https://vault-hml.vercel.app` (`81670b236`), separando explicitamente Web em aparelho físico de Android nativo (`APK B2442` preservada). PDF `T26` (HTTP 200, `810` bytes, SHA-256 `29c2aa3af6f69343fd4e8aab1eb12b3ab5e457ebdd89c0821963a7365dc9a3b5`): `https://raw.githubusercontent.com/alefe-redes-computadores/vault-app/3ad126c23564783923859062b6b9e55c15e0e27a/scripts/hml/fixtures/homolog-vlt-anexo-02.pdf`.
- **HOLDs preservados:** sem merge em `main`, sem produção, sem nova APK (`B2442` preservada), sem migrations produtivas e sem cutover Gen2.

## 26. Post-Certification Final Polish (`V19-P201–V19-P204`)

- **Candidata Web aprovada preservada para rollback:** **`81670b2366d389e84657c2199b8a7a55efad2523`** (`dpl_BvWumx6PJXxfF6VF4TkU3PC7tx7M`, parecer independente `READY` da Muse com 4 ressalvas `P2`).
- **Correções cirúrgicas aplicadas:**
  - **V19-P201 (Contraste Romanos 12:12 no tema claro):** adicionado token semântico `--amber-rgb` em `app/globals.css` (`:root`: `251 191 36`, `html.light`: `146 64 14` = `#92400e`, contraste `~7.1:1` sobre `#F9FAF7`) exposto como `warm` em `tailwind.config.ts` (sem sobrescrever a escala padrão `amber-*`). `components/VersiculoDia.tsx` atualizado para `bg-warm/15 text-warm` / `text-warm`.
  - **V19-P202 (Busca interna de Documentos, incluindo Doc 02):** `hooks/usePaginatedDocuments.ts` agora indexa `title`, `description`, `type`, `category_id` e nomes de anexos (`attachments[].name` / `original_name` / `display_name`) com correspondência multi-token (`tokens.every(...)`).
  - **V19-P203 (Busca global — Locais × hospital existente):** `lib/health-intelligence/vault-brain-commands.ts` adiciona os termos `"local de saude locais"` aos hospitais; `components/health-intelligence/VaultBrainCommand.tsx` adiciona fallback `hospitalsSnapshot` via `useLiveQuery` escopado por `user_id` (alinhado a `personsSnapshot`).
  - **V19-P204 (Transientes indevidos em Locais):** `hooks/useHospitais.ts` remove o default prematuro `[]` de `useLiveQuery` e expõe `isLoading: rawHospitais === undefined` (preservando `hospitais: Hospital[]`). `app/saude/locais/page.tsx` consome `isLoading: hospitaisLoading` diretamente.
- **HOLDs preservados:** sem merge em `main`, sem produção, sem nova APK (`B2442` preservada), sem cutover Gen2 e sem contratação adicional.

## 27. Extraordinary Targeted Structural Convergence (`P202–P204` — Pós-HOLD `16abf1c50`)

- **Baseline Web READY preservada para rollback:** **`81670b2366d389e84657c2199b8a7a55efad2523`** (`dpl_BvWumx6PJXxfF6VF4TkU3PC7tx7M`).
- **P201 integralmente preservado:** `app/globals.css`, `tailwind.config.ts` (`warm` / `--amber-rgb`) e `components/VersiculoDia.tsx` intactos.
- **Causas primárias comprovadas e correções estruturais:**
  - **V19-P202 (`lib/local-search.ts`, `lib/health-documents/archive-presentation.ts`, `hooks/usePaginatedDocuments.ts`):** `filterLocalSearchIndex` usava `row.text.includes(token)` (substring bruta), fazendo `"01"`/`"02"` colidirem entre campos (`Med 01`, `2026-02`), e `documentSearchFields` não indexava `document.attachments`. **Correção:** correspondência tokenizada (`exact` para numéricos, `prefix` para alfabéticos e contiguidade obrigatória para pares `[alpha, numeric]` como `Doc 01` / `anexo-02`), inclusão de `attachments[].name/original_name/display_name` em `documentSearchFields` e unificação de `usePaginatedDocuments.ts` na mesma autoridade.
  - **V19-P203 (`lib/health-intelligence/vault-brain-commands.ts`):** `intent.kind === "browse"` (aliases `hospital`, `hospitais`, `locais`) fazia short-circuit e retornava **apenas** `[Abrir Hospitais]` / `[Abrir Locais de saúde]`, nunca chamando `queryVaultSearchIndex`. **Correção:** nunca suprimir entidades reais — retornar atalho **+** resultados textuais **+** entidades reais do `moduleScope` correspondente (com isolamento por `user_id`).
  - **V19-P204 (`components/hoje/DormantHojePage.tsx`, `components/hoje/TodayRoutinePulse.tsx`):** `DormantHojePage` (superfície ativa em HML) usava `rawMedicamentos === undefined || doseLogs === undefined` (sempre `false`, pois ambos retornam `[]`) e não passava `dataReady` para `TodayRoutinePulse`, exibindo `0%` / `0 Concluídas` antes da hidratação real do Dexie. **Correção:** `routineDataReady = Boolean(user?.id && activePersonId) && !medicationsLoading && !doseSnapshotLoading && todayOwnerReady` + guarda `dataReady === false` em `TodayRoutinePulse`.
- **Prova adversarial discriminante (`scripts/test-r19-p202-p204-adversarial.cjs`):**
  - Antes (sobre `16abf1c50`): **`4/13 PASS` · `9/13 FAIL`**
  - Depois: **`13/13 PASS` · `0/13 FAIL`**
- **Regressões correlatas (`PASS`):** `test-r19-terminal-convergence.cjs` (`13/13`), `test-constitutional-q01-q12.cjs` (`159/159`), `test-vd01-vd06-document-integrity.cjs` (`14/14`), `test-gv03-batch-wave-behavioral.cjs` (`4/4`), `test-vault-p0-operational-experience.cjs` (`PASS`).
- **HOLDs preservados:** sem merge, sem produção, sem nova APK (`B2442` preservada), sem cutover Gen2 (gate remoto `NÃO AFERIDO`), sem contratação adicional.
