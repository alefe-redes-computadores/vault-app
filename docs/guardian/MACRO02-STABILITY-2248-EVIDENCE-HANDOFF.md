# VAULT Macro02 — reconciliação antecipada e coleta física única
28/11/2026. Estado: **BLOCKED para merge produtivo, distribuição, congelamento e ativação.**
## Identidades verificadas
- Main Stability: `1f268ae42af38a5985ab4fb1262e15726350921e` (tree 1a49b0da901c0baa1e557ea49b274cbd02fbd940).
- Produto Macro02 certificado antes da reconciliação: `6140ec32487fc97583cbe48d8fa3c09c7890920c`.
- Base comum: `cb37d9926d982914c48f96a674e34bfe978c17b5`.
- Produto reconciliado: `90f1fccb439ffde48373452ceb893fd74ed2394f`, tree `6cac4ceddf38080cc4afe8b15b570d47656dee68`. Pais: main e candidata anterior. Git merge-tree e create_tree GitHub produziram a mesma tree. 17 arquivos Macro02, 13 Stability, zero interseções. diff --check aprovado. Core Macro02, dependências, migrations e contratos de referência do coletor byte idênticos.
- Envelope lab inicial: 00ae822c4ef30d61c9567964415e280210ad2e1d. Branch `vault-lab/macro02-stability-2248-reconcile-20261128`. Contém workflows e ignoreCommand; **não integrar envelope**.
- Main reconfirmada intacta; SQL somente agregado em leitura: active_accounts=0 frozen_fences=0 claims=0 receipts=0 premium_dose_commits=0.

## Compatibilidade física e caminho de menor exposição
As duas releases oficiais foram baixadas e seus SHA-256 confrontados com os digests do GitHub:
| Build | VersionName | SHA256 | Identidade |
|---|---|---|---|
| 2247 | 1.4.0 | 8516e17e30db3ed3ce3c204334e7317f53b9dd8c07599385dd17891733d7767d | com.alefejohsefe.vault |
| 2248 | 1.4.0 | 7d6d425aaacf11006ee1dede0c01517d67895b8c97cf2c6d5aff44d3e447082e | com.alefejohsefe.vault |

Manifestos binários reais: ambas application debuggable=true e allowBackup=true. Configuração Capacitor empacotada: HTTPS localhost, cleartext=false, sem override android.webContentsDebuggingEnabled. Dependência @capacitor/android 6.2.1 conferida pelo SHA512 do tarball com package-lock; CapConfig.java usa FLAG_DEBUGGABLE como default de webContentsDebuggingEnabled, Bridge.java chama WebView.setWebContentsDebuggingEnabled. O pipeline usa assembleDebug com assinatura existente. Isso demonstra suporte configurado à inspeção local do WebView; não comprova reconhecimento do USB ou sessão ativa no aparelho.
Os arquivos lib/db/index.ts, lib/diagnostics/eruda.ts, app/mais/page.tsx, capacitor.config.json, lib/supabase/client.ts, lib/dose-premium/private-preparation-store.ts, lib/sync/macro02-operational-recovery.ts e contratos de referência farmacêutica são idênticos 2247→2248.
Build 2248 já publicada; instalação física atual ainda não confirmada. Não é necessário atualizar para diagnosticar nenhuma das duas.

**Eruda não recomendado:** carrega script externo cdnjs 3.0.1 sem SRI; mesmo versão fixa não autentica os bytes realmente executados. Script roda na origem privilegiada, podendo acessar IndexedDB/sessão. Não há evidência de comprometimento, mas não acrescentar esse risco durante a coleta. Depuração USB local em notebook próprio evita depender do Eruda e de scripts externos adicionados ao aplicativo. Não habilitar depuração wireless, não autorizar computadores alheios, não exportar console completo ou HAR. Revogar autorização e desativar USB debugging após a coleta. Registrar debuggable/allowBackup como risco preexistente para Stability hardening posterior; sem mudança de assinatura/manifesto nesta cirurgia.

