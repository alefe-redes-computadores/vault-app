# VAULT — MACRO02: Legacy físico 2247 — checkpoint bloqueado

Data: 2026-11-28. Estado: **BLOCKED / NÃO ATIVAR / NÃO DISTRIBUIR**. Este documento não é uma certificação de release.

## Identidades e escopo

- Base produtiva e física: `cb37d9926d982914c48f96a674e34bfe978c17b5` (build 2247).
- Primeiro checkpoint de produto: `1d5bbd6eece6997a7557771eadf5b44033ad69a9`, tree `2483550bde3a2b35486bd8cc2f1a889cd3485e63`.
- Checkpoint de produto com integração permanente dos contratos: `c67bddc8dfaf2b5f44ba1d4f914806f22b948614`, tree `b004fc8098754ad17fb8dfe2f34f682c0d765e8f`.
- Branch isolada: `vault-lab/macro02-legacy-2247-root-20261128`. O envelope acrescenta configuração de ignore de deployment e workflows de laboratório. **Não integrar o envelope.**
- 12 arquivos de implementação/teste inicial e 4 de integração de testes. Sem alteração SQL, Migration03, CAS R04, H01, Macro03, PharmaLens, Work ou autoridades Premium.
- Somente consultas agregadas de leitura em produção. Main reconfirmada na base física. Fence: legacy, geração 0, total 1; active_accounts 0; claims 0; receipts 0.

## Diagnóstico por categoria

A fixture sintética reproduz os 81 registros, todas as contagens por campo, 7 detached em cada lado e duas dependências documentais. Não é um dump nem uma inferência dos valores físicos. No cenário construído, 68 divergências representacionais deixam de bloquear; 13 divergências materiais permanecem (10 snapshots, 2 referências documentais, 1 marcador de dose).

| Categoria | Evidência do contrato real | Decisão |
|---|---|---|
| doseLogs.synced | enfileirarOperacao remove synced; finalizeQueueItem da versão física apaga fila e marca registro separadamente; interrupção intermediária possível; pull preserva synced=false. | Não inferir ACK de SELECT ou fila vazia. Finalizador Legacy novo exige read-back canônico, igualdade exata da fila e do postimage, escopo e transação Dexie da marca + remoção. Não repara retroativamente marcador órfão. |
| medicamentos.UNMAPPED | contratos metadata/compound já reconhecem cid_id e laboratorio_etiqueta como locais; este último é etiqueta visual declarada. | Somente etiqueta textual/ausente e cid_id redundante/ausente saem da comparação; backup preserva ambos. Pull preserva local-only dentro do mesmo id, conta e pessoa. Não sabemos os nomes efetivos das 11 ocorrências físicas. Campo desconhecido continua bloqueando. |
| medicamentos.catalog_snapshot | tipo Medicamento: verdade farmacêutica canônica sincronizada; persistMedicationCatalogSnapshot pode retornar por igualdade local; escritor anterior selecionava somente id. No banco: 14 medicamentos, 10 snapshot SQL NULL, 4 objetos. | Não ignorar, nem criar, nem reexecutar snapshot presumido. Escritor existente agora exige confirmação JSONB real e escopo. Coincidência de contagem não prova o conteúdo local. |
| medicamentos.data_receita / proxima_renovacao | escritor comum emite null para texto vazio, colunas date nullable. | Apenas texto vazio/null equivalentes para transporte; datas válidas diferentes bloqueiam. |
| medicamentos.estoque_horarios / historico_dosagens | escritor comum usa [] quando ausentes, histórico JSONB default []. | Comparação específica de ausência/array vazio. Arrays não vazios, ordem, valores e alterações clínicas preservados. |
| medicamentos.lembrete_receita_modo | escritor usa automatico quando ausente; schema não-null default automatico. | Somente default explícito do contrato. Modos distintos bloqueiam. |
| medicamentos.tratamento_ids | cache local não substitui relacionamento medicamento_tratamentos; autoridade independente M105. | Somente ausência local para vazio. Join não vazio ou conflito não descartado. |
| renovacoes.exige_nova_receita | escritor comum ??false; consumidores tratam como não informada como necessária; schema nullable. | Equivalência de transporte restrita; não modifica evidência de origem, true, datas ou prescrição. |
| renovacoes.a3_location_changes / retiradas.a3_location_changes | escritores ??[]; coluna JSONB não-null default []. Remoto: 42/42 renovações e 8/8 retiradas com []. | Ausência local/default vazio somente; histórico não vazio distinto permanece conflito. |
| renovacoes.document_id | FK remota e escopo comprovados: 14 vínculos, 0 alvo inexistente, 0 outra conta, 0 outra pessoa. Escritor anterior não selecionava document_id na confirmação. | Novo readback exige vínculo exato. Diagnóstico distingue alvo local/remote existente/ausente. Sem apagar, desvincular, fabricar ou inferir documento. Causa física ainda indeterminada. |
| retiradas.horario | SQL time sem fuso; UI/serializador minuto. | HH:MM versus HH:MM:00 e fração zero; segundos reais não truncados. |
| medicos.a1_identity_revision | schema bigint non-null default 0, writer ??0. | Ausência local -> 0; revisão não zero é evidência. |
| farmacias.is_sus | schema boolean non-null false, writer ??false. | Ausência local -> false; true diferente preservado. |
| tratamentos.observacoes | nullable, writer texto vazio -> null. | Somente texto vazio; texto não vazio distinto bloqueia. |
| DETACHED_RENEWAL | 7 referências históricas legítimas já tratadas pelo contrato original; dois lados eram reportados sem rótulo. | Preservar IDs, distinguir LOCAL/REMOTE; dependência indispensável continua bloqueando. |

## Proteções e limitações

