# CORE HEALTH & ZERO REGRESSION SWEEP 360 GOLD — fechamento interno e handoff
Guardian XII MASTER + proprietário — 04/12/2026.

## Autoridade e limites
CORE: auditoria e proteção cumulativa encerradas no escopo verificável, sem novo defeito de produto comprovado nesta sucessão. Não equivale a certificado integral da próxima release. PharmaLens é responsável exclusiva por UX01–UX07, F06/F08/F09, Premium autenticado, gates finais, merge e publicação. Context/Edge excluídos. Nenhum novo cutover, alteração de dados pessoais, deploy, build Android ou merge autorizado por este checkpoint. Branch documental isolada; não mesclar vercel.json de laboratório.

## Identidade e fontes
- Main observada f5685e4999cecd8917e8c268e40d9b9b9c1c607e.
- CORE P4 1052156b454cd9d5e1c628d8fa830aa83afcb97e / tree d2772d08463d5ab4d3893202d536d8c90d3ceb5b; checkpoint anterior 9054e24844cc25c3551e498396ce389b834e6eea.
- B2375 produto 9f0842580c1d2dab3e6bfe5b178d9f732873e470, tree informado pelo Guardian 2f20ef12969b2e8bb7a32dfaba4f2f1fc9a23905; build 0e2b4ee26e25e46f0f7f9adea3871d9f1aaa5459; Action 47371783924, artifact APK 15861150474, V63 15861460228, identidade 15861080499. Build e gate confirmados via logs. 593 contratos, STB 174/174. Apenas workflow Android, M67 laboratorial e vercel.json diferem do produto.
- B2376 produto fb203db5748f965fc72f5cd378ebe878b4cad182; build fb34a2c7387ab331ab8c116f5a78b7512869cfe5; Action 47372107962. V63 artifact 15861270652: 593/593, STB 174/174, transporte 19, extensão R06 PASS. Não confundir homologação B2375 com instalação física B2376.
- Ensaio 47369696791, artifact 15859540567: tree.txt = 2f20ef12969b2e8bb7a32dfaba4f2f1fc9a23905, marker CORE_PHARMALENS_REHEARSAL_PASS, F06/M128/M141/Attribute R2/IA20/static-offline/TS. Os dois commits integrados são irmãos, não ancestrais entre si. Comparações contra CORE P4: somente três arquivos CORE modificados na integração, blobs iguais nos dois irmãos: detalhes f805fd3bc3f6964c175300438316985f2dc4abd0, edição 51465d3901095403ba3218c694e0ffc5917b2cf1, feedback ac02793a599a202cbb1eaa0888ebbc1eff5561d7. Revisão das diferenças: escopo de usuário/pessoa/medicamento e epoch da seleção; mensagens adicionais explícitas, sem remoção das CORE. Igualdade de toda a árvore B2375/B2376 é identidade informada pelo Guardian, não derivada de compare de commits divergentes.
- 47368895532 CORE P4: cumulative, chromium e postgres SUCCESS. 47360620829: todos SUCCESS. 47366209767: jwt-rpc SUCCESS (PostgREST/PG17 isolados, JWT assinado, token inválido/expirado, conta alheia, RLS, perda de ACK após commit, replay e postimage PG). 47362029997: web/native SUCCESS no pin anterior, pre-auth/local-only. 47369035762: web SUCCESS, native FAILURE por timeout antes do login. Não apagar essa falha histórica. B2375 física aprovada com ressalvas pelo proprietário/Guardian: boot, onboarding/titular, autenticação, persistência, Android/Web, edição reversa, isolamento visual entre pessoas, PharmaLens. Não repetir jornadas demonstradas, nem transferir automaticamente resultados de outra árvore.

