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
