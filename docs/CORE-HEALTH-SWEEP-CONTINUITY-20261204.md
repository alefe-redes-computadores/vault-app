# CORE Health & Zero Regression Sweep 360 GOLD — continuidade cumulativa

Guardian XII MASTER + proprietário — 04/12/2026. Engenharia em HOLD para merge/promoção enquanto jornadas obrigatórias não forem comprovadas. Não há novo cutover, alteração de autoridade clínica produtiva, integração de PharmaLens/Edge/Context ou mudança de Health Connect.

## Constituição cumulativa incorporada
- FREEZE DESIGN H01, componentes canônicos, largura, safe-area, rolagem, teclado, foco, filtros, ícones Lucide e cores semânticas. Sem redesign ou remoção de funções.
- ZERO TECHNICAL LEAKAGE: nomes/revisões de engenharia, payloads, IDs e exceções não pertencem à interface cotidiana; diagnóstico sanitizado separado.
- CORE INTEGRITY: autoridade Macro02 Gen2, idempotência, CAS, atomicidade, ACK, reconciliação, rascunhos, conta/pessoa, APK/PWA, fabricante por aquisição, unidades comprovadas, estoque e históricos.
- ONE BRAIN: sem fatos clínicos inferidos, aquisição por passagem de tempo, alerta duplicado, contexto temporário promovido indefinidamente, renovação sem necessidade ou vínculo por nome.
- Gates cumulativos: preservar assertivas fortes, executar comportamento real nas superfícies modificadas, consumidores indiretos, revalidar após integração; nunca contar testes ignorados como PASS.

## Pin de produto e laboratório
Main de referência confirmada: f5685e4999cecd8917e8c268e40d9b9c1c607e
Branch: vault/core-health-zero-regression-gold-20261204
Candidato testado pela Action 47351650047: 50cad5170b6ee17d6877f9e417486db9774f748b
Tree: fdc4fede27070e3989ac1a3a9ec3e039700ed4df
A documentação posterior não muda os arquivos de produto do pin.

B2372 anterior: Action 47343641470 sucesso em build, V63 estrito e identidade, Chromium R01–R06 ignorado. Promoção 47345767839 cancelada. Última release pública observada B2368. Homologação física B2372 não comprovada.

## Matriz cumulativa (não é certificação integral)
| Jornada | Classificação e correção | Evidência / lacuna |
|---|---|---|
| J01 | Fragilidade em confirmação de caixa após mudança de escopo/unidade; prova malformada; unidade ambígua. Conversor, validação SS7 e M128, fabricante/histórico preservados. | Testes ampliados; Chromium integral de compra/retirada e APK/PWA ainda não comprovados. |
| J02 | Projeção retroativa legada exige dimensões explicitamente compatíveis; aliases de embalagem discretos. | M62/SS7 ampliados; demais apresentações e consumidores de estimativa precisam auditoria. |
| J03 | Feedback da contagem física e preferências humanizado, escritor existente preservado. | PostgreSQL R7 e prova funcional de saldo ainda em execução. |
| J04 | HH:mm:ss e HH:mm resolvem mesmo slot; timestamps inválidos conflito; readback exige ID, escopo, instante, quantidade e unidade Premium. | M62 sintético; Chromium R01/R04 prévio parcial; jornada retroativa completa ainda não comprovada. |
| J05 | Resultado parcial sem falsa persistência ou recusa; orientação de saldo insuficiente preservada após regressão observada no Chromium. | Primeiro Chromium comprovou parte da jornada, falhou na orientação de saldo; correção testada na nova execução. |
| J06 | Auditoria de transportes iniciada; nenhum novo scheduler/infraestrutura. | Falhas antes/durante/depois de gravação em todos os ambientes ainda em aberto. |
| J07 | R5 rejeita ACK nulo, HTML, vazio, divergente; erro transportado sem payload. | Teste de adapter com doubles; rede real autenticada pendente. |
| J08 | R5 perda de ACK e mudança de conta não liberam intenção; retry do mesmo ID. | Teste de adapter com doubles; PostgreSQL R7 em execução. |
| J09 | APK/PWA: erros OAuth sem parâmetro contendo exceção. | Sincronização bidirecional autenticada não certificada; B2371 anterior falhou em homologações. |
| J10 | V310 histórico de backoff/fila preservado; não alterar fila produtiva. | Cold restart do candidato não comprovado. |
| J11 | Verificação de escopo do readback e receipt R5. | PostgreSQL isolado em execução, não confundir com RLS produtiva. |
| J12 | Fabricante por evento e histórico de embalagem preservados; nenhuma alteração em receitas/Brain. | Cobertura cumulativa anterior, consumidores indiretos restantes não comprovados. |
| J13 | Exceções humanizadas na revisão retroativa, Hoje, modal de pendências, SOS, QuickDose, login/callback, contagem e atualização de toast. Rótulo técnico M62 removido dos cabeçalhos afetados. | M128 ampliado, não afirmar zero leakage global. |
| J14 | Nenhum CSS, layout global ou navegação H01 modificado. | R05/R06 e hitboxes passaram no primeiro Chromium isolado; rodada integrada ainda em curso; emulador/teclado físico pendentes. |
| J15 | Revisão legada preserva fatos, sem conversão de unidade inferida; Gen2 e cutover não alterados. | M62, V63, PG R7; compatibilidade física pendente. |
| J16 | Inventário inicial de consumidores: Hoje, Home/PendingDosesModal, QuickDose, SOS, retroativa, Aquisições, Estoque, login, ToastProvider, sync R5. | Auditoria transversal das demais superfícies não concluída. |

