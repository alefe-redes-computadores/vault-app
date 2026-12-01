# Macro03 Vital Experience — Guardian⁹, evidência residual e limites
Data: 30/11/2026 UTC. Engenharia isolada; NÃO autoriza produção. Não substituir a certificação da PR48.

## Pins e preservação
- main 568f9d9663dff2a2067dd795207f077ea8380360; PR48 draft, não merged, head fc8aaa54f62f3011c40099194ca01cbf2495bddd, tree 65e7ca16f11142811d313eddabc785b8283fe98b. Certificação original 46480538658 / 46480876603 preservada.
- Antecessor residual abd2e2b0027bd0d79ff2f334135b3122d88b6454 / 2f4cab8dedd33b512e7a8b0a2eaed795c5b4bc34 preservado.
- Nova árvore experimental vault/lab/macro03-exact-pairs-20261130: a1705eeba56debfdc01be76dc21cd4264743848b / bb8426630212c8bc0461311e389642f59e84c41b. 6 commits aditivos, 7 paths; sem modificação de H01, Macro02, rotas de produção, schema Dexie ou migration produtiva. Não é nova PR de publicação.
- R26 envelope f5a07eeefb655f59f84ca33bc2437c990bdb7a02: ZIP de 90 MB SHA256 014a9655e83d97878f6c07036f7efcab82964a8badd2e95c603eb0ceadef1464, CRC e 10 artefatos/manifesto novamente conferidos. Remoto 46471171917, artifact 15403585892 (retenção limitada). Input histórico SHA 8eb5ba484a547aca71e15af18ca45094abbcebcf9881ac7b202af91e13356bd7; 69 hashes do manifesto conferidos.
- R27 snap_E7T0cS0GdH2F4eHRmC8zD1KmBaNy: metadata created, 1539696958 bytes, expiração 05/12/2026. Reset indicado 01/12/2026 00 UTC, ainda não alcançado na execução. Sem nova tentativa HTTP402, sem leitura/exportação do conteúdo. Lacuna original 36 caminhos/23 contratos segue aberta; não inventar enumeração.

## Implementação e provas
- Action 46487850630 falhou (Vital 84/84, Cloud 52/53, módulo remote-meal ausente do grafo de compilação, V63 propagou falha). Corrigido grafo real, commit 3c6f8a1553d619d391052264c2dca85b97852991; 46491503082 PASS direcionado, não transferir para V63 completo.
- Par nutricional e arquivo transacional previamente certificados na árvore abd2e2b0: 46488187098 PASS, artifact 15410117655 sha256 0142819bccc9920bc8f63750f7ee15f64a1bfd554ecdcdfc35eb911b2ef3952a. Nenhuma alteração posterior nos arquivos desse escritor SQL. Sem capability, preservar fila, sem fallback DML; botão de arquivo não ativado.
- Autoridade HC: lib/health-connect/review-authority.ts, review-projection.ts, review-session.ts; lib/repositories/healthConnectReview.ts; tipo ConnectImport aditivo; teste real Dexie no Guardian addendum. A porta guarda intenção antes do RPC, mantém operação original se ACK perdido, revalida vínculo/fatos na transação, guarda recibo sem atribuir autoridade a cache. Teste de duas sessões PostgreSQL em 46496369632 PASS na nova árvore, artifact 15413323488 sha256 8288a3c85e69c9ca4a474408d7b2bd3403fae6347e73e36e8acd3e2058b2aa06. 40001 na decisão concorrente, exatamente uma gravação, retry idempotente, sem alteração dos fatos. 46493264773 PASS sequencial, artifact 15413246794 sha256 92b1c13cbaeb13e98bb839a59aada2fd2764d86497dcba387c196d4b9a129f0c.
- SQL HC em docs/evolution03-recovery/lab/hc-review, banco sintético PostgreSQL 17.6 sem rede, schema privado, worker NOLOGIN/NOBYPASSRLS, ownership explícito por auth.uid e pessoa, privilégios RPC mínimos, nenhum DML direto nos metadados por authenticated/anon. Observador de fatos calcula digest e revisão monotônica; alteração e reversão não restauram prova antiga. O observador não é escritor do registro clínico.
- **Limite interno importante:** a porta de recibo ainda não está conectada ao fluxo foreground de importConnectRecords/resolveConnectOverlap e à interface de resolução manual posterior à importação. A fila genérica de registros_saude continua usando upsert/updated_at, sem CAS imutável de fato; o observador invalida recibos, não impede sobrescrita clínica stale. A confirmação de source_conflict de agregados não versionados ainda não foi conectada. Não declarar autoridade multidispositivo operacional completa. Implementar extensão da autoridade de escrita canônica existente, preservar F1, recusar payload sem preimagem, aplicar ACK/fato/fila atomicamente e revalidar fontes; sem novo escritor concorrente.
- A prova HC sintética não representa autenticação PostgREST produtiva, dispositivo físico, conta Samsung verificada ou migração do histórico real. certifiedHealthConnectReviewRelease() e certifiedVitalF2Release() continuam null.

## Privacidade — proposta para aprovação independente
UNCHANGED_PENDING_PRIVACY_REVIEW. No servidor de laboratório: fact_versions (conta, pessoa, id do fato, revisão, digest, live); receipts (conta, pessoa, caseKey, ordinal, operação, operação anterior, decisão, refs id/rev/digest e opcional identidade/digest de origem/aggregate). Não enviar valores brutos, payload Samsung, tokens, nomes, horários ou vínculo nativo no recibo. Digest da observação externa é atestação do usuário, não prova criptográfica de autenticidade do fornecedor. Hashes são metadados pessoais pseudonimizados, não anonimização; podem ser correlacionados a fatos e têm risco de inferência. Local: intenção/ACK em health_connect_imports com revision do vínculo, sem nova tabela/queue.
- Proposta de retenção: conservar cadeia de prova enquanto houver titular e necessidade auditável; exclusão da pessoa em laboratório remove metadados via FK cascade, validar exclusão de conta/restore/limpeza local reais. Prazo, minimização adicional, descarte de intenção abandonada, exportação e acesso do titular exigem parecer de privacidade. Nenhuma nova exportação foi autorizada; não usar backup como autorização de vínculo.
- Antes de promover: testar migração/adaptação contra schema real em sandbox, RLS/ACL/PostgREST, canonical write CAS para medidas, concorrência com edições/deleções e recuperação, decisão de retenção; revisão independente. Não executar DDL/DML produtivo.