## Matriz J01–J16 — evidência e limite
| J | Proteção comprovada | Limite residual de evidência |
|---|---|---|
| J01 | Chromium real 2×30, confirmação de embalagem, troca de escopo; M128; PG aquisição/retirada e recibos | compra/retirada completa em cliente autenticado Premium não demonstrada pela homologação genérica |
| J02 | conversão explícita, SS7, unidade de saldo distinta da dose, calculadora 37 gotas preservadas antes da aplicação | apresentações e líquidos em cliente autenticado não documentados individualmente |
| J03 | Chromium calculadora/contagem; saldo não sobrescrito, ciclo preservado; PG ajuste, M141 | contagem autenticada no aparelho não demonstrada individualmente |
| J04 | horário/slot/unidade explícitos; revisão individual, SOS/QuickDose 8→6; retroativa 14 fatos e recibos em Chromium | retroativa ponta a ponta autenticada não demonstrada individualmente |
| J05 | coletivo/adaptativo, sem seleção implícita, insuficiência, falha parcial e recibos duráveis | falha parcial em backend autenticado da candidata final não demonstrada |
| J06 | deadline e SDK HTTP loopback; JWT/PostgREST real com resposta lenta/commit | F06 offline no cliente final, a cargo PharmaLens |
| J07 | rejeita ACK vazio/HTML/nulo/divergente; recibo exato PG e replay | não inferir execução produtiva pelo laboratório |
| J08 | PG17 rollback, concorrência, CAS, idempotência; ACK perdido depois de commit real, leitura independente/replay | F09 reconciliação final a cargo PharmaLens |
| J09 | B2375 física: Android/Web e edição reversa; P4 e exportação estática | preservar nas mudanças finais, não repetir matriz indiscriminadamente |
| J10 | Chromium cold process, IndexedDB, fato/saldo/outbox imutáveis, duplicidade recusada; persistência B2375 comunicada | reinício com fila clínica pendente na candidata final não demonstrado explicitamente |
| J11 | PG17 e JWT escopo/RLS, conta alheia rejeitada; isolamento visual B2375 entre pessoas | F08 técnico entre contas na candidata final a cargo PharmaLens |
| J12 | M128 118 verificações, M126/M129, SS7, M141, V63: fabricante por aquisição, histórico, receitas/renovação e Brain | jornada autenticada completa de histórico/receita/Brain não documentada |
| J13 | feedback canônico em Hoje, retroativa, SOS/QuickDose, contagem, login, toast e sync, erros sanitizados; reconciliação F06 de laboratório | UX01–UX07/F06 final delegados; não afirmar zero leakage global |
| J14 | Chromium seis substituições de hora, H01 hitboxes, R05/R06; M48/M49/M50, M141, V334 e STB (parte estática/doubles) | IME, gestos, rolagem e safe-area reais não individualizados na homologação B2375 |
| J15 | Gen2, ciclo, unidades legadas, RLS/ACL, escritor único, restore, recibos e autorização; PG17/V63 | compatibilidade Premium efetiva na candidata final a cargo PharmaLens, sem cutover novo |
| J16 | inventário de consumidores em continuidade P4; Chromium real de estoque, Hoje, doses, relatórios e consumidores transversais selecionados; V63 | não extrapolar para todas as superfícies autenticadas sem prova |
Não há novo defeito CORE comprovado nesta revisão de evidências. Linhas com limites não são novos bugs nem aprovação irrestrita. Não se exige nova homologação de tudo: aproveitar os dados finais PharmaLens quando disponíveis; se uma garantia obrigatória continuar sem evidência, testar exclusivamente essa garantia com dados sintéticos e mecanismo autorizado.