## Evidências verificadas
- Action 47348267240, pin 9bc309efb51df7fb19f26402e2c0a460995edce9: V63/V70 593 contratos, zero falhas, TypeScript PASS. Não estender ao pin posterior.
- Action 47350951831, pin 9a3e0ae5a20f6526382b3f526478008c0bde72db: diff --check PASS; job PostgreSQL falhou por ausência de precondição CAS R04 no fixture; job Chromium passou R01/R04, modo adaptativo, autoridade real com portas sintéticas, R05/R06 e hitbox, mas falhou na orientação de saldo insuficiente do coletivo. Não contar o job como PASS. Cumulative job cancelado ao atualizar branch.
- Correção e55f0fa: mensagem específica de saldo insuficiente mantém orientação e não copia prefixo de exceção. Teste comportamental original preservado.
- Correção f858583: laboratório PostgreSQL reaplica fixture A0 e migrações R03/R04 originais, sem eliminar guard de hash, ACL ou escopo. Nenhuma migração produtiva alterada.
- Correção 50cad517: testes de feedback de insuficiência/unidade divergente.
- Nova Action 47351650047, pin 50cad517: observar resultado dos três jobs (cumulative, chromium, postgres); não presumir sucesso. Fixture é sintético e laboratório não utiliza prontuário real.

## Coordenação
Sobreposição observada com PharmaLens terminal 68153fd11fabfd3b842c4019563fe9c578ced3bc e F06 605ccd315d64241f02a36e7aff3cca16d8dc040a em lib/user-operation-feedback.ts; Context 6277912d6ca182cb2a3dfe3fc9172547aba66f39 em app/hoje/page.tsx. Edge d7b8322ddd68bf8c33130a237b6c48a5980ac55c sem sobreposição detectada. Reconciliar por função, não substituir arquivo completo; branches paralelas intactas.

## Próxima ação e rollback
Reconsultar Action e main, reparar apenas falhas comprovadas, obter evidências J01–J16, autenticadas e físicas conforme aplicabilidade. Sem merge/promoção antes dos gates. O branch isolado preserva o delta; main não recebeu a candidata. Rollback seletivo por commits, sem reset/force, sem reconstruir saldos, sem reverter B2372. A documentação de continuidade é registro parcial de execução, não certificado GOLD.