## Joint Intelligence R16
- PR47 pin a693f053833f7fb253e1d112b86752559739e3d7. União descartável com Macro03 4a34a94435e87b740351e548e92b07c882d2852d / f0adc998197b71dd6ea7a21f336145c1c79648c1. Overlay 9 paths com pre/postimage Git blobs em docs/evolution03-recovery/lab/joint-intelligence/manifest.json; sem escrever na PR47.
- 46494942281 conflito de loader e vercel.json; união preservou ambos conjuntos de testes e todas as restrições de deploy. 46495193563 TSC falhou por tipo do rótulo contextual, tipagem V1 do produtor de medicamentos e nome de propriedade; corrigido no overlay, sem enfraquecer testes. 46495555371 PASS: TSC, Care Rhythm, Intelligence Foundation, produtor real no Brain existente, Vital 84/84, Cloud 53/53, Dexie 6/6. Artifact 15415240121 SHA256 16e12dc6e474f9b9f086eee06da58cb0d5435d073b7dd15cf8499982130c356c; detalhes nos logs.
- Contrato V2 explícito vital_meal (id/revision/digest), produtor nutricional por atributo, cobertura e 5 nutrientes macro/fibra, desconhecido nunca zero; V1 mantido. Sem diagnóstico, causalidade, novo scheduler ou novo Brain. Referência antiga não passa a apontar revisão nova. A prova é do pin R16 e não da PR47 atual.
- PR47 avançou independentemente para fd51f1c822b91106143f422e4b1da01128626452 durante execução (5 commits; altera provenance, contextual, engine, ledger). Não sobrescrever arquivos atuais com overlay; recalcular união após publicação de Organization/Intelligence. Ordem mandatória Organization → Intelligence → Macro03 → PharmaLens. 
- PR45 preservada 7841e9d56c9aea9d1d53a322a6a6c361aa7e1a44. Nenhum merge nas branches de produto.

## Catálogo
Reexecutados 8 testes documentais do pacote R26 e hash das 1.095 propostas: 1b083bde36d396e5c3ad35e2b77e79624f8fb26f81d958cdcbae739ff3d8165a. TACO 597 (379 comprovadas no snapshot, 216 com restrições, 2 quarentena); USDA 498 (497 dependência externa, 1 quarentena); 716 priority, 379 standard, 0 aprovação produtiva. Dossiês históricos indicam TACO-2011-attribution, fonte workbook SHA a66b8ec528daeabc63bc2b015fc9bd8c6d76b941c2fc0ed93a4311d449302d14; USDA CC0-1.0, fonte archive c3158a5d1b758f56ef20ec76d93603d2bf872e739d51f5f3079e3ef46181351a, usda-foundation-2026-10-v2. Não equivale a parecer jurídico atual. Quarentena TACO 450 e 591, USDA 2758999. Validar base comestível, preparação, valores por fonte/versão/ID, licença/atribuição, duplicatas nominais sem fundir identidade, ausência vs zero, aprovação individual de curador. Nada ativado.

## Matriz de continuidade N01–N13
Fonte original R24/docs/R12-MATRIZ-ACEITE.md e relatório residual Guardian8.
| N | Estado de evidência | Restante |
|---|---|---|
| N01 GTIN | F2 browser | leitor/câmera física; catálogo autorizado |
| N02 OCR | revisão laboratorial | OCR físico/consentimento; adoção release |
| N03 catálogo | 1095/1095 documental; 0 aprovações | direitos externos/curadoria |
| N04 porções/refeições | par exato e RPC SQL laboratorial | liberação guardada, arquivo UI, concorrência ponta a ponta |
| N05 receitas | versão e consumo, writer lab | união e capacidade |
| N06 nutrientes | 28 nutrientes no domínio; V2 joint cobre 5 macro/fibra + cobertura | ampliar somente conforme escopo original; sem zero inventado |
| N07 planos | contrato/Histórico/restore | capacidade autorizada |
| N08 HC | prova durável SQL, concorrência e porta Dexie | conectar fluxo/decisão de medidas, CAS canonical, conta/origem e Android físicos |
| N09 Brain | joint R16 positivo | reconciliar novo head e união produtiva |
| N10 consumidores | host e rotas de base | ZERO HIDDEN FEATURES permanece aberto para união final |
| N11 backup/sync | prova F1/F2 e novo recibo lab | privacidade/retention, CAS medidas, recuperação real |
| N12 UX | Chromium e Macro02 host | teclado/insets/HC/OCR físicos; H01 congelado |
| N13 entrega | PR48 preservada, revalidação residual em execução | R27, união, privacidade, físicos, autorização de publicação |

