# Experience 360 Gold · resumo de Hoje e revisão coletiva

O resumo de Hoje aplica o mesmo critério de estoque comprovado da Central Premium e da gaveta. O CTA coletivo depende de uma leitura pronta da pessoa ativa, de ocorrências programadas elegíveis e de estoque confirmado. Quando faltam ciclos de estoque, a conferência individual continua acessível.

| Cenário | Resultado no Chromium |
|---|---|
| Duas doses com saldo sintético e sem ciclos | Resumo e Central escondem o CTA coletivo. Conferência individual disponível. |
| Duas doses com ciclos comprovados | Resumo e Central concordam sobre duas doses. A gaveta abre com 2 elegíveis e 0 excluídas. |
| Confirmação do lote | Dois registros locais confirmados, com unidades declaradas e movimentos de estoque. Leitura independente do IndexedDB confirma contagem, pessoa, horário, unidade e movimentos. A interface informa sincronização pendente. |
| Navegação e shell | Cinco áreas de Hoje recebem foco. Ir e voltar de data restaura a data. O CTA final recebe clique. A gaveta se adapta ao teclado simulado. |
| Reabertura offline | Hoje autenticado reabriu após instalação do service worker e carga online anteriores. O contexto da pessoa permaneceu consultável sem rede. |

O código da correção está em 80fe48399fec152e2217c92a5b854a9a32304958. O ajuste do contrato M18 está em c533cee0b852eff6e07d07f4659a3b5af24bebde. Para reverter a rodada em laboratório, reverter esses dois commits, começando pelo teste. O export web do código passou pela verificação estrutural, com 157 rotas projetadas e 716 arquivos. O build usa fontes recuperadas de artefato anterior e configuração de telemetria isolada.

Os testes validam dados sintéticos, uma instalação offline já preparada e teclado simulado. Esta rodada não conclui a homologação física Android, a reconciliação definitiva de Stability e Macro02 ou a matriz visual e de estados excepcionais inteira. A publicação segue em HOLD.