## Checkpoint posterior — resultados e anti-regressão
- Action 47351650047, pin 50cad5170b6ee17d6877f9e417486db9774f748b: PostgreSQL 17.6 PASS (autoridade Premium ativa no laboratório, quatro envelopes com commit/retry/receipt, rollback tardio, unquantified guard, changed replay e concorrência). Chromium J01/R02/R04 e coletivo PASS. J02-J05 falhou intermitentemente na troca rápida de horário: 10:002460 em vez de 24:60. Não classificar o job completo como PASS. Job cumulativo cancelado por nova revisão.
- bacd237: correção canônica HealthTimePicker; caret restaurado no commit React, não em frame tardio que sobrepõe seleção posterior. Sem alteração de geometria. 6b3f8a8: seis repetições reais da sequência, mesmas assertivas de horário inválido/válido.
- Action 47352172498, pin 6b3f8a8489b580514d80a87a27cb7aab6b89a9d6, tree dcdbdd8f275c57501f6e9a09df1daed03ea32f34: jobs Chromium e PostgreSQL SUCCESS; job cumulativo não completou antes da atualização posterior. Esta evidência não se estende automaticamente ao novo pin.
- 4edc780 e 36690bb: indicador e logs de sincronização sanitizados, sem alterar runtime, fila, backoff, códigos persistidos ou escrita clínica. 67811e3: testes de diagnóstico e proteção do contrato de retry.
- Pin atual de produto e testes: 67811e33018760cb72b027be927dc12102b60d4f.
- Tree: 75d7bd32328cca6c420a7db78df4c10e41abba61.
- Action 47352836399 em andamento na última consulta. Não declarar PASS antes do resultado.
- Main e release pública continuam f5685e4999cecd8917e8c268e40d9b9c1c607e / B2368. Promoção B2372 cancelada.
- J14: problema reproduzido de substituição de hora corrigido e testado no Chromium anterior. J13: indicador e logs corrigidos, revalidação pendente do pin atual.
- Auditoria ainda aberta: estimativa de estoque em consumidores legados (risco de projeção sem dimensão compatível), inventário completo de transportes e consumidores indiretos, recuperação offline e paridade autenticada APK/PWA, homologação física, publicação. Não expandir a Context 360 nem modificar dados clínicos produtivos.

### Manifesto de escopo no pin atual (GitHub compare main...branch)
- .github/workflows/core-health-sweep-lab.yml: +131/-0
- app/auth/callback/page.tsx: +3/-2
- app/hoje/page.tsx: +8/-7
- app/login/page.tsx: +9/-6
- app/saude/medicamentos/revisao-retroativa/page.tsx: +10/-9
- app/saude/renovacao/nova/page.tsx: +2/-2
- components/PendingDosesModal.tsx: +13/-12
- components/SyncStatusIndicator.tsx: +1/-1
- components/ToastProvider.tsx: +3/-0
- components/hoje/AdministrationStockSetup.tsx: +8/-7
- components/saude/DormantRetroBatchReviewPage.tsx: +12/-9
- components/saude/HealthTimePicker.tsx: +8/-3
- components/saude/QuickDoseModal.tsx: +5/-7
- components/saude/SOSDoseModal.tsx: +3/-2
- docs/CORE-HEALTH-SWEEP-CONTINUITY-20261204.md: +53/-0
- hooks/useSyncQueue.ts: +6/-5
- lib/health-supply/package-evidence-ss7.ts: +4/-3
- lib/hooks/useAuthDeepLink.ts: +8/-7
- lib/sync/macro02-atomic.ts: +7/-4
- lib/today/retro-batch-review.ts: +61/-14
- lib/user-operation-feedback.ts: +91/-14
- scripts/macro02-activation-lab/run-active-r7-pg.sh: +5/-0
- scripts/test-one-vault-j01-chromium.cjs: +2/-2
- scripts/test-one-vault-j02-j05-chromium.cjs: +1/-1
- scripts/test-vault-m128-manufacturer-edit.cjs: +65/-0
- scripts/test-vault-m62-retro-batch.cjs: +26/-1
- scripts/test-vault-macro02-atomic-transport.cjs: +8/-3
- scripts/test-vault-supply-shield-ss7.cjs: +7/-0

Rollback: branch isolada; main não recebeu alterações. Preservar checkpoint e evidências; antes de eventual integração, elaborar rollback seletivo a partir do delta final e validar em laboratório. Nenhum APK novo foi gerado pelo workflow de auditoria.