## Revalidação cumulativa e homologação
Action 46495937865: pin exato a1705eeb / bb842663. Terminal 3/4 jobs: browser, Macro02 host e Android lab PASS; host job FAILURES=1 por typo do workflow (substituição do nome do artifact alterou indevidamente o caminho test-vault-macro03-guardian-addendum.cjs para guardian9-addendum inexistente). Artifact host 15413918152 baixado e inspecionado: V63 593/593, Guardian addendum real 6/6 dentro de V63, TSC e diff sem erros, Vital 84/84, Cloud 53/53, IndexedDB 6/6, V70 FINAL/SUPER, M64 702. Artifact SHA256 2b521770701d8ca9df750d33d427b7152174f50d3bd9b48df6f38d79b566ec98. Browser 15415110952 (fc8424bbe1057c0fb1ba6cfa1cff6e0677ab19653e4106f7029e90ce6e509be0); Macro02 15414796809 (e612d98555c8c5a3f58f40948708a1ddc069a0ad408490548b7d48fa115a0a74), R20_VITAL_REAL_NEXT_HOST_PASS 21, Macro02 Active Premium Browser PG17 PASS; Android 15415301696 (f4388afec655ce27450dfbe1757d7b5079c1cb4f17911af9ec04a215135819f1), package isolado com.alefejohsefe.vault.r20lab compilado. Não declarar workflow original verde. Correção isolada do comando omitido em 46497425045, mesmo pin, sem repetir lanes já aprovadas: SUCCESS, job 142125954484, Guardian 6/6 e 0 falhas; artifact 15414916670, SHA-256 3992caf941fca8a1e7df8536a45a288597f37abbdf1bc720cd8d0f67bcfd76be. Evidência complementar sobre a mesma árvore; a Action cumulativa original permanece FAILURE (3/4 jobs), não reclassificada artificialmente. Nenhuma alteração de código de produto para corrigir o harness. Reusar protocolo físico do relatório Guardian8, QA pela engenharia em contas sintéticas, não proprietário: 2 contas/2 pessoas/2 dispositivos, vínculo/permissões/conta externa, relógios/fuso, replay/perda ACK, teclado/IME/insets 320–430 e fontes, OCR/GTIN, restore e isolamento. Nenhuma homologação física executada.

## Disposição
HOLD MERGE / DEPLOY / PUBLICATION / DDL / DML / ATIVAÇÃO / APROVAÇÃO AUTOMÁTICA. Não declarar fechamento integral nem candidata final de release: existem lacunas internas de integração HC, R27, privacy review e homologação física, além da reconciliação na árvore final. Preservar candidata certificada e provas. ZERO FALSE GREEN / ZERO FALSE COMPLETION / ZERO LOST WORK.


## Adendo de fechamento — 30/11/2026 — Macro03 HC operacional/CAS

Candidata de laboratório: `33ad14323df8755925285480920fe9d4213df23b`, tree `7c7292fca57565559aba33271067576efa314b24`, branch `vault/lab/macro03-exact-pairs-20261130`. Predecessora preservada: `472ae005fc176d7e17aa809505055547d3f15b9a`. PR48 permanece preservada, sem merge ou publicação.

Resíduo corrigido: confirmação distinta de HC usa a autoridade de escrita já existente. Intenção imutável, recibo e CAS acoplados na transação SQL; ledger/fila local mantidos até ACK conjunto; sem novo fato visível localmente antes do ACK; retry com a mesma intenção; sem fallback genérico. Capacidade produtiva continua nula. Alterações em nove paths: lib/health-connect/canonical-write.ts; lib/health-connect/types.ts; lib/repositories/healthCanonicalWrite.ts; lib/repositories/healthConnect.ts; components/saude/HealthConnectPanel.tsx; scripts/lab/macro03-hc-canonical/schema.sql; scripts/lab/macro03-hc-canonical/distinct.sql; scripts/test-vault-macro03-hc-operational.cjs; .github/workflows/macro03-hc-canonical.yml.

Evidências na árvore nova:
- Action 46521174599 SUCCESS PostgreSQL 17, artifact 15425189821, sha256:48428ad467733a9d87e8f5dcc4767ca44b34f361537761a2149c19d6f67556dd.
- Action 46521174798 SUCCESS operacional/Dexie, artifact 15426907163, sha256:d3c8eecb6f4f346cf4d3a39a72f15db7663681fb2f6fe85f6e5b354927f255aa.
- Action cumulativa 46521350170: in_progress/sem conclusão; lanes host: in_progress/sem conclusão; experience (macro02-host): in_progress/sem conclusão; experience (android-lab): in_progress/sem conclusão; experience (browser): in_progress/sem conclusão. Não antecipar resultado. Harness corrige caminho do teste Guardian, sem suprimir assertivas.

Matriz de continuidade (não transfere resultados históricos para a nova árvore):
N01 GTIN: contrato/browser histórico, leitor físico e catálogo autorizado pendentes.
N02 OCR: laboratório histórico, câmera física e autorização pendentes.
N03 catálogo: 1095 documentados, zero aprovados; curadoria/licenças pendentes.
N04 porções/refeições: par exato e RPC históricos, confirmar gate cumulativo e release.
N05 receitas: contratos de versionamento/consumo anteriores, união/release pendentes.
N06 nutrientes: 28 domínios, integração R16 de 5 macro/fibra + cobertura histórica; união R19 pendente.
N07 plano/histórico/restore: prova histórica, capacidade produtiva protegida.
N08 HC: CAS e resolução operacional distinta/keep aprovados no laboratório; sem comprovação física, de todos os consumidores inversos ou do schema real.
N09 Brain: R16 histórico; R19 7b62d1934c84bb8deaa18d7776fcacaca4593f14 / 50336fd45f520cdc8e9444c9c2f605d5b2ac0ef9, Action 46510880825 SUCCESS. Não transferir evidência R16.
N10 consumidores: host/base históricos; zero hidden features a confirmar na união.
N11 backup/sync: recibos e CAS de laboratório; retenção, privacidade e recuperação real não certificadas.
N12 UX: H01 congelado, gate cumulativo novo e homologação física separados.
N13 entrega: pin preservado, gate novo não declarado verde antes do terminal, R27/união/privacidade/ativação separados.

