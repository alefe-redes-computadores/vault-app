# GUARDIAN — Experience GOLD V09 R6 — handoff imutável de candidata
**HOLD merge/publicação.** Candidata `f0f3de8fc803115d60a76aba80f6a9320c3ac982`; árvore `b6c7b35190ac14456d39f58a9de845ed2fe91a45`; base `af673351fe57b0a7413182da3ad0e794a14f5949`; [PR #22](https://github.com/alefe-redes-computadores/vault-app/pull/22). 26 commits à frente, 0 atrás; 95 arquivos. Este branch documental não integra a PR, não altera Stability nem autoriza release.

## Causa e prova
[Action original](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46294788309) e [artefato](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46294788309/artifacts/15323319865) mostraram Central de Alertas carregada, contexto sintético concreto, M01 aprovado; falha foi a expectativa global de “Navegação principal” em rota que já a excluía na main. Central dispõe de Voltar contextual. Não houve falha de hydration/page error observada. Déficit real distinto: links prioritário e fallback da Home não explicitavam a origem. Commit `2ecd5c58cc48e6c6fb480e962095c25eac50bd36` usa withReturnTarget e testa URL/retorno, sem barra redundante. Commit R6 refina exclusivamente apresentação de contagens/janelas e contratos. R5 e R6 validaram navegação real. Falha de Mais no adicional R6: locator interno em seção intencionalmente recolhida; reteste abre Atualizações via índice e disclosure interno, verifica visibilidade e separação. Não houve alteração de produto para esta correção de laboratório.

## Certificação da árvore R6
- [Action cumulativa 46315555002](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46315555002): 4/4 jobs success, V63 593/593, M64 697/697, V70 Super/Final, TS, gates direcionados, export web/Android e Capacitor Sync. Web sha256 777af6cab7cc49f5659731c08983e7a0374e6b3435c6cd2bee9f7e14014d19bf; Android 65d4266add0224ff2c31e91dd6d440ac4e1e4732dfeff97e8de2cbdf8c2dbd72.
- [Action Chromium 46315586731](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46315586731): 3/3 larguras, 22 destinos FAB, M01/E10 PASS, nenhum page error, QuickDose viewport reduzida, revisão, retorno Home. [Artefato 15332111652](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46315586731/artifacts/15332111652): 42 PNG + JSON; sha256 5ac40ed2823145ae31538d681ebdc9a68fa1b5b2529c333a662019e7c384df74.
- [Ampliado 46316027512](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46316027512): 16/16 Hoje e 2/2 escopo; Mais FAIL por seção recolhida. [Artefato](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46316027512/artifacts/15332340223). [Reteste 46316661776](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46316661776) SUCCESS 19/19 (16 Hoje, Mais, 2 escopo); script revisado em 15b42329766b6cc7cd08e340b26983571779e60b. Candidato permanece exato.
- Provas anteriores: [Gold residual](https://github.com/alefe-redes-computadores/vault-app/tree/d687ab9b85e96ef64de8175008586c40c2045b39/docs/experience-360-gold/gold-residual), [integração](https://github.com/alefe-redes-computadores/vault-app/tree/8d2b2ca28404101a864c943080a2a41ca60f204d/docs/experience-360-gold/final-integration). Em f6ba: batch local, readback IndexedDB, estoque misto, ignoradas, futuro, SOS retro, aba Próximas, offline cache, tema, export JSON. Não confundir com reexecução no R6 nem confirmação cloud.

## Matriz integral
| ID | Escopo | Evidência | Limite |
|---|---|---|---|
| E01 | Autoridade P0 | Hook checking, retry, corrida/owner e HOLD confirmado; teste direcionado R6 PASS | Reprodução física específica do falso bloqueio anterior não certificada. |
| E02 | Projeção canônica | experience-day-summary: doses, SOS, ignoradas, conflito, vazio, histórico/futuro; SSR e gate R6 PASS | Não é certificação de sincronização produtiva. |
| E03 | Hoje 5 áreas | 16/16 Chromium R6 expandido: Doses, Agenda, Cuidado, Diário, Brain; Legacy/Premium, 320/360/390/430, 100/125%; foco e memória | Matriz ampliada global tem falha de Mais separada. |
| E04 | Contexto/episódios | Projeção por escopo; ligação somente por IDs compartilhados; transições explícitas; dois casos pessoa/data PASS no R6 | Todos os casos clínicos reais não exercitados. |
| E05 | Home essencial | Chromium R6 320/390/430: rotina, modo essencial, alerta ativo e acesso; capturas | Conceito esquemático, não igualdade pixel a pixel. |
| E06 | Mais inventário | 7 áreas e saída; quatro pesquisas/foco passaram antes da falha em Updates | Reteste 46316661776 PASS: quatro buscas/foco, acesso real a Atualizações separada e cauda responsiva; native pendente. |
| E07 | Pós-transição | Diagnóstico protegido em ferramentas avançadas; guarda owner; recovery legítima mantida; gates R6 | Sem sessão produtiva real neste laboratório. |
| E08 | Safe area | Export Android, sync, edge-to-edge, bridge; viewport reduzida QuickDose; 16 casos Hoje | Insets/teclado nativos e gestos físicos ainda não certificados. |
| E09 | FAB | 22 destinos, agrupamento e acesso em Chromium R6 3 larguras | Não é teste de todas as permissões nativas. |
| E10 | Brain | Prioridade ativa, entidade concreta baseada na evidência, dossiê exato, retorno Home; E10 PASS 3/3 | Não inferir informação clínica ausente. |
| E11 | Estoque duplicado | Deduplicação na apresentação, teste org R6 PASS | Sem novo motor de estoque. |
| E12 | Hoje/atraso | Projeção e timeline separam pendência do dia e vencida; gate R6 PASS | Sem certificar dados reais. |
| E13 | Continuidade | return_to canônico, navegação e memória de expansão em R6; offline e readback no histórico f6ba | Offline/write real e reabertura nativa não reexecutados no R6. |
| E14 | Essencial/Completa | Chromium R6 3/3 e retorno mantém modo completo | Sem nova autoridade de preferência. |
| E15 | Revisão | Modal contextual e contagens R6; batch e readback no f6ba | Confirmação local histórica não é confirmação cloud. |
| E16 | QuickDose | R6 quantidade/unidade, CTA e viewport curto 3/3 | Teclado físico não certificado. |
| E17 | Microcopy | Janela de 1 dia, pluralização, entidade, timestamp de análise e distinção declarada/documentada; gate R6 | Não inventar períodos nem números. |
| V09 M01 | Histórico medicamentos | 3/3 Chromium R6, busca, agrupamento exclusivo ativos, 2 itens reais da fixture, detalhe e paginação contratual | Reconciliar com lifecycle MED360 sem segunda solução. |

## Comparação conceitual
Referências originais: 03-EXPERIENCE-GOLD.pdf e 09-VIDEO-E-CONCEITOS.pdf, pp.3–7 (Biblioteca do projeto). Correspondência de hierarquia e comportamento, não pixel a pixel. Home: rotina acionável, alerta prioritário imediatamente abaixo (esquema pode antecipar alerta), organização não duplicada; Hoje: cinco áreas na ordem aprovada, recolhíveis e recuperáveis; Brain: títulos contextualizados sem fabricar fatos, dossiê acessível; QuickDose: quantidade/unidade/CTA; Mais: índice, grupos, busca/foco, Atualizações independente; medicamentos: duas vistas explícitas e detalhe. Capturas R6 reais de fixture: 320/390/430-essential.png, -complete.png, -e10-priority.png, -e10-dossier.png, -e10-return.png, -quick-short.png, -m01-history.png e -m01-detail.png. H01 R5 é referência congelada, não reprovado por defeito novo: histórico registra 16 ocorrências idênticas na comparação main/candidata; não é aprovação absoluta da matriz física.

## Reconciliação — PR #27 Stability
SHA inspecionado `261fff9122abee63f005455d66086bf609ae4b81`, base idêntica, 22 à frente/0 atrás. Sete paths comuns:
- `app/saude/medicamentos/page.tsx`
- `components/saude/MedicationFilterBar.tsx`
- `lib/health-intelligence/medication-list-presentation.ts`
- `scripts/test-ux-p6-clinical-experience.cjs`
- `scripts/test-v197-medication-treatment-details.cjs`
- `scripts/test-v334-visible-filters-hierarchy.cjs`
- `scripts/test-vault-m64-premium-performance.cjs`
Stability é dona de lifecycle, filtros, drawer/lista e H01: preservar medicationLifecycle360, medicationHistoryMatch360 e isHistoricalMedicationFilter360, incluindo prazos decorridos/desfechos/descontinuados. Não portar a segunda classificação Experience. Incorporar o comportamento de histórico progressivo, busca integral, ausência de agrupamento duplicado e vazio correto como contrato equivalente da implementação Stability. Nos três testes compartilhados de UX/hierarquia, reconciliar expectativas com o código efetivo, sem suprimir asserções. M64: hunks distintos (regulatório vs acessibilidade de contagens); preservar ambos. Ajustar consumidores dos helpers de Experience nos testes residual-organization, M77–M79, M148, M149 e P9 para testar a API conciliada. Não executar merge/cherry-pick de arquivos inteiros nem escolher ours/theirs. Guardian define ordem. Revalidar árvore integrada inteira V63/M64/V70/TS/exports, Chromium, H01 e nativo, mantendo bloqueios.

## Diff e rollback
[Diff integral](https://github.com/alefe-redes-computadores/vault-app/compare/af673351fe57b0a7413182da3ad0e794a14f5949...f0f3de8fc803115d60a76aba80f6a9320c3ac982); [delta desta retomada](https://github.com/alefe-redes-computadores/vault-app/compare/017606da282e7791b438f2fbe9c743dd16eb5b44...f0f3de8fc803115d60a76aba80f6a9320c3ac982). Manifesto JSON registra todos os caminhos e 26 commits. Se reversão apenas do delta final for autorizada, criar branch a partir da candidata e reverter em ordem inversa R6 e 2ecd, sem reset/force e sem afetar Stability. Para integração parcial, desfazer hunks por responsabilidade; não reverter indiscriminadamente histórico clínico ou commits compartilhados. R5 e R4 permanecem acessíveis por SHA. Não há mudança em lib/repositories, lib/sync, lib/dose-premium, supabase, Android nativo ou workflows na candidata. Vercel deploymentEnabled false na branch #22.

## Condições objetivas ainda abertas
1. Reteste ampliado concluído: SUCCESS 19/19, sem mudança de produto. Artefato 15331844994, sha256 51e459f0517d946e3986c5f37838a8b928ebd55cb598c61723e5865314505e1b. Preservar também a execução vermelha original.
2. Homologação física Android (gestos, insets, teclado, lifecycle, falso bloqueio na sessão real) e sincronização real: export/Capacitor e loopback não bastam. Não transferir QA ao proprietário como substituto da engenharia.
3. Reconciliação Stability e recertificação da árvore resultante somente na ordem autorizada. Guardian mantém HOLD.

## Fechamento do reteste ampliado
[Action 46316661776](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46316661776) SUCCESS 19/19; [artefato 15331844994](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46316661776/artifacts/15331844994). Checkout detached e asserção da árvore R6 exata antes de build; 16 combinações Hoje, quatro buscas/foco em Mais e abertura de Atualizações independente por controle real, rolagem/sem overflow horizontal, duas pessoas/datas. Não houve alteração do candidato, apenas do harness. Fonte 125% a 320px apresenta quebras de linhas densas, sem falha funcional detectada; não equiparar a homologação estética ou física. Web build desta execução sha256 64ccc9e5ef2a5fec9299efa80482eb17a8538761fbb2d24aec00eca87e5434af.