## Continuidade terminal Guardian XII — 04/12/2026
Main verificada f5685e4999cecd8917e8c268e40d9b9c1c607e; sem merge ou alteração clínica produtiva.
- 67811e3 / Action 47352836399: PG, Chromium, TS passaram; cumulativo rejeitou 12 verificações STB QuickDose por import novo ausente no harness. 89f14e227f611c6332ddd37e6ece93f5e8c97de2 carregou módulo real, sem stub ou relaxamento. Action 47356643013: três jobs SUCCESS, V63 593 contratos, STB 174 verificações, TS.
- 2f0634019e0473a27ee5231eb5d922853c7447c5 / Action 47357558554: três jobs SUCCESS. Calculadora em edição não repõe saldo na montagem: aplicação explícita, preserva quantidade/unidade ausentes, impede relabel automático de estoque por apresentação. Projeções de estoque/SS7 compartilham autoridade dimensional; capacidade de frasco não prova volume restante. Chromium 37 gotas preservadas até aplicação explícita de 400; entrada inválida não sobrescreve; sem escrita direta de BD.
- 3b6fbb49241dc2d4042ec5afaa22f3ca2ee6c11c: deadline de rede de 30 s em RPCs atômica R5, metadados R5 e composta R6, via AbortSignal. Não interrompe transação local, altera backoff ou interpreta timeout como rollback. ACK ausente/malformado mantém intenção exata. Teste SDK Supabase HTTP loopback adicionado: 204, HTML, vazio, JSON inválido, HTTP 401/403/404/409/429/500/502/503, socket interrompido e ACK perdido após commit simulado. Diagnóstico/recuperação sanitizados. Action 47358844354: Chromium/PG SUCCESS; cumulativo cancelado, não PASS integral.
- 85aefa08433b1c5335605bd510baddf44a87e3eb: HH:mm:ss e HH:mm deduplicados; horário não vazio inválido impede estimativa. Calculadora desabilitada quando controle de estoque desligado. Teste de cold restart Chromium perfil persistente em disco. Action 47359558130 cancelada.
- ad9f16dc3fb44414742fb5772fbb093673a2adae: MedicationStockOverview separa unidade de dose da unidade de saldo; teste real 2×30 com confirmação explícita e troca de medicamento. 4106b74 corrigiu variável duplicada do harness; 47360095010 falhou no seletor do cabeçalho com seta decorativa; 7f695b3 corrigiu seletor sem enfraquecer assertivas.
- Pin do produto: 7f695b386e0248000d0b21d1bc28c84604341d02, tree 3e99c989db68d6cd5e96a3dc8dba432f3e62f981. Main...pin ahead 47, behind 0, 42 arquivos; sem migração, layout global, cutover ou versão publicada alterada.
- Action 47360620829: Chromium SUCCESS, artifact 15855022195; PostgreSQL SUCCESS, artifact 15854791009. Cumulativo em execução nesta observação. Chromium: CORE_J02_J03_CALCULATOR_CHROMIUM_PASS, CORE_J01_J16_STOCK_CONSUMERS_PASS, CORE_J10_COLD_BROWSER_PASS (processo fechado e relançado, IndexedDB, fato/saldo/outbox preservados, duplicidade recusada), R02 SOS/QuickDose 8→6, coletivo/adaptativo, R05/R06, hitboxes H01. Portas remotas sintéticas. PG17: Premium ativa em laboratório, quatro envelopes commit/retry/receipt, rollback, idempotência, concorrência.
- Lab adicional vault-lab/core-health-android-runtime-20261204, commit e9d314d886878768affdc64d985df47384ff2c99, tree bf2e156c61cc526ac71895a5aee849193dba4d4a, Action 47361032731: runtime Android e web do pin 7f695b3, URL .invalid, credencial fictícia, sem segredos produtivos, sem deploy Vercel, sem chave estável. APK debug descartável, emulador KVM, boot, feedback offline, geometria, reinício; web estático genuíno separado. Em execução. Não é assinatura oficial, autenticação clínica ou dispositivo físico.