Preparação R19: comparação das duas linhas com main 568f9d9663dff2a2067dd795207f077ea8380360 indica interseção em hooks/useSyncQueue.ts, lib/health-intelligence/care-rhythm.ts, lib/types.ts, scripts/test-v224-clinical-journal-consultation-avatar.cjs, scripts/test-v225-care-rhythm-avatar.cjs, scripts/test-vault-ci360-m3-p3.cjs, scripts/test-vault-m98-reports-360.cjs, vercel.json. Seis caminhos do overlay histórico R16 também mudaram em R19: health-insights, brain-provenance, contextual-presentation, contextual, ContextualHealthIntelligence, medication-safety. Revisar semanticamente na união isolada após Organization/Intelligence; não sobrescrever R19 nem tratar inventário como integração concluída.

Privacidade: UNCHANGED_PENDING_PRIVACY_REVIEW. Digests pseudonimizados, não anônimos; schema privado de laboratório, minimização do recibo (operação/fato/revisão/digest/live e review_digest), separação conta/pessoa; propor retenção necessária e exclusão consistente sob revisão independente. Sem declaração sobre RLS/ACL/PostgREST produtivos. Sem Android físico nem dados reais.

R27: metadata confirmada, status created, snapshot snap_E7T0cS0GdH2F4eHRmC8zD1KmBaNy, 1539696958 bytes, expiração 05/12/2026. Última restauração histórica HTTP402; nova restauração não comprovada. Tarefa pós-renovação agendada 21:05 BRT, Automation_5665b26c08308191b75e5ac28b9a8db1. Não declarar 36 caminhos/23 contratos recuperados.

Rollback seletivo: preservar ancestral 472ae005; se necessário reverter apenas a alteração acoplada em branch isolada após inventariar intenções/recibos pendentes. Nunca excluir ledger/fila ou executar rollback DDL/DML produtivo. H01 e Macro02 Gen2 intactos. HOLD permanece. Não declarar conclusão integral ou disponibilidade produtiva.


## Fechamento residual dos consumidores inversos — 30/11/2026

**Pin candidato:** ad4d5c3feecfbfdb3e2c6e68379c553ad5ce60ef / tree 1b1b766ab8eb8490801647af7470058b5d54056d. Branch vault/lab/macro03-exact-pairs-20261130. Predecessor 33ad14323df8755925285480920fe9d4213df23b / 7c7292fca57565559aba33271067576efa314b24 preservado; PR48 fc8aaa54f62f3011c40099194ca01cbf2495bddd intocada.

### Resultado terminal da candidata anterior
Action 46521350170: FAILURE, 3/4 jobs aprovados (Chromium, Macro02 real host, Android laboratorial). Host artifact 15426853133, SHA256 18aefc2ce100e390817894481c69422596740079b43af7a7b7399ec617586fae, CRC conferido. Nove arquivos examinados: Vital integral 84/84, Cloud 53/53, IndexedDB 6/6, Guardian 6/6, TSC/diff OK, V70 FINAL/SUPER OK, M64 702; V63 592/593, único erro reproduzido V151 mood persistence, fixture Dexie sem health_connect_imports e sem índice chave. Não reclassificar essa Action como verde.

### Correções estritamente residuais
- lib/repositories/healthCanonicalWrite.ts: decisão do pull dentro da transação existente; preserva intenção de fila, escopo de titular/pessoa, tombstone e digest observado. Reconciliação explícita opt-in no observador já existente, exige autoridade RPC, escopo, monotonicidade, ausência de fila e preimagem coerente; nunca aceita timestamp como CAS.
- lib/sync/pull.ts: somente registros_saude; fila e ledger reavaliados atomicamente com bulkPut; divergência exige reconciliação, não sobrescreve fato nem confirma sincronização incompleta. Risco concreto: fila criada depois da leitura inicial ou fato oculto durante ACK acoplado.
- scripts/lab/macro03-hc-canonical/schema.sql: proteção SQL inversa na mesma trava de escopo. Recusa create/restore/retificação manual com sobreposição a fato HC presente apenas no servidor; notas não alteram critério de sobreposição; CAS mantém revisão/preimagem e identidade. Sem alteração da autoridade ou DDL produtivo.
- scripts/lab/macro03-hc-canonical/distinct.sql: testes negativos de create/update inversos, ausência de efeito da recusa, nota com revisão, delete stale, fato HC intacto.
- scripts/test-vault-macro03-hc-operational.cjs: prova representativa pelos repositórios reais + Dexie; registro manual posterior por ambos caminhos, conflito, edição do HC, exclusão sem CAS, fila, escopo, pull, reconciliação e tombstone.
- scripts/test-v151-mood-persistence.cjs: fixture fiel às stores/índice/payload necessários; nenhuma assertiva original removida.
- .github/workflows/macro03-hc-operational-isolated.yml: gatilhos restritos e V151 explícito. 7 paths; nenhuma alteração em H01, Macro02, native plugin, catálogo, Brain ou PR47/48.

### Evidência verificada no pin novo
- Action 46524942737 SUCCESS; artifact 15430075044, SHA256 1303540545f66cabfa61c47424bcc44d429528c227cde13da572aa26ba35078d; ZIP/CRC e pin conferidos, CAS sequential PASS, concurrent PASS, distinct atomic PASS incluindo consumidor inverso. Sessão concorrente rejeitada 40001.
- Action 46524942823 SUCCESS; artifact 15428672521, SHA256 f8b2b8500b91d9af0e050597f6770687cca454140816c4004039bc9f91018317; ZIP/CRC e pin conferidos, 11/11 TAP (zero falhas/skips), V151 preserva humor declarado local/fila, recusa terceiro, rollback atômico quando fila falha; tsc sem erros.
- Action 46525064324: **SUCCESS terminal, 4/4 jobs**, pin exato ad4d5c3feecfbfdb3e2c6e68379c553ad5ce60ef / 1b1b766ab8eb8490801647af7470058b5d54056d, disparada pelo commit documental 5b0ea4b209a0f11572b202aa469a5d42290d2591. Host FAILURES=0; V63 593/593, M64 702, Guardian 6/6, Vital 84/84, Cloud 53/53, IndexedDB 6/6, TypeScript e diff sem erros, V70 Super/Final OK. Os três receipts product_sha/product_tree e lane-pass confirmam Macro02 host, Chromium e Android laboratorial. Guardian⁹ aceitou o encerramento da engenharia interna; FREEZE. Nenhuma repetição de gate nesta árvore.

