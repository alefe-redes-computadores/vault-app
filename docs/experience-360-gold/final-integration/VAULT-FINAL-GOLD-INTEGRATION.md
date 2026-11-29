# Vault Experience 360 · candidata para revisão Guardian

A PR #22 está em rascunho, com merge, publicação e distribuição em HOLD.

| Identidade | Valor |
|---|---|
| Main de integração | `af673351fe57b0a7413182da3ad0e794a14f5949` |
| Implementação Experience preservada | `67b3f2998e726d85be08d212dd7f3c38f0fba042` |
| Macro02 P0 Definitive | `a4a3107bd82b280681738ff073ad9159e995e2b7` |
| Stability H01 R5 | `fa5deed39c258394a70296c99b09c67bead1b483` |
| Commit de produto | `91a06a2cb78450c1489e24dd99c615030f5b56b3` |
| Árvore de produto | `2502f820bf9e31236eb221cf84fc32768857819a` |
| Ponta protegida da PR | `9905061065d1c8738667d78228d1b1c487ae3638` |

## Reconciliação

O delta seletivo foi obtido dos arquivos de produto e dos contratos da Experience. A base de produção preserva por ancestralidade H01 R5 e Macro02 P0. A única resolução textual foi em `app/globals.css`. O CSS da main permanece inteiro, com o bloco independente de largura do card da Central acrescentado no fim. Os escritores, filas, codecs de recuperação, migrações, configuração de runtime e workflows vieram da main. A ponta da PR acrescenta uma trava Vercel específica para a branch de revisão em um commit separado. Os builds de laboratório usaram fontes recuperadas e wrapper Sentry desativado em worktree descartável, com DSN vazio. Essas alterações de build ficaram fora da PR.

## Evidências e limites

- **Hoje.** A ordem de Doses, Agenda, Cuidado, Diário e Brain foi conferida contra o conceito da página 3. O Chromium verificou ordem, abertura, foco, alvos mínimos de 44 px e ausência de overflow em 320, 390 e 430 px, em Legacy e Premium. A comparação lado a lado mostra divergências de densidade, resumo, navegação por atalhos e abertura inicial de Doses. A ordem aprovada foi implementada. A fidelidade integral da composição segue sem homologação.
- **Inteligência contextual.** As projeções usam identidade, data e fontes existentes. Os testes direcionados cobrem prioridade, temporalidade, ciclo, lacunas e isolamento. A reabertura autenticada offline foi exercitada com cache já preparado. O ciclo episódico de ponta a ponta em todos os consumidores ficou fora do conjunto comprovado.
- **Central e continuidade.** Os ensaios no export integrado anterior à reordenação visual cobriram escrita local de duas doses e dois movimentos com readback IndexedDB, saldo desconhecido, saldo zerado em lote misto, histórico, futuro, SOS retroativo, retorno à aba Próximas e reabertura offline. A fila se manteve pendente no cenário sintético. A reordenação de Hoje foi revalidada no export final. Ambos os testes usaram loopback.
- **Mais.** O inventário de áreas, destinos e guardas está em MAIS-INVENTARIO.md. A execução Chromium confirmou busca e foco em biometria, recuperação, tema e exportação. Tema e download sintético foram exercitados. Biometria real, restauração física e toda a matriz de permissões permanecem fora dessa cobertura.
- **Shell e Android.** O Chromium verificou gaveta com teclado simulado e CTA final. O export Capacitor certifica a estrutura do bundle. O ensaio em dispositivo físico, gestos nativos e sync produtivo ainda não foram executados para a candidata.

## Rollback seletivo

Os três commits de produto são os únicos a reverter se uma integração futura exigir rollback. Reverter do mais recente para o mais antigo e então recertificar sobre a nova ponta. Isso preserva a ancestralidade de H01 R5 e Macro02 P0. A trava Vercel da branch tem commit próprio e é independente do rollback da implementação.

## Certificação cumulativa

V63 aprovou 593 contratos no checkout do produto. M64 aprovou 697 verificações. V70 Final e os contratos P0 de preservação passaram. O export web e o export Capacitor Android passaram pelo verificador estático após a reordenação visual. A trava que diferencia a ponta remota da árvore de produto é exclusiva da publicação Vercel da branch.

## Controle visual H01 R5

O ensaio H01 R5 executou 32 combinações. Quatro combinações falharam, todas no modo compacto com fonte padrão, em 390 e 430 px, em Legacy e Premium. Foram 16 ocorrências por card. A main foi executada como controle nas oito combinações dirigidas dessas larguras com as mesmas fontes e o mesmo Chromium. Os 16 apontamentos foram idênticos por combinação, card e asserção, conforme H01-CONTROLE.txt. Isso documenta paridade no laboratório e mantém a homologação visual absoluta em aberto. A execução exploratória do harness anterior a R5 também acusou expectativa regulatória antiga. Seu log permanece disponível como contexto independente.

No export final, a escrita coletiva foi repetida e validada no IndexedDB. A reabertura autenticada offline também foi repetida e passou. O ensaio de contexto isolou consultas de duas pessoas sintéticas e mostrou um exame apenas no dia selecionado. Isso amplia a evidência de ciclo e escopo no navegador para os casos executados.