### Matriz atualizada — evidências delimitadas, não certificado integral
| J | Evidência | Residual |
|---|---|---|
| J01 | Chromium 2×30, confirmação e troca de escopo; PG aquisição commit/retry/receipt; M128 | compra/retirada autenticada integral APK/PWA, fabricante/histórico |
| J02 | conversão explícita, frasco sem inferência, SS7 compartilhado, calculadora real | apresentações em cliente autenticado |
| J03 | saldo não sobrescrito, contagem humanizada, PG ajuste atômico | contagem física autenticada |
| J04 | instante/slot/unidade/identidade, fatos Chromium e SOS | retroativa autenticada integral |
| J05 | Chromium coletivo/adaptativo, exceção, insuficiência, recibos duráveis | falha parcial remota em clientes autenticados |
| J06 | deadline RPC, teste SDK loopback acrescentado | cumulativo atual e falha real remota |
| J07 | ACK exato/rejeição inválida; HTTP loopback acrescentado | cumulativo e servidor autenticado |
| J08 | PG17 commit/retry/receipt, rollback, concorrência; SDK replay | cumulativo e perda real de ACK autenticada |
| J09 | callback/login sanitizados; histórico B2371 autenticação e convergência reversa, não transferível | paridade bidirecional autenticada final |
| J10 | Chromium novo processo, IndexedDB persistente, fato/saldo/outbox idênticos, duplicidade recusada | restart APK autenticado com fila |
| J11 | PG17 escopo/CAS/atomicidade/concorrência, readback | escopo/RLS em backend autenticado de homologação |
| J12 | M128/SS7 fabricante por aquisição, embalagem/histórico | histórico/receita/Brain autenticados integralmente |
| J13 | feedback canônico doses, aquisição, contagem, login, diagnóstico, recuperação, toast, sync | demais superfícies autenticadas; sem alegação zero leakage global |
| J14 | cursor e 6 repetições, hitboxes H01, R05/R06, sem CSS global | teclado/gestos/safe-area físicos; emulador em curso |
| J15 | conversões legadas sem inferência; fixture A0/Gen2 preservados | compatibilidade física e autenticada |
| J16 | estoque/detalhes/edição/calculadora, SS7, renovação, Hoje/Home/PendingDoses, retroativa, QuickDose/SOS, contagem, auth, diagnóstico/recuperação, sync atômica/metadados/composta, toast; Chromium consumidores de estoque | demais jornadas transversais autenticadas |

### Restrições verificadas e promoção
- B2371 47342143008: autenticação/convergência reversa históricas, F06 falhou por feedback técnico offline. 47342137103: preparação Premium histórica, FENCE aguardando operador expirou, limpeza registrada. Não repetir ativação clínica produtiva. Vault Labs oferece apenas vault-edge-lab, reservado Edge; não sobrescrever. Dispositivo físico não conectado. Sem serviço pago.
- B2372 47343641470: build/identidade/V63 SUCCESS; artefatos 15847806262 (APK), 15848005996 (identidade), 15847098391 (V63) não expirados na verificação. Chromium residual não executado nessa Action. Promoção 47345767839 cancelada sem jobs. Outra Action oficial 47354170021 pending, sem jobs/deployments/approvals disponíveis na API, mesmo SHA main, vínculo ao build original não confirmado. Não duplicar ou contornar environment vault-android-release. Conector tem rerun de jobs falhos, não workflow_dispatch; nenhum job de promoção disponível para rerun. Última release B2368.
- Sem merge, promoção, alteração clínica produtiva ou modificação PharmaLens/Edge/Context. Rollback por reversão seletiva da candidata, nunca reset de main, reconstrução de saldos ou reversão B2372.
- Decisões de implementação: 30 segundos para rede; confirmação explícita de conversão em edição; separar dose de saldo; APK de lab descartável sem assinatura release. Não contar execução cancelada, ignorada ou pendente como sucesso.

### Fechamento dos gates de produto no pin 7f695b3
- Action 47360620829: cumulative, chromium e postgres SUCCESS. V63/V70 canônico PASS; 593/593 contratos, zero falhas, STB 174/174, TypeScript; transporte atômico 19 verificações, incluindo SDK Supabase real por HTTP loopback e perda de ACK/replay exato. VITAL directed 84, cloud 53, IndexedDB 6, todos sem falhas. O pin de produto não mudou após estes resultados (commits apenas documentais neste branch).
- Lab 47361032731: web export estático PASS (157 páginas, 159 HTML, sem artefatos de servidor); boot e feedback humanizado observados. Job web FAILURE no seletor genérico role=alert, que colidiu com anunciador Next.js; não computar como PASS. Native ainda em execução na consulta. Corrigido apenas o harness (alerta escopado ao formulário e encerramento de drivers), branch lab 5717d2d66175c9d343e472066581da5d331996ec, Action 47362029997 pending, mesma fonte 7f695b3. Não alterar produto nem repetir seus gates por essa correção.


