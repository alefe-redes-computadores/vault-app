# Medication Experience 360 — checkpoint R4 / HOLD

Este documento registra continuidade de uma única cirurgia, não uma aprovação GOLD.
Base auditada: af673351fe57b0a7413182da3ad0e794a14f5949.
Candidata: d555675cb8bf2aa0e796311ad11ebf47ef1104b4
Tree: bdce225fb90f7dc347afca09dee55ae921ab9901.
Branch: stability/medication-experience-360-20261129. PR de produto: #27 (draft).
Experience 360: #22, checkpoint cdb85ceab42fdee9c67b72fba91a1e8fb3804feb. Comparação contra base retornou interseção vazia dos caminhos. Revalidar no fechamento, pois a outra frente pode avançar.
HOLD merge, banco, publicação e Android. Nenhum writer, schema, CSS global, autoridade Macro02, catálogo produtivo ou FAB modificado.

## Evidências
R3 SHA 72630d45d7a938db08b748527f0e6f4f9352f98b; tree b10d981cd9890209a7969f8db66e070024091cdd.
Run 46284633132: geometry 141414355314 SUCCESS; 800/800 observações, design 32/32, comparação anterior 576/576, R4 histórico 32/32. Cumulative 141414355715 FAILURE. TSC, Capacitor export, Android estático, M136, residual, V70 super/final, Macro02, FAB, 18 contratos MED360 PASS. M64 loader preexistente, h01-h04 e V63 (593 executados; sete scripts falhos) RED.
Artefato Chromium 15319407899 sha256 7de2b048325327dbd541a038107f883a7eaaae2814e726a61d96da56a3d1c287.
Artefato cumulativo 15320086814 sha256 b79031a7b486bef0ee1c94de3836f3ee091d1c51ad3017b780c9718ee298b9af.
Manifestos internos conferidos. Artefatos contêm diff, rollback seletivo, capturas, medições e status da árvore R3. Resultados RED R1 e R2 preservados.
R4 run 46285912312, lab PR #26; geometry 141418380739 e cumulative 141418380996 em execução no checkpoint. Não transferir PASS R3 à árvore R4. Verificar conclusão, candidate.txt, status.tsv, SHA256SUMS, screenshots, diff/rollback e logs antes de declarar verde.

## Escopo entregue em código e limites
M01: projeção de ciclo de vida sobre curso/decisão existentes, separa futuro, prazo decorrido, desfecho relatado e descontinuação. Filtros e CTA ordinário. Não prova todos os fluxos de geração/escrita/sync/offline.
M02–03: reutilização de política de monitoramento e estoque SOS, preservação de saldo negativo, contexto na gaveta, limpeza parcial. Não há compromisso de que todo rodapé tenha sido delegado.
M04–06: classe documentada da referência separada de aplicabilidade e declaração pessoal, fonte e pendência sem promoção de autoridade. Cadeia de consumidores completa e diagnóstico dos medicamentos físicos ainda não certificados; não inventar lacunas de catálogo.
M07–08: cinco áreas da gaveta, foco, contraste, contexto e detalhes de ciclo/estoque/evidência; ampliação sem remover navegação existente. Matriz dirigida R4 ainda pendente.
M09: todas as apresentações disponíveis no snapshot da referência agrupadas por atributos estruturados, sem inferir equivalência, quantidade ou abrangência do catálogo.
M10: seleção por assunto da bula oficial, mantendo a exigência de identidade exata e a vigência. Não atribuir orientação de produto a substância ou cadastro incompatível. Escopo parcial por substância ainda depende da autoridade/documentação existente.
M11–12: quebra de texto, hash íntegro selecionável e concentração visual na gaveta; normalização/overflow transversal não integralmente certificados.
M13: processos/ciclos/pendências e históricos de documentos/retiradas sem limites artificiais, sem alteração do motor. Fluxos completos de fornecimento ainda não certificados.

## Próximos critérios de fechamento
1. Inspecionar run R4, corrigir falhas reais sem enfraquecer assertivas; preservar logs RED.
2. Completar M01–13 faltantes e testes de ciclo, atributos, consumidores, fornecimento, escrita/sync/offline e troca de pessoa; reconciliar dependências com Guardian, sem tocar autoridades compartilhadas.
3. Reexecutar gates cumulativos, Chromium real, export web/Android na árvore exata; só utilizar PostgreSQL de laboratório se necessário, nunca produção.
4. Comparar main, Experience 360 e blob allowlist novamente. Não rebase/force/reset destrutivo; manter checkpoints e rollback seletivo. Auditoria Guardian e homologação física antes de liberação.

Vercel Sandbox retornou HTTP 402 por limite Hobby (retorno informado para 01/12 UTC). GitHub Actions serviu de alternativa autorizada. Sem alteração de cobrança.
