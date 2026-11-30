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
Action 46495937865: pin exato a1705eeb / bb842663. Chromium e host Macro02 PASS já observados; host cumulativo e Android ainda sem resultado terminal no momento desta anotação. Consultar jobs reais antes de fechar. Não inferir verde. Reusar protocolo físico do relatório Guardian8, QA pela engenharia em contas sintéticas, não proprietário: 2 contas/2 pessoas/2 dispositivos, vínculo/permissões/conta externa, relógios/fuso, replay/perda ACK, teclado/IME/insets 320–430 e fontes, OCR/GTIN, restore e isolamento. Nenhuma homologação física executada.

## Disposição
HOLD MERGE / DEPLOY / PUBLICATION / DDL / DML / ATIVAÇÃO / APROVAÇÃO AUTOMÁTICA. Não declarar fechamento integral nem candidata final de release: existem lacunas internas de integração HC, R27, privacy review e homologação física, além da reconciliação na árvore final. Preservar candidata certificada e provas. ZERO FALSE GREEN / ZERO FALSE COMPLETION / ZERO LOST WORK.
