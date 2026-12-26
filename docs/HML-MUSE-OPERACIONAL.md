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
