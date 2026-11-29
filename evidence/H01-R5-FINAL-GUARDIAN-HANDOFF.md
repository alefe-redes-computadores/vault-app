# H01 R5 — handoff definitivo para Guardian (2026-11-29)

**LAB PASS — HOLD merge, distribuição e FREEZE até parecer independente e coordenação Macro02.**

## Identidade
- Main/base conferida: c515dfc18a40a28770181b658d0579bfe308bc92 / tree 6e682bcc5264d0d6acbb51c82b8155052e65f013.
- H01 PR #15, commit fa5deed39c258394a70296c99b09c67bead1b483 / tree 283006e41785ac5ed4ec9bcf7610137e68d4fc10.
- R5 anterior afcc09b15a16215da63a805d7dbf07663b51915b / cbf1de8c2bc199364ad3af70779391cc31518e42. Apenas script QA reparado, produto idêntico. Red original 46217997067 e preflight red 46220031647 preservados.
- [Action final 46220156853](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46220156853), job 141212806654 SUCCESS. Preflight py_compile=0, autenticação dos gates reaproveitados=SUCCESS. Sem nova execução de engenharia ou testes nesta entrega.

## Evidência original autenticada
[Artefato 15293392779](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46220156853/artifacts/15293392779), 27.762.723 bytes, SHA256 bb3bacc43be4777496933532f3cfbb759da2945516c1d865f31a966da9748349. SHA e tree internos conferidos; 510/510 hashes do manifesto verificados.
- POLISH RESULT PASS 32 0: 25 fixtures × 32 células, 800 observações, zero falhas.
- PHYSICAL PRIOR COMPARISON PASS 576 0: zero erros; maior crescimento de Compactos ordinários 0px; largura de tarja e dimensões CTA dentro das tolerâncias originais.
- Cumulativo 13/13, V63 591/591, design 32/32 e R4 histórico 32/32 reaproveitados da Action 46217997067 por identidade dos blobs e hashes, não declarados novas execuções. Resultado vermelho original preservado.
- Compactos: escala normal 200/200 linha única; escala 125% 190/200 linha única, 10 quebras necessárias conforme gate. Conforto 400/400 linha única. Chevron visível 800/800; clipping/overflow detectados 0. B e B2 32/32 cada, proveniência official nas fixtures.
- Baseline dose/estoque Compactos 0px; baselines rótulos e valores Conforto 0px. Distância estoque/nota: 1px em 368 observações. Glifo–ícone 2–4px; desvio máximo centro longitudinal conjunto 0,25px; transversal glifos 0,953125px.
- 80 capturas reais de cards no Chromium, sem sobreposição do cabeçalho na área capturada. São registros sintéticos, não dados do proprietário nem homologação física. Capturas originais em polish/ no ZIP. Exemplos em 390-legacy-1-compact/comfort por sufixos -normal.png, -taken.png, -low.png, -drops_period.png, -drops_sos.png, -drops_unknown.png, -b1.png, -b2.png; -review.png exibe Notificação A. Montagens de oito cards por modo entregues na conversa, sem alteração dos pixels dos cards, apenas organização e títulos.
- SHA256 montagens: Compactos 5d477b5ce404b4b2c68ffca569f2244441c3b59f06f9a130ee87f98b21aa5217; Conforto 336041ebb0315ba0b396c0c7ea5b6ae050af0901a0f00a8554250cf88c465bf4. Binários das montagens não estão na branch, fontes originais no artefato sujeito à retenção até 2026-12-29.

## Manifesto SHA256 (paths internos)
```
00da860702709d215d1050c4c6851bcc44c869425e297b8215cf61b9b7d0989d  polish/measurements.json
cce75041407900017bd73a3c42c92c8322cf0c8180a9c728b6bf0cb7e75f9534  physical-no-regression.json
8aae19a9df5760b8a14edbd921a6c3acca57fbe6f858182b20f3d1cfb2045c6e  SHA256SUMS
733f7f6d558f8b84dce0d229049bd7f3f8a3a3a24b813e38c454e28938456cd8  reused-gates.json
d8be28da44a37ef258ee8c5061b4b15e00c3887b33f02dc22b4d2e7ec8c232e7  preflight.tsv
1c2afdbdf74aabf975d978065371accd9b457e887c1b63b777c8e0e4e9bff11e  consolidated.patch
78f93e1e6dc9b50335cc01f788fcdc8a7dc5ae90fcddd2987bea711ac70b2c8a  selective-rollback.patch
aabc56a76a4627f9b33e6025da270b4078800a6bbc6fc36717dad06592b5988b  status.tsv
```

## Integração coordenada — proposta, não certificação
PR #17 Macro02 R8: 21513940b22b082c85ccc717e611cffb5474eb37 / ec97f163500d10de75a3d34840d4169bc84ed902. PRs #15 e #17 draft; mesma base. H01 11 commits/4 arquivos, Macro02 8 commits/36 arquivos, zero atrás e zero paths comuns. API reporta #15 mergeable=true, mergeable_state=unstable; #17 mergeable=true, clean. Não equivale à autorização de merge.
Árvore proposta e verificada recursivamente por path, modo, tipo e SHA: e4bcf0aa824b7a62fbe276c4c1f4607de45d62c2. Exatamente 40 arquivos alterados vs base, zero divergências da união, sem workflows/envelopes de laboratório ou vercel.json. Construída como objeto Git sem commit/ref/merge; pode ser reconstruída por base Macro02 tree + quatro blobs H01 abaixo:
- app/globals.css: 9b2a198f7855d21e8854e6f3d6a00c25ab1e1234
- app/saude/medicamentos/page.tsx: e22295be8fde4f919b1f95157f1e41b46f79844b
- components/saude/MedicationOperationalStrip.tsx: 55ece5f3a707e95279a9d3daee39e834164e2689
- scripts/h01-recovery/qa_h01_final_polish.py: 7c588fa1a1a2859f69fda527812279a7fbe61f0e
Todos mode 100644. Árvore inclui migration R8 20261129020000_vault_macro02_legacy_evidence_r8.sql da Macro02; não aplicada nem autorizada por esta entrega. Premium HOLD. Nenhuma alteração de dados.
Após parecer Guardian, reconferir refs/proteções, preservar ambas as ancestralidades em candidata isolada, comparar tree proposta e certificar somente integração necessária (não presumir que gates separados certificam a combinação). SQL exige GO explícito aplicável e condições da PR #17. Merge/publicação/APK após gates e coordenação, FREEZE após homologação física. Nenhum merge, build, deploy ou SQL nesta retomada.