## Adendo P4 — Route & Boot Integrity + APK FIRST (Guardian XII)
- Autoridade: Guardian XII + proprietário, 04/12/2026. A B2374 revelou divergência /onboarding vs /onboarding/ no Providers, idêntico entre main, CORE e PharmaLens. Não modificar branches paralelas; prioridade Android, sem depender de novo deployment Vercel.
- Causa reproduzida pela homologação PharmaLens: rota estática Android com barra final não reconhecida pelas comparações rígidas do guard e do render; página preta ao entrar em nova conta.
- 2b2cc0dc3609129d28af367bb388d94f3020e12b: normalização por normalizeIa20Route (autoridade existente), exceções públicas exatas login/callback, onboarding exige owner gate, não monta conteúdo protegido anônimo, callback não é interrompido pelo redirect de onboarding, estado de transição visível e erro humanizado. Sem alteração da autenticação, schema ou identidade Android.
- bc7a175a834e8cdc2277084253c8881547e403a7: pull de persons é crítico para boot: erro HTTP, exceção na persistência, corpo inválido e registro de outra conta não comprovam ausência de titular. Não cria primeiro perfil offline sem confirmação de leitura remota. Contas com titular local continuam utilizáveis offline.
- 1052156b454cd9d5e1c628d8fa830aa83afcb97e / tree d2772d08463d5ab4d3893202d536d8c90d3ceb5b: exige observação Dexie do mesmo titular após conclusão do pull; zero obsoleto pré-pull não pode autorizar onboarding no segundo aparelho. Remove alegação genérica de rascunho preservado no erro de onboarding. Contratos IA20 ampliados (rotas públicas exatas, variantes, owner, pull crítico, pós-pull). Sem reestruturação de auth.
- Action 47368200941, pin bc7a175: export web real 157 páginas/159 HTML, 1132 arquivos, zero artefatos de servidor, Chromium do produto CORE_P4_WEB_PASS, artifact 15857242963. Native cancelado por pin posterior; não conta como PASS. Backend HTTP sintético, não GoTrue real.
- Pin atual produto 1052156b454cd9d5e1c628d8fa830aa83afcb97e; Action cumulativa 47368895532, PG SUCCESS na consulta, Chromium/cumulativo em curso. Não estender certificação de bc7 ao pin posterior sem resultado.
- Lab P4 vault-lab/core-p4-route-boot-20261204, commit 133becc991fbf11dc92e4479087760460a89d882 / tree 62e73d692952397e2102ff0ad79ed8d86babd6ec, Action 47369035762. Reutiliza export estático real, Android debug emulado, Chromium/CDP e endpoints HTTP sintéticos; testa login/onboarding/recuperação com e sem slash, falha/JSON nulo/conta alheia, retry, criação local, titular existente, callback, restart e segundo cliente sem navegar indevidamente a onboarding. Não altera a assinatura, dados produtivos, Vercel ou Edge. Aguardar resultado efetivo dos jobs, não declarar conclusão antecipada.
- Certificação independente de RPC autenticada 47366209767 SUCCESS: PostgREST + PG17 descartáveis, JWT assinado, token inválido/expirado, escopo, commit real, resposta lenta e deadline de 30s, perda de recibo depois do commit real, leitura por outro cliente e replay exato sem crédito duplicado. Auth getUser/onAuthStateChange são portas simuladas, não login completo GoTrue ou APK/PWA. Primeira 47365840179 apresentava green indevido do harness sem recibo; rejeitada. Nova Action exige recibo JSON e marcador de postimage PG.
- Reconciliação PharmaLens → CORE 47366348451 SUCCESS, pins PharmaLens 68153fd11fabfd3b842c4019563fe9c578ced3bc e CORE 7f695b386e0248000d0b21d1bc28c84604341d02. Conflito único em lib/user-operation-feedback.ts resolvido preservando sanitização CORE e M02_R5_DEVICE_REVIEW_REQUIRED; validações F06/M128/M141/Attribute R2/TypeScript. Não é merge produtivo; P4 posterior deve ser reconciliado no pin definitivo.
- B2372 preservada; promoção 47354170021 pending sem jobs nem approval disponível na API; não duplicar. Main f5685e4999cecd8917e8c268e40d9b9c1c607e; última release pública B2368 na consulta. Sem novo APK oficial, sem merge. Quota Vercel informada pelo proprietário não é veto autônomo ao APK; confirmar backend obrigatório, paridade estática, integração e gates antes de build assinado oficial. QA física e autenticada final permanecem distintos do lab.