#### Preservação durável dos seis ZIPs originais
Pasta da Biblioteca: /[VAULT] - Development/MACRO03-ARCHIVE-20261130/. Todos baixados, SHA256 igual ao digest GitHub, CRC de todos os membros OK, upload dos bytes originais confirmado. Retenção GitHub até 30/12/2026; cópia independente na Biblioteca.
| Action / artefato | Nome na Biblioteca | Bytes | SHA256 |
|---|---|---:|---|
| 46525064324 / 15429741277 | macro03-final-host-15429741277.zip | 167222 | 8bcadd7778f6600d0ddea856a72336c4d1285bb165076487aaa7eabaf83ea85e |
| 46525064324 / 15430440391 | macro03-final-macro02-host-15430440391.zip | 3783041 | e82da091a38a8980b552acf4cc50fed6ff5fd0f9d554a7d7d74523600b675bd9 |
| 46525064324 / 15429466633 | macro03-final-chromium-15429466633.zip | 26744096 | e7ec28e227d8e206e0a299acc3a786d90adc0b570f11a4347d8f0623c465a0be |
| 46525064324 / 15429386931 | macro03-final-android-15429386931.zip | 49370977 | d29e3aa1530394727df3955d4696365a95104d9a42983beeb7712794a6aedf6e |
| 46524942737 / 15430075044 | macro03-final-pg17-15430075044.zip | 1735 | 1303540545f66cabfa61c47424bcc44d429528c227cde13da572aa26ba35078d |
| 46524942823 / 15428672521 | macro03-final-operational-15428672521.zip | 1536 | f8b2b8500b91d9af0e050597f6770687cca454140816c4004039bc9f91018317 |

Android é compile-only de laboratório, NÃO instalar como release; não constitui homologação física.

### Matriz N01–N13 — estado da engenharia independente e separação de dependências
| N | Evidência / estado | Dependência restante |
|---|---|---|
| N01 GTIN | Chromium cumulativo PASS; contrato de laboratório | câmera/leitor físico, curadoria |
| N02 OCR | revisão laboratorial; Chromium cumulativo PASS | câmera física, privacidade/consentimento |
| N03 Catálogo | 1095 documentados, zero aprovações | curadoria e direitos/licenças |
| N04 Porções/refeições | pares/RPC e Vital/Cloud cumulativo PASS | liberação protegida |
| N05 Receitas | versão e consumo certificados historicamente; gate cumulativo PASS | união/release |
| N06 Nutrientes | domínio 28 nutrientes; integração R16 histórica | união R19 e produtor V2, sem sobrescrever |
| N07 Planos/histórico | contratos anteriores e restore; gate cumulativo PASS | capacidade autorizada |
| N08 HC | PASS dirigido CAS/recibo/Dexie e consumidores inversos | schema real, privacidade, homologação física |
| N09 Brain | Organization+Intelligence R19 integrada SUCCESS | união Macro03, one Brain |
| N10 Consumidores | fluxos manuais/HC/pull protegidos no laboratório; gate cumulativo PASS | zero hidden features na união final |
| N11 Backup/sync | CAS, replay, tombstone, ACK e pull protegidos no laboratório | recuperação histórica R27, privacidade e recuperação real |
| N12 UX | H01 congelado; Chromium/Macro02 host/Android PASS | teclado/insets/câmera/dispositivo físico |
| N13 Entrega | engenharia independente aceita; FREEZE e 6 ZIPs preservados | R27/união/privacidade/físicos/ativação independentes |

### Preparação da pré-integração: Organization + Intelligence R19
Base comum main 568f9d9663dff2a2067dd795207f077ea8380360 / c93181620c31c04659ec8f31889f1471b462967c. Base integrada f82b21862da007e2b59846b0ea0779a8321bcdb8 / 8f9765eedc86c1c9d009f1897b4de64d8b53aeab; Action 46523336710 SUCCESS (verify e migration-compatibility); artifact 15428573167 sha256 cdff2424c4c053d239793092108c3b105978034519c4a92c6e77b1c50e35f550. Candidatas intactas. Comparação das três árvores recursivas completas, sem truncamento, por caminho + modo + Git blob: Macro03 138 caminhos alterados frente à base; integrada 131; 129 exclusivos Macro03, 122 exclusivos integrada, 9 compartilhados, todos com blobs divergentes. Inventário não equivale a conflito de merge nem certificação da união.

