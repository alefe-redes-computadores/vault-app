# Organization 360 — matriz residual independente (30/11/2026)

Base 568f9d9663dff2a2067dd795207f077ea8380360, árvore c93181620c31c04659ec8f31889f1471b462967c. Produto PR #45 draft: 7841e9d56c9aea9d1d53a322a6a6c361aa7e1a44, árvore 2d8b072c0f20ca0932489c10daf1499968e4f409, 13 commits / 38 arquivos. PR #46 lab only: a58f1c21d24071968f59abd70f4cbe03aa119b31, árvore cc17247ec39dafd455fbbf8d15b50e3246340812. Nenhum merge, release ou edição do produto.

## Evidência remota reconsultada

| Action | Conclusão global | Evidência / limite |
|---|---|---|
| 46448947486 | SUCCESS | Jobs functional, cumulative, geometry; logs fixam árvore da candidata. V63 593/593, falhas 0; V70 Super e Final OK. |
| 46459915784 | SUCCESS | FAB Hoje 390px/125%, Mais e filtro histórico conforme certificação residual anterior; logs fixam árvore. |
| 46461771628 | FAILURE | Brain 4 registros / 3 visíveis / relatedEntity=true; QuickDose 22 destinos PASS. Harness do diagnóstico falhou em strict mode por 2 summaries. |
| 46463018592 | FAILURE | Diagnóstico PASS (nestedInAdvanced, expanded). Silent React exit 0, autoridade simulada, automático sem chamada de toast, manual uma chamada. SOS CTA desabilitado no cenário de então; estoque escondido em details não aberto. |
| 46464126405 | SUCCESS | SOS integral: sosIdentity, explicitUnit, ctaReachable=true, submitted=false. Estoque: continuityPresent=true, equivalentZeroStockElsewhere=false. Job 142008020940. |

O harness closure.py usa categorias sintéticas estoque, receita, uso_sos, adesao e verifica três categorias visíveis, quatro registros persistidos e relação explícita. Não prova que todos os produtores/categorias estão cobertos. O harness closure2.py testa especificamente estoque zerado da mesma identidade entre Atenção, Brain e Continuidade; não prova deduplicação semântica geral ou de eventos distintos. Silent React prova componente real isolado com autoridade simulada, não comportamento físico Android nem recorrência global de alertas. A correção posterior do SOS prova CTA alcançável sem submissão. Os resultados vermelhos originais não são reclassificados.

## Manifesto de referências (metadados GitHub, não bytes baixados)

| ID | SHA-256 do ZIP declarado pelo GitHub | Expira UTC |
|---|---|---|
| 15395050213 | 41af42854e6061c245ad79034e5eeeee43fc6e87123863a00bb51e8dde4de2d8 | 2026-12-30 15:32:14 |
| 15394490093 | 467afbdbfb246e3aaa1711b9d6af3f5e1ea9c3583d92c9d49f90d90cfe98b26b | 2026-12-30 15:24:20 |
| 15392919444 | 968810930ce7f4d85b1c81f7c976fefd76469b49475c40539a13e1c11aa62226 | 2026-12-30 15:28:26 |
| 15398417208 | ab92b14af935e8e1cd9498e5c44bfa3e35c6105087775d0b64680681c7c33277 | 2026-12-30 16:19:53 |
| 15397924233 | 06faeb454e69a2386f23dc7418c70eb7b05e4781a76ced25784a3c6ead5bedaf | 2026-12-30 16:30:56 |
| 15399572530 | e814b579bd042f46e9792459a3d875c01d5b1feb0659166255be435cc90b6d1e | 2026-12-30 16:36:44 |
| 15400810994 | 5cce13077bb16a2a1e4a111c8154d88f77411b27b84ab4aa032ec4dc9904ade2 | 2026-12-30 16:42:25 |

Os hashes e prazos foram conferidos via listagem de artefatos dos runs; os bytes ZIP e manifestos internos não foram revalidados nesta recuperação. Resultados e harnesses preservados em commits e logs. Artefatos temporários não são armazenamento permanente.

## Prova independente do rollback seletivo

API Git Trees: lista recursiva sem truncamento das árvores base e candidata; 38 diferenças de caminho/blob/mode, igual à comparação GitHub. A árvore inversa criada com os blobs e modos originais nos 38 caminhos retornou exatamente `c93181620c31c04659ec8f31889f1471b462967c`, igual à base. Nenhum ref alterado. Prova independente por objetos Git, não reprodução do índice local declarado pelo Work. Preservar também rollback e logs originais se disponibilizados. Não executar rollback da main.

## Integração

Foundation independente da mesma main: sobreposição com Organization em app/inteligencia/alertas/page.tsx e vercel.json. Reconciliar a apresentação de Organization com a projeção e escopo da Foundation por delta semântico; preservar os filtros, retornos, ações, dedup por entidade/evidência e bloqueios de deploy. Certificar a árvore integrada separadamente. PR #45 continua HOLD produtivo; não confundir este documento com autorização de merge.