- Projeção comparativa explícita; encoder NON_JSON, bytes exatos, hashes, recuperação add-only, claim/recibo/autorização mantidos. Não usa exclusão genérica. A fixture demonstra identidade exata do backup antes/depois.
- Diagnóstico minimizado: categorias, campos allowlisted, forma do valor e lado, sem IDs de registros, valores, nomes, conteúdo ou chaves arbitrárias. Mensagem compreensível e detalhes expansíveis/copiáveis. Não promete que o diagnóstico atual foi executado no aparelho.
- Cópia privada existente: sem sobrescrever ou criar sucessor automático, operação/epoch/completed preservados. Captura repetida antes de add e antes de aceitar cópia existente. Se bytes diferem, bloqueia. Uma preparação que falha no preflight antes de add não cria nova cópia; existência/validade de uma cópia física anterior não confirmada.
- Estratégia futura se houver necessidade demonstrada de imagem sucessora: confirmar Legacy sem epoch/claim; preservar original cifrado e operação; armazenar sucessor separadamente com identidade/hash próprios e referência explícita ao anterior; exigir revisão Guardian antes de vincular; nunca sobrescrever original ou vincular após freeze. **Não implementada** sem evidência de necessidade.
- Lacuna física: não há acesso ao IndexedDB real ou ao registro de ACK histórico. Contadores agregados não provam conteúdo, versão, provenance ou qual vínculo é correto. Convergência material segura ainda depende de evidência local minimizada ou prova canônica já existente. Não solicitar reinstalação, limpeza, exportação clínica ou QA repetitivo do proprietário.
- O novo teste do ACK usa doubles com rollback e host source; não confundir com prova de writer Legacy real em PG/Chromium. A fixture completa de 81 usa representação sintética, não a cadeia histórica de criação de todos os dados físicos.

## Evidência local e CI

- Sandbox Vercel: npm ci, TypeScript, V70 super, V70 final, M64 625, diff check passaram.
- 7/7 Legacy 2247, 27 contratos recuperação operacional, 11 preparação, 5 causa raiz, M75 passaram.
- Primeira coleta V63 588/591, três falhas de harness/registro; preservadas no diagnóstico. Correção: allowlist exata de módulo, host integration executa finalizador real com doubles de DB, novo teste registrado sem retirar os 562 históricos, Vital, Stability e 25 Macro02 existentes. Reexecuções dirigidas M66 49, Stability 173, host integration 15 passaram. Coleta cumulativa de 592 requer confirmação independente.
- Export Android sandbox falhou em fetch de Space Grotesk do Google Fonts; não classificar como sucesso. CI isolada repete export.
- GitHub Actions em checkout exato da tree de produto (workflows apenas no envelope):
  - cumulative 592 + export: https://github.com/alefe-redes-computadores/vault-app/actions/runs/46189569519
  - integrated browser, offline, two-device, PG17: https://github.com/alefe-redes-computadores/vault-app/actions/runs/46189574707
  - primeira recuperação real: https://github.com/alefe-redes-computadores/vault-app/actions/runs/46189579394 (falha do matcher: o erro correto foi MACRO02_PREFLIGHT_BLOCKED; teste esperava padrão inadequado)
  - recuperação real corrigida com asserção de mensagem exata e categoria material específica, preservação do hash original: https://github.com/alefe-redes-computadores/vault-app/actions/runs/46189780644
- CI recuperação real corrigida **SUCCESS** (job 141117703322): REAL_PG17_LEGACY_REPRESENTATION_AND_MATERIAL_BLOCKERS_PASS, LEGACY_PRIVATE_BACKUP_SEVEN_DETACHED_PERSISTENCE_PASS, NON_JSON_EXACT_ADD_ONLY_RECOVERY_PASS, REAL_CLIENT_HASH_RECEIPT_LOST_RESPONSE_IDEMPOTENCE_PASS, ACTUAL_RECEIPT_ACTIVATION_SEVEN_HISTORY_ROWS_PASS, todos 4 envelopes PG17, rollback/idempotência/concorrência e MACRO02_ACTIVE_COMPOUND_PG17_GATE_PASS. Fixture positiva real PG17 inclui representações específicas e três controles negativos materiais; não é reprodução de todos os escritores históricos físicos.
- CI browser **SUCCESS** (job 141117057371): UI_DEVICE_REAL_VERIFICATION_PASS, UI_OFFLINE_DOSE_NATIVE_INDEXEDDB_PASS, UI_OFFLINE_RELOAD_AND_HISTORY_PASS, UI_COLD_OFFLINE_PROFILE_AND_OUTBOX_PASS, UI_BACKUP_ACTIVE_RECEIPT_READ_PASS, UI_RECONNECT_EXACT_RETRY_NO_DUPLICATE_PASS, MACRO02_ACTIVE_PREMIUM_BROWSER_PG17_GATE_PASS, TWO_INDEPENDENT_PROFILES_VERIFIED_PASS, DEVICE_A_TO_B_REAL_PULL_PASS, DEVICE_B_TO_A_REAL_PULL_PASS, TWO_DEVICES_NO_DUPLICATE_STOCK_OR_HISTORY_PASS, INTEGRATED_RC=0 MULTIDEVICE_RC=0.
- Coleta cumulativa 592 e export Android ainda em progresso na última verificação; não registrar verde presumido.

## Decisão Guardian

**BLOCKED.** Não ativar nem congelar. Não distribuir APK. Confirmar resultados de CI, revisar o delta e reproduzir o writer Legacy em armazenamento/transportes reais. Não confundir a fixture de 81 divergências com causa física comprovada. Aprovação de release exige resolução/evidência dos conflitos materiais reais, segurança do backup anterior e homologação integral. Nenhuma alteração produtiva executada.