| Caminho compartilhado | Contrato Macro03 | Contrato Org+Intelligence | Reconciliação futura |
|---|---|---|---|
| hooks/useSyncQueue.ts | dispatch HC canônico por envelope; canonicalLab opcional, sem fallback | CAS Settings, seleção revisionada, merge ledger, rearmar somente intenção obsoleta autorizada | preservar ambos os ramos no processador único; testar ACK, escopo, concorrência e nenhum bypass |
| lib/sync/pull.ts | decisão HC com fila/ledger e bulkPut na mesma transação, tombstone | Settings mergeIncomingSettings em transação e escopo | preservar guardas independentes por tabela; testar corrida de pull e preferência explícita |
| lib/health-intelligence/care-rhythm.ts | unresolvedWalkDays exclui agregação ambígua | eligibleSymptomOccurrence e proveniência V1 | somar garantias, manter contagem de sintomas e exclusão de caminhada ambígua |
| lib/types.ts | vital_recipes e vital_recipe_versions na fila | AppSettings.default_person_revision | adições compatíveis; nenhuma inferência da revisão por updated_at |
| scripts/test-v224-clinical-journal-consultation-avatar.cjs | loader import-overlap | loader symptom-semantics/proveniência | unir aliases reais sem mocks substitutivos |
| scripts/test-v225-care-rhythm-avatar.cjs | teste de caminhada ambígua | teste de negação/terceiro e proveniência | manter ambas as assertivas e loaders |
| scripts/test-vault-ci360-m3-p3.cjs | consumer-projection Vital F2 | brain-provenance | unir dependências reais |
| scripts/test-vault-m98-reports-360.cjs | consumer-projection Vital F2 | provas Settings/escopo e exportação de proveniência | preservar todas as provas, não exportar IDs indevidos |
| vercel.json | bloqueios deploy Macro03 | bloqueios Org/Intelligence | união de todas as entradas false, incluir futura branch de laboratório; não deploy |

Autoridades não coincidentes no diff, mas semanticamente acopladas: Settings (lib/repositories/settings.ts, migration R19 20261130201000_intelligence_settings_preference_revision.sql) permanece única; não converter CAS de Settings em CAS HC nem criar fila/Brain paralelos. HC (healthConnect.ts, healthMeasurements.ts, registrosSaude.ts, healthCanonicalWrite.ts, review-authority.ts, canonical-write.ts, enfileirarOperacao.ts): revisão/preimagem imutável, CAS por fato, perda ACK/replay/tombstone, isolamento conta/pessoa e guardas produtivas nulas; não usar timestamp como preimagem clínica. Nutrição (consumer-projection, intelligence-evidence, pares exatos, histórico): não somar fatos ambíguos, desconhecido != zero, id/revisão/digest e cobertura.

Overlay histórico R16: comparar manifest.json de nove caminhos com a base integrada atual. Seis preimages divergentes exigem reconciliação semântica: lib/health-insights.ts, lib/health-intelligence/brain-provenance.ts, contextual-presentation.ts, contextual.ts, components/vault-intelligence/ContextualHealthIntelligence.tsx, lib/health-intelligence/medication-safety.ts. Duas preimages continuam iguais: brain-evidence-context.ts e context.ts; ainda revisar contratos dependentes. vital-nutrition-producer.ts ausente na base integrada. Não aplicar overlay cego. Proveniência atual integrada aceita V1 e allowlist de produtores, sem kind vital_meal; incorporar o contrato V2 de id/revision/digest do R16 ao mesmo registry, preservar V1/IDs históricos e limites de exportação, revalidar o produtor nutricional real sobre consumer-projection, nunca reinterpretar revisão histórica como atual. Sem outro Brain.

Gate futuro após autorização e reconciliação R27: merge somente em ambiente isolado, árvore identificada; conjunto cumulativo Org+Intelligence R19 + Macro03 incluindo Settings revision/CAS/ledger e migration-compatibility, HC SQL/Dexie/concorrência, nutricional V2 e relatórios, V63/V70/M64, host Macro02 e Chromium/Android lab, H01, zero hidden features. Provas independentes não são provas da união. Nenhuma alteração na candidata integrada ou Macro03.

### Rollback e disposição
Não remover fatos, fila, tombstones ou recibos. Em laboratório, se necessário, reverter seletivamente ad4d5c3 (7 paths) sobre o ancestral 33ad1432 em outra branch de auditoria, somente após inventário das intenções pendentes. Não resetar branch nem reverter dados produtivos. Reutilizar provas históricas apenas onde os caminhos/contratos permanecem idênticos; novo gate obrigatório pelo pull compartilhado alterado.
UNCHANGED_PENDING_PRIVACY_REVIEW. Capacidades continuam inertes até decisão independente. Sem homologação física, sem migração do schema real, sem conclusão R27. A tarefa R27 já existente (Automation_5665b26c08308191b75e5ac28b9a8db1), 21:05 BRT, foi atualizada só com o pin e Action novos, preservado horário e escopo, sem duplicar restauração. FREEZE MACRO03 INTERNAL ENGINEERING aceito pelo Guardian⁹. A R27 permanece tarefa única às 21:05 BRT, previsão de quota às 21:00 BRT; nenhuma recuperação antecipada ou duplicada; após disponibilidade, preservar bytes e hashes originais, reconciliar os 36 caminhos e 23 contratos reais e propor apenas requisitos legítimos ausentes. Não substituir a árvore congelada pelo snapshot antigo. Privacidade: UNCHANGED_PENDING_PRIVACY_REVIEW. Antes de qualquer promoção, aprovação independente de minimização/retenção/acesso/exclusão, validação de RLS/ACL/PostgREST no schema real isolado, homologação física e autorização Guardian. Não iniciar outro ciclo de código sem defeito comprovado ou requisito original identificado. HOLD MERGE/DEPLOY/PUBLICATION/PRODUCTION DDL/DML/MACRO03 ACTIVATION.


## 01/12/2026 — recuperação R27 e união cumulativa R19 (HOLD)

FREEZE da Macro03 ad4d5c3feecfbfdb3e2c6e68379c553ad5ce60ef / 1b1b766ab8eb8490801647af7470058b5d54056d, PR48, seis artefatos e main preservados. Não repetida certificação independente. R19 GOLD f82b21862da007e2b59846b0ea0779a8321bcdb8; publicação materializada 8d7f3b1ca5cb9479475b81768f942762028525f7 / 31e177d3dc567d28483cf577fad9dddef3376e2b, também preservada.

