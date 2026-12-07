# ONE VAULT — fechamento visual e autoridade (Guardian 10)

Base conferida: 5a12a0b146c5f32e260402927385bae783646185.
Código candidato: 5034d46773dd0052142a3ab150f4b69a1b520454; árvore 08a0a1cd9e4ca48678566a70f7f471da1cba0fdf.
Main preservada: dcbfc0aa8c9a4eecc72da9d57b22071535b2da89 (B2254).
Estado: HOLD MERGE / PROMOTION. Sem APK novo comprovado até esta evidência.

## Referências e comparação
Caderno VAULT-ONE-VAULT-CADERNO-VISUAL.pdf (15 páginas, 14 pranchas) e 16 imagens conceituais originais abertas no ambiente da sessão. A capa não é uma tela. Conceitos são referências de hierarquia e identidade; números, pessoas, horários e nomes ilustrativos não devem ser materializados como fatos. A comparação abaixo é de componentes reais em Chromium 390x844 com IndexedDB sintético, não captura de produção nem homologação física.

| Prancha | Verificação e decisão |
|---|---|
| 2 — Minha Saúde | Hub real, um único painel Sua rotina e acesso permanente ao Vital; mantida a ordenação de prioridade da projeção clínica; não inventar categorias vazias. |
| 3 — Sua rotina | Quatro filtros, quatro grupos e contagens; página de cinco itens; busca por navegação real e retorno contextual. |
| 4 — Resumo Vital | Treino, refeições, hidratação e sessões semanais calculadas. Lembretes compactos antes das ações; zero registrado diferente de sem dados. |
| 5 — Treinos | Próximo treino quando existe, CTA primário, planejamento secundário, histórico e check-in independente. Captura vazia não comprova aparência de todos os dados reais. |
| 6 — Nutrição | Diário e CTA de refeição; acompanhamento diário distinto; plano e indicadores expansíveis. |
| 7 — Configurações | Engrenagem selecionada, abas desmarcadas, lembretes, locais, catálogo de exercícios, alimentos, medidas, fontes, backup e sincronização. Nenhuma fonte presumida. |
| 8 — Registro treino | Modalidade por ícone, data/hora validadas, ficha/local relacionais, ações fixas com safe-area. Mantidas opções reais de rascunho, planejamento e sessão realizada. |
| 9 — Cronômetro | Iniciar/pausar/retomar/encerrar; separação entre duração manual e relógio; estado real persistido. |
| 10 — Local de treino | Busca no catálogo do usuário e cadastro vinculado por ID; não inferir localização ou categoria por texto. |
| 11 — Refeição | Tipo, data, hora, itens e porções declaradas; botão salvar fixo; alimento ligado por ID e sem inferência nutricional. |
| 12 — Alimentos | Busca, favoritos/todos, cadastro, escolha manual. A categoria e porção padrão ilustradas não foram inventadas no modelo F1: porção/unidade pertencem ao item efetivo. F2 e Health Connect continuam HOLD. |
| 13 — Validação | Campo obrigatório do catálogo com erro localizado, formulário preservado e erro de gravação visível no rodapé. |
| 14 — Mais | Busca real de MoreSectionIndex, recurso localizado no DOM, grupo expandido; nenhuma voz simulada; página de produção não reescrita. |
| 15 — H01 | Identidade, tokens, alertas independentes e cards congelados; BottomSheet opt-in de rodapé não muda comportamento por padrão. H01-H04 15/15 e contratos direcionados. |

## Autoridade clínica
Apenas a apresentação diferencia checking, indisponibilidade e hold confirmado. Erro de escopo/identidade do marcador mantém hold. Nenhuma alteração no motor R5, protocolo, geração, regras de escrita, outbox, estoque ou proteção de epoch. O hook real e o núcleo real foram testados em Chromium com portas sintéticas (conta, marcador, leitura remota) e IndexedDB: erro de transporte, recuperação por tentativa explícita, hold confirmado, rascunho preservado e ausência de escrita clínica. Home handler: 28/28; núcleo R5: 13/13; H01-H04: 15/15. Sem sessão de produção.

## Evidências visuais
Folhas de contato JPEG reduzidas, derivadas das capturas reais, sem dados pessoais. Ordem das telas:
1. Minha Saúde, grupos, retiradas, Mais.
2. Resumo, Treinos, check-in, Nutrição.
3. Configurações, treino, cronômetro, seletor de locais.
4. Refeição, seletor de alimentos, validação de cadastro, ficha.
5. Evolução, indisponibilidade e hold.
- 01-care-more.jpg: SHA-256 deb5d6329d5f8bd7ef949cc4c3e9982a9a18ddcb9737c29e4602b2cb8ad5189f
- 02-vital-overview.jpg: SHA-256 08a8b222c6f9afd57b36497be19fd20534c5ccdd9f81ea67bcf50cd2fd4b06e2
- 03-settings-workout-location.jpg: SHA-256 6d102436a0f604e4678ce21c834922ad58bda7a8b0925a5683778e283e582aa0
- 04-meal-food-validation.jpg: SHA-256 d74528a037f760daebef0b6e6149ea2d03942909f1b242d11f6437f8288b0264
- 05-progress-authority.jpg: SHA-256 6bc251b5311d2053556968140f27eef0cd4f6d907a1523e3c1b71d3a2425e852

## Build e preservação
Workflow Compilar APK Vault restringe PR a head/base laboratoriais do mesmo repositório; checkout do SHA real; permissions contents: read; sem pull_request_target; versionCode > 2254 e > publicação anterior. Compara pacote com com.alefejohsefe.vault e certificado B2254 conferido no run 46891027894, job 143494863749: SHA-256 0ab0832dc5848fed53aef27a9a58259225d549b9488c20c998ba51ade2d5bed1. Grava commit, árvore, código de versão, nome, tamanho, hash APK e signer no artefato Vault-APK-Identity. PR #49 em rascunho entre branches lab, nenhum merge. Publicador existente em main exige ancestralidade e Environment protegido; candidato lab não é ancestral de main.

Até esta gravação não foi observada execução de build do SHA candidato. Não se afirma APK, SHA-256 do APK ou assinatura nova antes da verificação real. Homologação física e validação produtiva são posteriores conforme mandato.
