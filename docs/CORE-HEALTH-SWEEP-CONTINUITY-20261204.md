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