## CUMULATIVE QUALITY & ANTI-REGRESSION — checklist permanente
Reutilizar gates já existentes, sem segundo pipeline. A presença de teste estrutural não substitui execução comportamental onde necessária:
- [ ] Feedback: lib/user-operation-feedback.ts, M128 e F06 existentes; rejeitar códigos internos, erro bruto, sucesso sem recibo e falsa falha em commit incerto. Testar atraso/perda de ACK sem descarte de intenção.
- [ ] Formulários: STB quick-dose draft, M128, VITAL draft, R04 cancel/back; mudança transitória de escopo preserva rascunho e bloqueia salvar, mudança real isola. Não prometer rascunho se não comprovado.
- [ ] Movimentações: test-vault-macro02-atomic-transport.cjs (19), canonical-writer, compound-r6, stock-cycle, stock-chain-recovery, restore-staging, operational-recovery, STB; PG R7 e JWT isolados. CAS, idempotência, rollback tardio, ordem, unidade, conta/pessoa, recibo exato, um único escritor; jamais reenviar com novo ID para resolver ACK perdido.
- [ ] Unidades: M128/M141/SS7/M62, Chromium J01/J02; não inferir saldo pelo volume de frasco, nem converter sem evidência vinculada ao ciclo/produto/pessoa. Preservar histórico de fabricante por evento.
- [ ] Boot/plataformas: IA20 P1, static-offline guard obrigatório R06, export Android/Web, P4; rotas normalizadas, lookup de titular crítico, observação pós-pull; não interpretar falha como conta vazia.
- [ ] Navegação: V334, M48/M49/M50, M120, IA20, STB e testes Chromium R05/R06; filtros, posição, retorno, foco, tecla, safe-area e hitboxes. Quando UI afetada, testar toque/teclado/reabertura na superfície real; não restaurar redundância visual para satisfazer assertiva antiga.
- [ ] Integração: V63/V70 estrito com collect-all, Stability, TS, diff --check, testes comportamentais existentes J01/J02–J05/R06 e PG conforme delta. Nada cancelado, ignorado ou parcial conta como PASS integral; identificar pin e ambiente.
Os contratos acima já integram o V63 ou o workflow CORE existente. Nenhum novo teste foi introduzido sem lacuna reproduzida. A lista é regra de preservação para integração futura, não lista de testes executados nesta sucessão. Chromium/PG são gates complementares, não substituir por grep ou unitários.

## Compatibilidade futura Context 360 (não integrar agora)
Context pin observado 7daacbbac27ea21162e7f79dc73511066cb49da3, 35 commits à frente da mesma main, sem merge. Interseção main→CORE P4 e main→Context: 5 arquivos; main→integrada e main→Context: 7. Blobs e conteúdo inspecionados. Não substituir por lado inteiro:
1. components/Providers.tsx — manter normalizeIa20Route, isVaultAuthEntryRoute, confirmedOwnerLookup e observação Dexie pós-pull; combinar apenas readiness dos reconciliadores Context. Context não contém integralmente os guards P4.
2. hooks/useSyncQueue.ts — preservar sanitização CORE, escopo, backoff persistente, seleção de transporte R5/R6, finalize com ACK; acrescentar receipt de home_context_preferences sem interferir em operações clínicas.
3. app/hoje/page.tsx — preservar operationFeedback, revisão e autoridade de dose/saldo; Context é consumidor/projeção, não novo escritor.
4. app/saude/medicamentos/detalhes/page.tsx — manter escopo autenticado da PharmaLens, MedicationStockOverview e conversões CORE; incorporar continuidade documental por ID.
5. app/saude/medicamentos/page.tsx — manter isolamento, filtros/sessão/posição e classificação PharmaLens; Context não substitui estado canônico.
6. app/saude/renovacao/nova/page.tsx — preservar feedback CORE e validade canônica; combinar origem explícita de documento/renovação Context sem aquisição por tempo.
7. lib/repositories/medicamentos.ts — preservar autoridade R5/R6, CAS, escopo, ciclo e catálogo por ID; Context sem escritor concorrente.
Aquisições/retiradas Context possuem mudanças em app/saude/retiradas/nova/page.tsx e lib/repositories/retiradas.ts sem interseção direta com o delta integrado observado; isso não prova ausência de regressão indireta. Reexecutar J01 e guard de aquisição/retirada quando houver integração. Migrações candidatas Context não integram o CORE.
Sem merge de ensaio Context nesta sucessão; compatibilidade preparada por inventário e invariantes, não certificada runtime.

## Handoff e rollback
Aprovação física B2375 mantém autoridade do Guardian. PharmaLens reúne os resíduos UX/F06/F08/F09/Premium e publica se gates finais passarem. CORE entrega evidências, sem outro release. Preservar checkpoint 9054e248 e pin 1052156; integração homologada 9f084258 e ensaiada fb203db5. Rollback seletivo por função/commit, sem reset ou force, sem reconstruir saldo, sem downgrade clínico, sem reverter dados do usuário. A branch documental é apenas arquivo de continuidade; não mesclar seu vercel.json. Não foi feita nova intervenção de produto, execução de testes ou deployment neste fechamento; foram consultados logs, artefatos, comparações e fontes existentes.