## APK FIRST — Complemento terminal Guardian XII
- Pin CORE 1052156b454cd9d5e1c628d8fa830aa83afcb97e, tree d2772d08463d5ab4d3893202d536d8c90d3ceb5b. Action 47368895532 SUCCESS nos três jobs; V63 593/593, STB 174/174, TypeScript, Chromium e PG17. Artifact gate 15857214130.
- Action 47369035762: web SUCCESS (CORE_P4_WEB_PASS; export real 157 páginas, 159 HTML, 1132 arquivos; artifact 15859088839). Native FAILURE. APK debug compilado (Gradle BUILD SUCCESSFUL), instalado (adb Success), emulador inicializado e CDP conectado ao WebView. Timeout 60000ms no locator input[type=email], linha 71, durante a primeira sequência anônima /login, /login/, /onboarding, /onboarding/, /recuperacao, /recuperacao/ — antes de login, criação de titular ou escrita clínica. O log não identifica qual variante falhou. Artifact 15859148529 tem 308 bytes e apenas arquivo de identidade; faltam URL efetiva, resposta HTML, screenshot e console WebView. Causa nativa INDETERMINADA, não PASS, não atribuir automaticamente ao harness nem diagnosticar nova regressão clínica. Android export usa trailingSlash=true; web estático usa false; o harness força page.goto de ambas as variantes e homologação histórica usava alternativas /index.html. Possível diferença de resolução da rota pelo servidor de assets/driver, não comprovada. Nenhuma mudança adicional nos guards sem reprodução.
- Action 47369696791 SUCCESS (CORE_PHARMALENS_REHEARSAL_PASS), tree real 2f20ef12969b2e8bb7a32dfaba4f2f1fc9a23905, artifact 15859540567. Reconciliação: PharmaLens 68153fd11fabfd3b842c4019563fe9c578ced3bc primeiro e CORE P4 1052156b454cd9d5e1c628d8fa830aa83afcb97e segundo; apenas 3 blobs combinados: edição, detalhes e feedback. F06, M128, M141, Attribute R2, IA20, contratos de exportação estática e TS aprovados. Não integrar Context ou Edge.
- Materializada a árvore ensaiada exata em commit de dois pais fb203db5748f965fc72f5cd378ebe878b4cad182 (sem merge em main), para homologação física integrada. Main...produto: 63 commits ahead/0 behind, 80 arquivos, nenhuma alteração de schema/migração, package-lock, dependências nativas, contratos de RPC novos ou cutover; PharmaLens usa tabelas de catálogo existentes com seleção adicional de colunas, disponibilidade remota final ainda exige homologação. 
- Branch de APK privado vault-lab/core-pharmalens-terminal-apk-20261204: fb34a2c7387ab331ab8c116f5a78b7512869cfe5 / tree 11803d2de92b87dbc1b5187505e63837602ff3eb. Únicas diferenças vs produto: workflow de build Android, contrato M67 com allowlist EXATA e vercel.json com deployment disabled. Reutiliza procedimento de assinatura estável já usado pela PharmaLens B2374, sem enfraquecer gate nem manipular segredos. Nome de workflow distinto do produtivo, contents:read, sem release/promote, identidade e certificado exigidos, reserva B2374 e VersionCode monotônico. Action 47372107962, run_number 2376 (B2376 candidata privada), inicialmente em andamento. Não instalar até sucesso, conferir identidade/assinatura/sha256 do artefato.
- Homologação física equivalente: APK privado estável assinado, atualizar instalação existente sem limpar dados; com conta sintética separada verificar entrada/novo titular, fechamento/reabertura, login de titular já existente em segundo cliente limpo sem criar duplicata e confirmação remota. Reutilizar sessão de QA PharmaLens quando autorizada; não exigir proprietário executar matriz inteira ou usar prontuário pessoal. Registrar resultado por SHA, versão e ambiente. Se timeout reproduzir tela preta, coletar rota (sem parâmetros sensíveis), screenshot sanitizado e logs WebView antes de corrigir. Não declarar publicação com APK privado.
- Rollback antes de main: preservar B2372/B2374 e manter branch de laboratório isolada; não resetar dados, não downgrade Android sobre dados reais, não revogar autoridade. Após aprovação física/autenticada, verificar main/branches novamente e integrar somente tree de produto (não workflow/teste M67 adaptados para laboratório), executar gate oficial e promover pelos mecanismos existentes. Promoção antiga 47354170021 continua pending sem jobs; não duplicar nem contornar.
