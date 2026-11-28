# Experience 360 Gold — continuidade do laboratório

Código publicado apenas na branch de laboratório: 9dd8354cb7d55e4dde00180f31187246e84c47a8, árvore f331e6199220ff0cdf969c9e53004e8d09706af2. Pai: 626a0c51d2e0a31b70dcda54448da163c0594e7b. O commit pode ser revertido seletivamente com git revert no laboratório.

A Central Premium oferece revisão coletiva somente se as doses tiverem estoque escopado, saldo positivo, unidade explícita e ciclo registrado. Esse é também o critério aplicado ao abrir a gaveta. Saldo ausente ou positivo sem comprovação mantém a conferência individual. Saldo registrado não positivo continua sinalizado. O bloqueio existente da gaveta foi preservado.

Chromium com dados sintéticos: duas doses com ciclos válidos abriram a gaveta como elegíveis. Sem os ciclos, o CTA de grupo da Central desapareceu e a conferência individual permaneceu acessível. Foram verificadas a abertura e o foco em Doses, Brain, Agenda, Cuidado e Diário, a ida e volta de data e a possibilidade de clicar no CTA final da Central. Foi simulada uma viewport visual de 470 px com a gaveta aberta. A matriz offline cobre a leitura de contexto com a página já aberta, podendo exigir reabrir o painel de contexto após perder a rede.

A reconciliação de ensaio com a main anterior, árvore de71254a20cf537f5d92ef043c0b15fbf339a663, passou nos contratos de contexto, V84, M136, M23, M64 e Macro02 Home Review. O teste V84 é contratual e o teclado foi simulado no Chromium.

A captura das cinco áreas registra o estado observado no Chromium a 390 px. O ensaio não homologa a fidelidade completa às referências visuais, o início offline, a persistência de todos os filtros, a confirmação coletiva com escrita, as exceções de ponta a ponta, o FAB com todos os insets ou o Android físico. O CTA coletivo do resumo geral de Hoje continua sendo um caminho distinto e pode abrir uma gaveta que exclui doses. A branch mantém bloqueio de deploy.
