# Vault Experience 360 — elevação Gold em laboratório

Branch: vault-lab/experience-360-work-20261128  
Commit remoto: fd2adcd0c6a326c94e28b1f4df4979a34903bb7d  
Tree: dad0359ace63e8867becca0aa32845289cb7c08a  
Base preservada: 7e84e0b2d2138e2e98e28dae216bc16e91094162  
Main consultada: cb37d9926d982914c48f96a674e34bfe978c17b5

| Requisito | Código ou verificação | Situação |
|---|---|---|
| Central, nomes e concentração | DosePremiumCenter.tsx e qa-gold.py. Card real com nome de 110 caracteres e concentração de 75, sem espaços. | Oito combinações, 320–430 px, fontes 100% e 125%. Largura medida e alvo de pelo menos 44 px. |
| Central, agrupamento e histórico | Conta fictícia Premium e catálogo múltiplo. Aba Próximas, grupos por horário, Histórico com dois cards. | Certificação parcial da tela. Revisão coletiva com múltiplas pendentes, SOS, retroativos, estoque e aquisições ainda exigem passagem visual e comportamental completa. |
| Mais, busca por finalidade | MoreSectionIndex.tsx e app/mais/page.tsx. O inventário consulta os controles renderizados e respeita sua disponibilidade. | Quatro buscas com sinônimos e acentos validadas. Resultado abre os acordeões necessários e move o foco para o controle. Capturas natural, aberta e backup. |
| Mais, inventário, permissões e retorno | Layout anterior preservado e testes M136/Residual Consumers. | Falta comprovar cada permissão, destino, filtro, acordeão, retorno e posição em navegador. |
| Hoje, cinco áreas | Organização preservada desde 7e84e0b. Comprovação histórica da abertura das cinco áreas. | Falta revisão final de densidade, resumos, recursos complementares e estados vazios por área. |
| Ciclo contextual | Teste test-vault-experience-context.cjs e contratos V63. Projeção transversal da base preservada. | Falta matriz integrada de retomada, concorrência, mudanças de pessoa/data e offline em todos os consumidores. |
| Shell e safe area | CSS e autoridade R03 preservados. Medição histórica em Chromium no relatório anterior. | Falta recertificar teclado, gavetas, último CTA, sobreposição do FAB e gestos. Android físico requer homologação própria. |
| Fidelidade visual | Comparação com o conceito congelado da pág. 4 e proposta de arquitetura da pág. 7. | Parcial. Ações no card ainda empilham em 390 px. Captura sintética revela maior densidade de contornos e de agrupadores que o conceito. |
| Concorrência e proteção | A comparação com a main localizou sobreposição em app/globals.css. | A mesclagem textual simulada conflita no bloco adjacente. Preservar regras H01 de identidade e compactação e regras independentes da Central. Gates da candidata reconciliada ainda pendentes. |
| Gates automatizados | TypeScript; V63 591/591; V70 Super e Final; M64 516; M136 41; M23 41; Residual Consumers; contratos de contexto e Macro02 Premium. | Aprovados na árvore indicada. Chromium limitado aos cenários listados, 13/13. |
| Build web e export Capacitor | Build web 0. Capacitor estático passou com 157 páginas, 739 arquivos e manifesto Server Actions vazio. | Emulação e homologação Android independentes. A primeira chamada ao verificador omitiu as flags do runtime e foi repetida sem reconstruir. |
| Isolamento | Branch com deploymentEnabled:false, Vercel sem registros para a branch, ambiente sobre loopback com fixtures sintéticas. | Guardas preservadas. Sem publicação, promoção, migração ou ativação de produção. |

## Reconciliação e continuidade

Na futura reconciliação, partir de checkpoint contendo as correções certificadas de Stability e Macro02. O conflito de CSS é adjacente no arquivo, com escopos distintos. Conservar os seletores H01 com escopo da rota e as regras de cards, fatos e ações da Central. O delta desta elevação não inclui modificações em arquivos clínicos. Conferir CAS R04, Migration03 e NON_JSON com os respectivos testes na árvore reconciliada. Macro03 e PharmaLens permanecem fora desta elevação.

Para recuperar, buscar a branch no GitHub, criar worktree no SHA remoto acima e conferir HEAD^{tree} contra o Tree indicado. Para reverter seletivamente este delta, aplicar git revert fd2adcd0c6a326c94e28b1f4df4979a34903bb7d em worktree de laboratório, sem reescrever a branch. Esse revert mantém a segunda implementação.

Nos builds locais o patch telemetria.patch retira apenas o wrapper de build Sentry do next.config.js e a configuração usa DSN vazio. O patch não está na árvore GitHub. A equivalência visual entre build com e sem wrapper ainda não foi demonstrada em comparação A/B. Os resultados de Chromium se referem ao export isolado e à conta sintética.

A aprovação Gold continua aberta. Os resultados deste documento são restritos aos cenários executados.