### R27 recuperação verificável
- Automation_5665b26c08308191b75e5ac28b9a8db1 terminou 30/11 21:07 BRT; sessão sbx_0yEAdHMZVKVnfrachg3baVz5HfvT parada por timeout. Leitura posterior HTTP410. Sem restauração concorrente. Uma nova sessão efêmera única, 1 vCPU, timeout 300s, rede deny-all, sem portas públicas, sbx_AjcoOzyT7ntYTFT9Kb1jG28tWDh7, restaurou o snapshot snap_E7T0cS0GdH2F4eHRmC8zD1KmBaNy e foi encerrada explicitamente. Metadata final created, 1539696958 bytes, expiração 08/12/2026 13:26:40.882 UTC. Nenhuma compra/upgrade autorizados; cobrança efetiva não certificada independentemente.
- ZIP original dentro do snapshot: 3957502 bytes SHA256 8eb5ba484a547aca71e15af18ca45094abbcebcf9881ac7b202af91e13356bd7, CRC íntegro; cópia exata no artifact 15318601719 (Action 46281961310, SHA256 505d1a5a1c0e362a66e1664e3520ceddf62647602efdcf77c5808eec3d8fa777). Patch histórico observado: 707172 bytes, SHA256 944d4c0d60d74b1b0d122cb48da73288b2015620abcbc3e9fcf9b020ddbf9b93. Recibo original MATERIALIZED_REAL_CODE_NOT_CERTIFIED, host 49c3aabde83bf0b2480a84bb5e967922e41975f2, candidata histórica 2614 arquivos/tree a46341f4b5b5a5e562dc52225ed82e4df195626a, 102 paths. V63 591/591 e TSC históricos; build web cancelado DNS, TACO pendente, PG17/Chromium/Android não rerun, intelligence by default não implementada. Não promover essa árvore antiga.
- Manifesto de 102 postimages calculado diretamente no snapshot: SHA256 d955e0580f8521955528b933e8ad8f37bee0907ec2db8361adf777b998548bfd. Reconstrução independente a partir do input original: 96 postimages diretas, seis transformações sobre host histórico. Todos os 102 arquivos coincidem em path, tamanho, SHA256, Git blob SHA1; manifesto integral coincide. ZIP recuperado 323415 bytes SHA256 d84eb34b3a4dfe73d3b998388e7a6cd203d242936e40ba6637bfac2c635e1733, CRC verificado. Arquivados na Biblioteca original macro03-R27-identical-original-input.zip (libfile_bd4e0057ff3c8191986bfce474a65639), macro03-r26-exact-byte-recovery-15318601719.zip (libfile_ac79aadf7878819193d24588e0c70fd9), macro03-R27-102-exact-source-bytes.zip (libfile_7b2bd6a153d48191a00d17992c4c26d1). Não equivale a exportar snapshot inteiro ou o patch/log original bruto.
- Manifests r27-recovered-paths-{1,2,3}.json, commit 4c6c4fc9091a50527ba704d25415fed80b152d94; r27-reconciliation-20261201.json em c3d1ef5f21e0a35bdc2fe6568870e1e5d076f570 compara cada blob com Macro03 e publicação R19: 75 idênticos, 27 existentes porém divergentes, zero caminhos ausentes. Os 27 requerem interpretação semântica, não presumir equivalência por nome. Nenhuma restauração cega. Relatórios R09/R10/R12/R13/R17 e matriz original mencionam a lacuna 36 paths/23 contratos, mas a enumeração específica não foi recuperada; 102 != 36/23. Não declarar fechamento da lacuna nem inventar requisitos ausentes.

### União concreta e provas
- Branch vault-lab/pre-integration-macro03-gold-20261201. Primeiro commit 1452a41a3120d1d8ff44be73f7936f52146089fe / b15bc7097b527b9213db7704c278e1abba91fa93; pais publicação 8d7f3b1 e Macro03 ad4d5c3. 129 mudanças exclusivas Macro03 preservadas por blob; 9 caminhos compartilhados reconciliados; união explícita dos bloqueios false no vercel.json, incluindo a nova branch, verificada antes de criar a ref. Não altera referências produtivas.
- CAS Settings e HC permanecem no processador/fila únicos, guardas independentes de escopo, ACK e pull transacional. Care Rhythm preserva semântica de sintomas e exclusão de caminhada ambígua. Tipos de fila aditivos. Loaders reais e assertivas de ambos os lados. R16 overlay não substituído sobre R19: allowlist V1, identificadores, fingerprints e contexto existentes preservados; V2 incorpora vital_meal id/revision/digest, cobertura e energia/macros/fibra, desconhecido != zero, sem retarget de referência histórica nem segundo Brain. contextual-presentation mantém identidade R19; consumidor histórico V1 tipado explicitamente como V1. Sem ampliação do escopo clínico.
- Action 46658166628 FAILURE: PG17 aprovado, job Settings falhou acesso ao fixture SQL no diretório temporário; job dirigido falhou TSC, demais contratos dirigidos passaram. Artefatos 15493990592, 15493626355, 15493986236. Não reclassificar. Corrigidos somente tipo de referências V1 em lib/health-insights.ts e lib/health-intelligence/brain-v52-context.ts e SQL fixture por stdin no workflow. Nenhuma redução de assertiva.
- Ponta corrigida afd2b925dde418b47490e355d23478bab254417d / bbfe2338e29f444b9b96c8065661190b4315ca58. Action 46658765946 SUCCESS terminal 3/3: TypeScript integral/dirigidos, Settings PG e HC PG17 (CAS, concorrência e atomicidade distinct). Artifact 15493582184 SHA256 c6326b8ff1e649f14a2dbc2128d70a53dc2d6fa04ca97a48cc747c78f0bdd7d4; 15493292499 SHA256 92754e82210d841d87da34430f1f3df43d800bd72291f2cc12555af1c4e75135; 15492782729 SHA256 ff355e6049d6079740bdc3e1b0805dcf8e7d8fc7a055bd746b2d6dd65b01d943. ZIP/CRC e pins confirmados, cópias na mesma pasta da Biblioteca, FAILURES=0, JOINT_PRODUCER_PASS, HC 11/11, Vital/Cloud/Dexie, Foundation, Settings, Organization, V224/V225, M98/M3P3, V151.
- Action cumulativa da união 46659411903 disparada pelo commit documental c3d1ef5f21e0a35bdc2fe6568870e1e5d076f570. Cinco jobs: gate host V63/V70/M64/Vital/Brain; Chromium Macro03; Macro02 real host; Android compilação laboratorial; R19 Organization/Intelligence Chromium, H01 e auth offline. Harness original recuperado com verificação de blobs e pin integrado. Não é repetição da engenharia independente. Resultado ainda não declarado terminal.