## Coletor único aprovado
Artefato original 15282620099, ZIP sha256 ff8190aa4fef25eb6338a08a93942388550cbf0622c2b6469ad6b7fa5ec0c5ec. Arquivo collector-review.js sha256 9706c0150a1f5b3b881320f399aa67b308aae5549f77a13ca744c90a2b5e88f0. ZIP recuperado via GitHub e hashes novamente validados no container; disponibilizada cópia TXT byte idêntica (69.532 bytes) ao proprietário. Nenhuma alteração no coletor aprovado.
Fonte: https://github.com/alefe-redes-computadores/vault-app/blob/20be63a666da9fb178215186d23ca42d30a32a4a/scripts/macro02-evidence-lab/collect-2247.ts
Artefato: https://github.com/alefe-redes-computadores/vault-app/actions/runs/46192153659/artifacts/15282620099
Procedimento: abrir TXT e copiar; VAULT autenticado em primeiro plano, USB debugging temporário em notebook próprio; Chrome chrome://inspect/#devices > Inspect no WebView com.alefejohsefe.vault; Sources > Snippets > New snippet > colar > Ctrl+Enter; Console filtrar VAULT_M02_EVIDENCE, copiar somente a mensagem. Se INCOMPLETE, enviar somente essa mesma mensagem, não repetir. Se WebView indisponível, informar indisponibilidade, não instalar ferramentas adicionais ou executar comandos.
A coleta não modifica dados clínicos nem backup, não confirma dose e não ativa conta. Não solicita login, senha, token, JSON clínico, arquivo de backup ou HAR. Não usar Eruda. Manter app visível e online, sem iniciar sync/preparo durante a captura. Não presumir que o diagnóstico seja prova de ACK histórico ou autorização de ativação.

## Alternativa condicionada
Se USB não estiver disponível ou não for aceitável pelo proprietário: coordenar um único painel diagnóstico integrado na próxima APK Stability já planejada; sem APK diagnóstica isolada. Reutilizar coletor aprovado como biblioteca somente leitura, sem IIFE autoexecutável e sem console/CDN; consentimento explícito e botão único em Mais > Diagnóstico técnico, sessão/escopo/visibilidade guardados, abortar ao sair/trocar conta; mostrar apenas relatório sanitizado e CTA copiar. Isolar projeções diagnósticas não autoritativas se a candidata Macro02 continuar bloqueada, sem importar escritores/cutover. Revisão Guardian, V63 e laboratório Android/Chromium antes de distribuição. Não criar painel/instalação desnecessária enquanto caminho existente é viável; nenhum código de fallback distribuído ou preparado como release.
## Gates reconciliados
- Browser e pull multidispositivo SUCCESS: https://github.com/alefe-redes-computadores/vault-app/actions/runs/46198849685 (job 141146181992, INTEGRATED_RC=0 MULTIDEVICE_RC=0).
- Recuperação/recibo NON_JSON e PG17 SUCCESS: https://github.com/alefe-redes-computadores/vault-app/actions/runs/46198849681 (job 141146181961).
- Cumulativo 592 + export Android: https://github.com/alefe-redes-computadores/vault-app/actions/runs/46198849699 (job 141146182176, SUCCESS: legacy2247=0 operational=0 root=0 typescript=0 v63=0 v70super=0 v70final=0 h01=0 m64=0 androidexport=0).
- Coletor idêntico e finalizador Legacy na árvore reconciliada: https://github.com/alefe-redes-computadores/vault-app/actions/runs/46199160327 (job 141147225937, SUCCESS: COLLECTOR_TYPESCRIPT_PASS; hash SHA256 idêntico ao aprovado; 5/5 writer, 11/11 collector; FULL_FAILURE_COLLECTION=0 REAL_HTTP_WRITER_REQUESTS=9 PRODUCTION_REQUESTS=0).
Nenhuma produção mutada; nenhuma nova APK gerada para distribuição; sem merge final. A conclusão clínica depende de uma única evidência física, classificação da materialidade e revisão Guardian. 