### Parecer técnico preliminar de privacidade (não aprovação)
UNCHANGED_PENDING_PRIVACY_REVIEW. lib/export.ts blob 4b0852b1a394b3f898a219dadb023328ef18edf0 idêntico na main, Macro03 e união. Três certified*Release retornam null; provar negativa em gate. Nenhum dado real utilizado. Dossiê e código de teste não contêm payload pessoal recuperado do snapshot.
| Área | Evidência disponível | Condição antes de autorizar |
|---|---|---|
| Minimização | review refs id/revision/digest e source identity/digest/aggregate; write_receipts conta/pessoa/op/fato/request_digest/revision/digest/live/review_digest; cadeia sem valores clínicos brutos no recibo | justificar cada campo, não adicionar tokens, Samsung raw, nome ou horários externos; validar logs/telemetria/exportações |
| Retenção | preservação de recibo/intenções para replay e auditoria; nenhuma política de prazo aprovada | definir finalidade, prazo, acesso do titular, descarte de intenções abandonadas e minimização adicional pelo parecer independente |
| Exclusão | FK conta/pessoa com CASCADE no schema privado e write_receipts vinculado a fact_versions | validar exclusão de pessoa/conta, limpeza local, backups e restore sem ressurreição; diferenciar tombstone e apagamento autorizado |
| Escopo | auth.uid(), ownership pessoa, CAS preimagem; vínculo/revision local; negativos cross-account e concorrência | provar troca de conta/pessoa/dispositivo, revogação durante operação, reconexão e dois dispositivos sintéticos/Android físico; não confiar em timestamp ou prova restaurada |
| RLS/ACL | PG lab: schema privado, worker NOLOGIN/NOBYPASSRLS, RLS habilitada, RPC autenticado, sem DML direto de anon/auth nos metadados | verificar ownership/SECURITY DEFINER/search_path/grants e políticas do schema real em clone descartável, acesso direto e negativo via PostgREST |
| Recibos pseudonimizados | digests não são anonimização; risco de correlação/inferência; replay valida operação e request_digest | revisão de ameaça, autorização de acesso e retenção; não exportar identificadores desnecessários; não confundir digest de observação com assinatura de fornecedor |
| PostgREST | PG17 e contratos R19 aprovados na união; provas HTTP históricas não são prova do schema atual | exposição efetiva, JWT/ACL/roles, erro HTTP/40001, ACK, isolamento e revogação em ambiente descartável |
| Recuperação | fila/recibo e CAS acoplados, replay sem fallback, pull protegido e guarda de restore | provar backup/restore e revogação real, não restaurar autorização/vínculo obsoleto; política de limpeza e conflito independente |

### Estratégia de promoção futura
A engenharia independente permanece congelada. Não considerar união definitiva enquanto lacuna original 36/23 e equivalência dos 27 divergentes não forem esclarecidas. Se requisito original ausente for comprovado, implementar seletivamente em laboratório com pre/postimage, não substituir candidata. Reancorar sobre main efetivamente publicada Org+Intelligence, recalcular 3-way por caminho/mode/blob, repetir somente gates necessários no novo pin e registrar autoridade/receipts. Preservar H01 e Macro02 Gen2, ordem Organization → Intelligence → Macro03 → PharmaLens. Privacidade independente, catálogo/curadoria, schema/HTTP descartável, QA física por engenharia (OWNER IS NOT QA) e GO explícito antes de qualquer promoção. HOLD MERGE/DEPLOY/PUBLICATION/PRODUCTION DDL/DML/ACTIVATION. ZERO LOST WORK / ZERO FALSE GREEN / ZERO FALSE COMPLETION.

### Refinamento da reconciliação de 102 caminhos
Árvore 106590fb0e8dc56a28f6b489b2180bdea7aece7d preserva 97/102 blobs R27. Dos 27 divergentes frente ao FREEZE: 22 eram idênticos nessa reancoragem e evoluíram na sequência de commits certificada (revisão histórica/plano, navegação, device binding, proteção de sobreposições, pares exatos, writer/ACK/recovery e loader real); cinco já divergem na reancoragem: VitalHub.tsx, medical-dossier-p3.ts, test-vault-ci360-m3-p3.cjs, vault-m2-test-alias-preload.cjs e vault-macro03-historical-alias-resolver.cjs. Nenhum path ausente. Não declarar equivalência integral dos cinco apenas pela ancestralidade. Comparação da união bbfe2338e29f444b9b96c8065661190b4315ca58: 102/102 presentes, 99 blobs iguais à Macro03 congelada, três reconciliados (lib/types.ts, scripts/test-vault-ci360-m3-p3.cjs, scripts/test-vault-m98-reports-360.cjs), todos cobertos pelo gate dirigido. Manifesto JSON ampliado com hashes das quatro árvores e classificação. A lacuna anterior a R01 não pode ser deduzida dessas contagens; continuar procurando manifesto/logs originais, sem fabricar lista.
