# Guardian XVIII · Fase C

Base Web B2410 `f1b1a4a22bc05ba0b1ffe0f4bfcd825d02937140`, confirmada nos dois domínios. A PR #64 estava aberta em `b692f05b119f1db7d94e0055ae60735cbfbf93dc`. Antes de alterar código compartilhado, comparar a árvore com a PR atual e registrar as dependências semânticas. Publicação exige baseline consolidada, certificação e autorização de integração.

## Evidências e intervenções

| Prioridade e área | Evidência, causa e superfície | Intervenção e impacto esperado | Dependência e certificação |
|---|---|---|---|
| P0 · Reload autenticado | `hooks/useAuth.ts` lançava leitura explícita de sessão e assinava o SDK, que já lê a sessão inicial. Dois caminhos podiam disputar a hidratação. | Implementado na candidata. O provider usa o evento inicial do SDK e ignora evento inicial tardio após mudança válida de sessão. Uma chamada explícita ao SDK removida por montagem. | Validar sessão válida, expirada, offline, logout durante boot, troca de conta e retomada. SDK conserva renovação e bloqueios. Latência Web e Android ainda sem medição nesta árvore. |
| P0 · Confirmação de dose | `lib/sync/macro02-atomic.ts` valida usuário antes e depois do RPC e novamente na finalização R5. A finalização usa transação Dexie e compara imagens locais e cadeia. | Instrumentar cada verificação e o RPC separadamente. O caminho remoto contém esperas sequenciais, mas o impacto de cada uma na confirmação visível ainda não foi medido. | Confirmar a fronteira entre confirmação local e ACK na versão final da PR #64. Provar isolamento, retry do mesmo ID, perda de ACK, rejeição, concorrência e estoque. Nunca usar estado local como autoridade remota. |
| P0 · Estoque e aquisição | `captureCompoundLocalR6` materializa tabelas e outbox inteiros, antes e depois da escrita, para verificar o delta. `medicamentos.ts` e `renovacoes.ts` são consumidores. | Medir cardinalidade e tempo por captura. Avaliar registrar o conjunto de alterações na mesma transação ou reduzir a projeção com prova de que delta fora do escopo ainda falha. | A otimização não deve esconder alterações indevidas. Testar escrita estrangeira, rollback, saldo e recuperação com grandes coleções. Investigação aberta. |
| P0 · Outbox | `pendingAtomicPredecessor` e `finalizeMacro02Atomic` materializam a fila inteira antes de `medicationPending` restringir pelo escopo e validar a ordem. | Medir filas vazias, pequenas e longas, um e vários medicamentos. Avaliar índice aditivo ou cursor sem perder detecção de divergência e compatibilidade com itens antigos. | Medir leitura e reconstrução da cadeia. Preservar operação antiga, sequência e predecessor. Sem mudança de schema nesta etapa. |
| P0 · Servidor | RPCs R5/R6 e verificações de sessão aparecem no cliente. Isso prova as fronteiras do transporte, sem quantificar tempo de execução PostgreSQL ou contenção. | Capturar plano e tempos em banco isolado com fixtures, volume e concorrência controlados. Comparar tempo do adaptador, ida e volta e execução SQL. | Ensaiar RLS, ACK/CAS, locks, execução vazia/retentativa e rollback. Nenhum índice aprovado apenas por inspeção. |
| P1 · Gavetas e teclado | Duas superfícies criavam 8 listeners, 200 atualizações em 100 eventos sem mudança, 4 rolagens em 2 eventos de foco e 2 timers após fechar. | Implementado em `9bdaf1b`. Ensaio sintético reduziu a 5 listeners, 0 atualizações, 1 rolagem e 0 timers. | M48 e M153-P3 passaram. Falta teste WebView físico, teclado alternado e retorno de foco. |
| P1 · Busca, filtros e ações | `VaultSearchField`, `FilterSheet`, `ToastProvider` e `ConfirmationModal` são pontos canônicos. SR01-R2 e fluxos pendentes estão sob a PR #64. | Mapear consumidores após reconciliação. Priorizar superfícies com perda de estado ou confirmação duplicada demonstrável. | Validar escopo da busca, retorno, posição, acessibilidade e preservação H01. Levantamento aberto. |
| P1 · Carregamento | Há `LoadingSkeleton`, `DetailSkeleton` e `CardListSkeleton`. Variações por geometria podem ser legítimas. | Comparar rotas que substituem resultados válidos em refresh e separar busca vazia, erro e lista sem registros. | Prova visual por fluxo, preservação de escopo e movimento reduzido. Levantamento aberto. |
| P1 · Brain, Inbox, preferências e documentos | Brain e Inbox compartilham dependências de contexto e a autoridade de settings. R07 tem evidência remota da Fase A. Documentos usa projeção local ordenada antes da busca. | Medir recomputação por contexto e sincronização com volumes sintéticos. Preservar distinção entre atualizar projeção e resolver fato clínico. | PR #64 precisa estabilizar contratos sobrepostos. Medir anexos separando metadados, arquivos e ACK. |
| P2 · Bundle e ciclo nativo | Medição comparável de chunks, WebView, suspensão e memória ainda ausente na Fase C. | Reutilizar exportações existentes e o laboratório pareado. Registrar chunks carregados, bytes, listeners e heap após ciclos de rota e gaveta. | Distinguir Chromium e Android físico. Evitar comparar artefatos debug com distribuição. |

## Referências de medição

- `scripts/h01-recovery/qa_experience_performance.py` é o ponto inicial reproduzível. O laboratório anterior da Fase A 48145435150 usou 3 aquecimentos e 12 amostras a 390 px. Reload p50 394,72 → 396,83 ms e p95 448,36 → 470,38 ms em árvore anterior à B2410 final. A diferença justifica investigar, mas não atribui causalidade à autenticação.
- `scripts/test-vault-macro02-atomic-transport.cjs` exercita o adaptador real, teste de falhas com SDK HTTP, e estende cobertura de ACK e fila. As portas de banco e autenticação são simuladas. O próximo ensaio deve guardar amostras brutas por fase e contagens, sem credenciais, IDs reais ou payloads clínicos.
- Usar a mesma fixture, navegador e configuração para baseline histórica elegível, B2410, Fase B definitiva e candidata C. Separar sessão válida/expirada, frio/aquecido, rede normal/lenta/offline, individual/coletivo e durabilidade local/ACK. A referência pré-Macro02 precisa de equivalência comportamental antes de uma comparação percentual.

## P0 · Medições do transporte atômico e redução de leitura em aquisição

Reproduzir com `VAULT_MACRO02_BENCHMARK=1 node scripts/test-vault-macro02-atomic-transport.cjs`. A linha `MACRO02_BENCHMARK` contém amostras individuais de predecessor, transporte, finalização, autenticação e RPC. São três aquecimentos e 24 amostras por cenário. Executa adaptador R5, validação do recibo e finalização em portas sintéticas. Cada amostra verificou três chamadas de usuário e um RPC. A medição exclui interação, renderização, IndexedDB real e PostgreSQL.

| Porta de autenticação / RPC | Outros itens na fila | P50 | P95 |
|---|---:|---:|---:|
| 0 / 0 ms | 0 | 0,37 ms | 0,48 ms |
| 0 / 0 ms | 10.000 | 31,53 ms | 38,34 ms |
| 10 / 20 ms | 0 | 51,10 ms | 51,38 ms |
| 35 / 70 ms | 0 | 176,36 ms | 179,12 ms |

A leitura materializada da fila é sensível ao volume mesmo sem atraso remoto. As chamadas sequenciais multiplicam o custo de cada ida e volta no cenário controlado. Preservar todas as verificações até demonstrar que um contrato alternativo detecta troca de contexto e mantém a fila quando o recibo é incerto. A comparação não mede o custo real de banco ou da rede produtiva.

Em aquisição, a captura intermediária completa servia apenas para encontrar retiradas pelo ID de renovação. A candidata usa o índice existente `renovacao_origem_id`, dentro da mesma transação, sem retirar as duas capturas que certificam o delta global. A validação de duplicidade continua sobre todos os registros do vínculo. Ensaio de leitura isolada com Dexie e fake-indexeddb, 10.000 registros, três aquecimentos e 24 amostras: P50 14,27 → 0,13 ms, P95 36,82 → 3,71 ms. O resultado mede a consulta sintética isolada, não a aquisição completa. O gate CE13 manteve cobertura de rollback, estoque, idempotência e ACK perdido.

O contexto Auth passou a reutilizar seu valor quando a sessão e as ações permanecem iguais, evitando propagar renderizações do provider apenas por identidade do objeto. Falta medir renderizações de consumidores em Chromium e WebView.

## Reconciliação e matriz de encerramento

A PR #64 foi integrada em `86660d329587e0b85a52de56fec547c178fc7b73`. A paridade pública ainda devolveu `f1b1a4a` ao comparar com a Fase B. A reconciliação usa o merge como baseline de código para certificação isolada. O registro não comprova publicação.

| Frente | Estado | Evidência e critério de encerramento |
|---|---|---|
| C-P01 Aquisição | Em certificação | Consulta intermediária indexada. Na captura R6, a leitura da outbox agora é solicitada junto às quatro tabelas dentro da transação do chamador. O IndexedDB pode executar pedidos em série. O efeito mensurável esperado é menor espera entre lotes de pedidos, ainda sem P95. Aprovar somente após CE13, rollback e medição do fluxo completo. |
| C-P02 Outbox | Solução fundamentada | Os dois leitores R5 e consumidores de estoque usam `medicationPending`, que restringe o escopo e rejeita envelopes incompatíveis com a tabela. Filtrar apenas pelas tabelas esperadas esconderia esse último caso. Avaliar índice de escopo derivado do payload, cobrindo registros históricos no upgrade e todas as formas de enfileirar e restaurar. Certificar parity da seleção, registros malformados, troca de conta, rollback e 10.000 itens. |
| C-P03 Auth/RPC | Causa identificada | A primeira verificação precede a mutação remota, a segunda antecede o aceite do recibo e a terceira ocorre na entrada independente da finalização. Consolidar somente com prova equivalente de continuidade entre as fases, incluindo troca de conta e retomada após restart. Ainda sem medição do servidor. |
| C-P04 Reload | Implementada | Restauração SDK única e estabilidade do valor de contexto. Falta amostragem pareada do tempo até navegação utilizável e hidratação no mesmo ambiente com sessão válida, expirada e offline. |
| C-P05 Operação integral | Em investigação | Amostras R5 existentes medem transporte, precedência e finalização com portas sintéticas. Medir também clique, commit Dexie, feedback local, atualização de projeções e latência de PostgreSQL em ambiente descartável. Comparar individual e coletivo. |
| Navegação, teclado e memória | Em certificação | Redução de listeners já quantificada. Falta ensaio do Android físico, retomada, foco e heap após ciclos repetidos. |
| Pesquisa, filtros e feedback | Em investigação | Fase B introduziu `ContextualSearchHost` e ampliou SR01-R2. Usar as jornadas XVII como regressão e medir busca de grandes coleções, retorno e atualização seletiva. |
| Brain, Inbox, R07 e anexos | Em investigação | Preservar autoridade de settings, separar projeção de escrita e medir payloads e reconciliação. |
| Bundle e acessibilidade | Em investigação | Certificar custo por rota, teclado, foco, redução de movimento e estabilidade H01 nas larguras oficiais. |

### C-P02 · Índices de cadeia atômica

Os leitores R5 de precedência e finalização consultam dois índices Dexie compostos por conta, pessoa e identificador do medicamento. O IndexedDB indexa os campos já persistidos ao atualizar da v61 para a v62. A migração não regrava payloads. Os ramos distinguem a tabela medicamento dos demais registros antes da validação canônica, que continua rejeitando envelopes incompatíveis, validando escopo e reconstruindo a ordem causal. A precedência lê os dois índices na mesma transação de leitura. O ACK continua lendo e removendo a intenção dentro da transação existente.

O transporte isolado, com 10.000 itens não relacionados e sem atraso simulado, passou de P50 31,53 / P95 38,34 ms para 9,69 / 12,73 ms num ensaio de portas sintéticas. O mock ainda percorre a fila para simular o índice e exclui o custo real do navegador. A migração v61→v62 foi exercitada em Dexie sobre fake-indexeddb. O benchmark em Chromium/WebView e a extensão às capturas compostas permanecem pendentes.

### Confirmações proporcionais ao risco

| Jornada | Observação de código | Critério para mudança |
|---|---|---|
| Dose individual e coletiva | DP01-R3 distingue seleção, declaração de horário real e confirmação da tomada. Cada etapa pode carregar uma decisão distinta. | Contar ações por caminho e consolidar apenas passos que solicitem a mesma decisão. Preservar ausência de horário, exceções, escopo e resultado parcial. |
| Regularização de estoque | A contagem física informa saldo observado. A declaração de não tomada é um fato diferente, mesmo com saldo zero. | Preservar ambos os atos quando necessários. Medir se a navegação repete a seleção após volta do fluxo de contagem. |
| Edição de documentos | Validação de campo e gravação têm finalidades distintas. Já há foco no campo inválido e bloqueio de reenvio. | Confirmar em Chromium a quantidade de ações no sucesso e no retry. Preservar rascunho e aviso proporcional quando houver perda de dados. |
| Busca, filtros e navegação | Ações reversíveis e sem escrita clínica. | Inspecionar passos para aplicar, limpar e voltar. Eliminar etapas equivalentes quando teste de retorno demonstrar preservação de estado. |
| Sessão, exclusão, sincronização e recibos | Prova de identidade, confirmação do usuário e ACK são controles distintos. | Medir separadamente. Exigir equivalência de isolamento, estado após falha e proteção contra efeito irreversível antes de consolidar. |

Estados: C-P02 implementada no caminho atômico R5, em certificação. Demais consumidores e a revisão de confirmações seguem em investigação.

### C-P02 · Consumidores de verificação da cadeia

R5, a finalização composta R6, a projeção do catálogo e a descontinuação passam a consultar a mesma função indexada. As consultas permanecem nas transações dos chamadores. A validação de escopo, identidade e precedência continua em medicationPending. Varreduras de delta e de proteção global de metadados continuam necessárias enquanto a prova equivalente não estiver disponível. O gate CE13 cobre a finalização composta e as consequências sobre estoque e histórico. A projeção de catálogo e a descontinuação preservam o bloqueio diante de uma cadeia pendente.

Para a próxima intervenção, separar a procura de cadeias atômicas da proteção de intenções de metadados: verifyPendingPremiumQueue exige as duas e a segunda pode incluir dependências fora dos índices de medicamento. O histórico deve se recuperar por replay do mesmo ID e por recibo exato. Divergência ou lacuna deve permanecer sinalizada em vez de inventar uma tomada ou corrigir saldo por inferência.

### Proveniência documental e atrito

A revisão documental já renderiza a identidade, a composição e as apresentações da referência selecionada, inclusive quando seu vínculo cadastral ainda requer conferência. Em contraste, o painel de bula usa a identificação exata do produto para atribuir orientações específicas. Manter essa separação evita tanto ocultar o catálogo quanto atribuir a bula de outro produto. O painel repetia a mesma condição de uso no resumo e nos detalhes expandidos. A condição continua no resumo, visível durante a expansão, e os detalhes ficam com trecho, fonte, vigência e revisão.

| Frente | Evidência e próxima certificação |
|---|---|
| Medicamentos e busca | documentedMedicationSearchTermsSTB exige prova oficial da composição completa para indexar um registro como correspondência documental. Testar a busca e a revisão de divergência separadamente antes de alterar critérios de descoberta. |
| Brain, Inbox e histórico | Antes de apresentar novas afirmações documentais, demonstrar referência inequívoca, escopo individual e vigência. Confirmar que a ausência de dados permanece explícita e que a apresentação não altera o histórico nem produz decisão clínica. |
| Interações, contraindicações e reações | O painel consultado exibe apenas fatos aceitos pelo seletor existente. A cobertura das demais fontes e consumidores segue em investigação. Exigir origem, produto, vigência e distinção explícita entre material documental e orientação profissional. |

V63 atingiu 595/595 sem falhas na árvore deea96c, seguido de V70 Final. V99 avulso ainda citava o antigo escritor do catálogo. A expectativa agora verifica o escritor residual, sua transação com a outbox e enfileiramento sem despacho antecipado.

### Diário alimentar · confirmação proporcional

O rascunho selado já mostra o prato revisado e exige manifestação explícita para gravar. A candidata usa um único botão de registro nessa tela, com a explicação antes do clique. O fluxo de revisão e selagem, o bloqueio de envio concorrente, a operação reaproveitada no retry, o recibo e a confirmação destrutiva de descarte permanecem. A etapa de registro após selagem passou de dois cliques para um por inspeção do fluxo. A latência e a apresentação em navegador ainda precisam de homologação. TypeScript e o gate Vital integral passaram.

### C-P02 · Comparação direta no Dexie

O benchmark opt-in testa a mesma cadeia em uma transação de leitura, alternando a ordem, com 10.000 itens não relacionados, três aquecimentos e 24 amostras. Usa Dexie sobre fake-indexeddb e compara os resultados completos a cada amostra.

- Varredura: P50 17,97 ms, P95 41,58 ms.
- Índices: P50 0,40 ms, P95 0,62 ms.

Amostras em ms, na ordem da execução:

```json
{"scan": [17.083, 18.648, 16.143, 19.527, 16.987, 19.88, 16.984, 30.259, 16.545, 16.221, 18.219, 22.186, 15.758, 15.935, 17.971, 23.772, 16.325, 16.428, 15.89, 23.729, 41.58, 42.18, 18.973, 35.187], "index": [0.406, 0.617, 0.298, 0.49, 0.361, 0.485, 0.427, 0.431, 0.401, 0.326, 0.256, 0.445, 0.319, 0.343, 0.343, 0.533, 0.374, 0.529, 0.354, 0.497, 0.261, 0.698, 0.312, 0.498]}
```

### Integridade histórica · consulta de recibos com prazo

O pull e a atualização de doses recentes aguardavam o RPC de evidências por lote sem o mesmo prazo aplicado às demais leituras. A consulta passa a usar o prazo canônico de leitura, por lote. Em caso de interrupção, a ausência de prova preserva a classificação de conflito. Nenhuma dose é inferida ou corrigida pela ausência de resposta. O M66 cobre a interrupção com sinal real e a preservação da barreira existente diante de evidência divergente.


## Sucessão XVIII-R1 · 09/12/2026

Checkpoint recebido e preservado: `3b252d15e990896f0ba05cc69c17ba847c2ddd4a`. A comparação remota inicial confirmou 13 commits à frente de `86660d329587e0b85a52de56fec547c178fc7b73`, zero atrás e 22 arquivos. A Fase D tem autoridade independente; a comparação inicial de sua branch indicou alterações no painel de conhecimento, cobertura documental, evolução de versão e respectivos testes. Não houve escrita nessa branch ou na main.

| Frente | Estado real na sucessão | Evidência e proteção preservada | Encerramento ainda necessário |
|---|---|---|---|
| C-P03 R5 Auth/RPC | Implementada, em certificação | `454cab8`: caminho integrado mantém o mesmo listener de identidade desde a prova remota anterior ao RPC até a finalização local. Duas chamadas remotas de getUser em vez de três, sem substituir por sessão local; os caminhos independentes mantêm suas próprias provas. Mesmo RPC, recibo integral, CAS, cadeia, transação e fila. | Gate integral, falhas SDK reais, logout, renovação, concorrência, ACK perdido, rollback. Medir caminho integral, não extrapolar contagens. |
| C-P02 fila e cronologia | Implementada, em certificação | `8b58d29`: proteção global de metadados permanece sobre a fila completa. Os consumidores subsequentes recebem apenas linhas do medicamento; a leitura de cronologia fora desse caminho usa os dois índices v62. A época da intenção de contagem agora exige a mesma conta, pessoa e medicamento; uma linha estrangeira não pode corroborar uma época local. Nenhuma nova migração ou regravação. | CE13, P3, escritor canônico, M66, V63, concorrência e benchmark comparável. A leitura global de metadados continua sendo custo aberto. |
| C-P09 recibos históricos | Implementada, ensaio focal sintético | `0001d44` e `86e8422`: qualquer ID solicitado repetido é ambíguo, inclusive se uma linha pertence a outra conta. Em fixture focal, a versão anterior aceitava dois IDs com proprietários divergentes mais um ID próprio único; a nova aceita apenas o único próprio, nas duas ordens. Não se alteram fatos ou saldos. | M66, regressões cumulativas, diagnóstico histórico e reparo simulado ainda não concluídos. |
| C-P03 rollback | Testes ampliados, não certificados | `684649f`: eventos durante a exclusão da fila devem reverter marcas de sincronização e exclusão; finalizador independente ainda exige usuário remoto correto. | Executar o teste completo com o adaptador e os gates reais. |
| C-P04 reload autenticado | Implementação anterior preservada | Restauração pelo SDK e contexto estável, sem nova leitura inicial explícita. | Amostras pareadas, sessão expirada/offline e retomada; não há medida de melhora integral nesta árvore. |
| C-P01 captura R6 e aquisição | Implementação anterior preservada | Índice de renovação e solicitação conjunta das leituras. | Medição de captura completa e contenção, limites de delta. |
| P0 servidor | Em investigação | Nenhuma alteração produtiva SQL; separação das esperas do transporte. | Planos e locks em PostgreSQL isolado, fixtures e comparação. |
| P1 experiências, histórico e padronização | Em investigação | Contratos anteriores, teclado, gaveta, confirmação proporcional e H01 preservados. | Matriz transversal, autenticação de retomada, busca, filtros, navegação, formulários, toasts, Brain, Inbox, anexos, preferências e testes de ciclo prolongado. |
| P2 bundle e Android | Em investigação | Sem alteração de versionCode, assinatura ou distribuição. | Build Web, exportação Android, H01, medidas por rota, homologação física. |
| EC07 infraestrutura compartilhada | Dependência coordenada | A experiência visual e o Evolution Center são exclusivos de XIX. Nenhum mecanismo concorrente ou publicação Fase B assumidos. | Auditar desempenho da infraestrutura, identidade instalada/disponibilizada e paridade sem alterar contratos de XIX. |

### Ensaios focais executados

- Recibos mistos: comparação da lógica extraída antes/depois, com RPC e deadline simulados; a prova unívoca própria foi a única sobrevivente após a alteração. Não equivale ao M66 integral.
- Guarda contínua: execução de equivalente JavaScript extraído da função R5, com cinco cenários de fronteira simulada. Sucesso com 2 getUser, 1 RPC e 1 assinatura encerrada; troca durante RPC, troca durante finalização, identidade divergente na segunda prova e recibo nulo não retornaram sucesso. Não mede tempo real, não certifica CAS/Dexie real nem RLS.
- Scripts CJS alterados tiveram análise sintática JavaScript focal; dependências, compilação TypeScript e suites completas ainda não executadas pelo sucessor. As amostras originais do Work permanecem acima sem reinterpretação.

### Regra de integração

Sem merge, promoção, alteração produtiva, migração adicional ou assinatura nesta etapa. O ambiente do sucessor não resolve github.com para clonagem; as alterações foram realizadas pelo conector GitHub com leitura de volta e commits ancestrais, não por force-push. A certificação integral deve ser executada em runner remoto de custo autorizado, com fixtures sintéticas. Se a árvore ou o ambiente mudar, revalidar os resultados aplicáveis. Rollback de código por revert seletivo/revisado dos commits XVIII-R1 ou candidata anterior preservada; nenhuma intervenção produtiva de dados históricos foi efetuada.


### Certificação cumulativa da sucessão · 09/12/2026

Run [48321698466](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48321698466), job 148365660647, SHA 6714b63b8894a00aa0e182a351bb469d9cabe257, tree 838694fd9cb0821dd3a774b012d6dacbea0937a4: V63 595/595, V70 PASS, TypeScript PASS, zero falhas; transporte atômico 26 testes, dispatch 9/9, CE13 aprovado em fixtures sintéticas. Artefato 16295290004 preservado. Esta evidência não equivale a Chromium, PostgreSQL real, APK ou homologação física. O laboratório residual corrige filtro de branch com um i excedente, reaproveita esse gate somente quando a árvore de aplicação é idêntica, acrescenta o laboratório PG17 isolado existente e compila APK de diagnóstico sem assinatura de release ou promoção. Nenhuma alteração de código de aplicação neste checkpoint.


### Laboratório residual e fechamento de lacuna de retomada · 09/12/2026

[48325223714](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48325223714) na candidata 8ac086cbdb9712111d9a82a1813e4e46bda46ead: candidate e PG17 SUCCESS, V99/CE13/26 transporte e suites em três fusos; autoridade PG17.6, replay, rollback, concorrência, recibos V51 e ausência de duplicação aprovados. Dexie/fake-indexeddb 24 amostras, 10.000 linhas alheias, nearest-rank P50/P95: 34,114/41,925 → 0,790/1,345 ms. Transporte simulado 35 ms/auth e 70 ms/RPC: 177,096/178,052 → 141,727/142,843 ms; auth 10 ms/RPC 20 ms: 52,107/52,617 → 41,736/42,197. Sem atraso, P95 0,882 → 1,190 ms e com 10.000 linhas 39,938 → 40,268 ms: não há ganho universal. Dados de produção e dispositivo não medidos.

J01: a fixture usava apenas id,chave, não representava os índices compostos v62 usados pelo código. Recuperação isolada [48326037802](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48326037802) em bb96bdcd08a4babef4d4e1bea08bc765cbb8f0e6, arquivo de teste alinhado ao schema exato e nenhuma asserção relaxada; full Chromium e authority-only aprovados, artefato 16296379326. Alteração da fixture incorporada à candidata; a falha original continua registrada. O job visual original ainda não tinha encerrado no corte.

Retomada recente: páginas de dose passam pelo mesmo runPullReadWithDeadline do pull canônico. Nenhuma nova chamada remota de autenticação; conferência de sessão local antes da primeira leitura e guarda de conta durante todas as leituras e a transação. Logout/troca de proprietário invalida de forma permanente a tentativa; refresh de token da mesma conta não. O bulkPut é revalidado dentro da transação para rollback. Não altera filtros, ordenação, prova de recibos, proteção de fila, escopo ou fatos. M66/ingress receberam casos de timeout, troca de conta e retry. Nova certificação exigida porque o código de aplicação mudou. Sem mudança de SQL ou produção. A concorrência do laboratório passa a preservar a execução anterior em vez de cancelá-la.


### C-P02 · Conferência coletiva coerente e retomada — 09/12/2026

Laboratório isolado [48329789071](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48329789071), job 148394756209, SHA 3480aa99adfb466aed3e1ceb2b751b8e84dd7d03, tree a3beb450e72bdcf217ab0f1b4d605bf5a6e0c413, artefato 16298455993: SUCCESS. Escritor canônico 45/45, M66 56 verificações, ingress 35/35, TypeScript e J01 real Chromium/IndexedDB aprovados. Seis casos adicionados: dois snapshots coerentes para dez ocorrências/10.000 linhas não relacionadas, insuficiência cumulativa, isolamento e metadados globais malformados, fila legada, alteração concorrente e invalidação da autoridade. A conferência de retomada recente da f5cb9424 também passou nestes gates dirigidos.

A prévia coletiva agora captura medicamentos e a fila global na mesma transação de leitura, classifica metadados globais uma vez por captura, separa as cadeias por conta/pessoa/ID real e realiza RPCs fora da transação. A captura final verifica a autoridade, o estoque, a revisão, a conversão, a cadeia e a proteção global novamente antes dos escritores independentes. O caminho canônico de cada escrita continua revalidando todas as condições, sem prometer atomicidade coletiva. Teste dirigido: 10 leituras globais da prévia anterior (por inspeção do código) → 2 da nova (contagem instrumental); as leituras independentes da autoridade não estão incluídas. Não confundir essa redução de chamadas com tempo de ponta a ponta. Não há mudança de schema, protocolo ou fato produtivo.

Cotejo com a candidata principal: apenas os dois blobs de aplicação/teste validados no laboratório foram incorporados; workflow focal permanece na branch de laboratório. A suíte integral deve certificar a nova árvore. O laboratório anterior já aprovou build Web, SR01-R2, geometria e fidelidade H01, Chromium residual, histórico clínico, benchmark pareado de navegação e exportação Android; compilação nativa ainda em execução na última leitura. A falha composta J01/J02/H01 anterior permanece registrada; recuperação J01 e novo J01 real aprovados, ainda requer conclusão dos demais resultados.

Investigação PostgreSQL de desempenho V51: laboratório [48330287045](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48330287045), branch vault/lab/guardian-xviii-pg-performance, SHA 2da05faff752084e95d97360bc981ba752a16a3b. Compara a mesma consulta em cópia temporária sintética com 30.001 linhas e índice parcial experimental, verifica igualdade integral da resposta, mede tamanho do índice e observa bloqueio real da mesma conta via pg_stat_activity. Nenhum índice, lock ou migration foi alterado no servidor produtivo; a decisão de implantação depende da evidência e dos contratos do MASTER.


### C-P02 · Fechamento da regressão unitária e certificação cumulativa

[48330547109](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48330547109), candidata 47564a6541d0a8d886044d951488ebc9023bd684: os três jobs SUCCESS; V63 595/595, V70, TSC, V99, CE13, PG17, J01–J05, Web, SR01, H01 R4 64/64 e 48/48 gavetas, fidelidade 32 células, histórico/Chromium, export Android e assembleDebug. Não é APK release assinado nem homologação física. A falha da árvore anterior não é reclassificada.

[48332963799](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48332963799), SHA 94f06bc7504b4520eb481dfb054c44becff7c527, SUCCESS, 46 testes dirigidos, TSC, J01 Chromium real e J10 reabertura de IndexedDB em novo processo. Benchmark pareado (24 amostras por cenário, alternado): P50/P95 ms 0 alheios, 1 item 1/1→1/1, 10 mesmo medicamento 11/19→2/4, 10 mistos 10/13→2/7; 10.000 alheios, 1 item 381/405→379/416 (P95 +11 ms, não declarar ganho universal), 10 mesmo 3832/3900→383/399, 10 mistos 3807/3896→382/391. A regressão de duplicar a leitura foi removida; a cauda unitária ainda exige observação. Toda conferência exclusivamente local é executada numa única transação de leitura, inclusive autoridade; casos com prova remota mantêm captura/revalidação distintas e RPC fora da transação. Nenhuma mutação clínica na prévia. Escritores individuais continuam independentes e revalidam cada fato. Incorporados somente os dois blobs focalmente validados, não o workflow/benchmark de laboratório.

C-P04: [48332232504](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48332232504) SUCCESS de execução, 24 amostras por lado em ordem contrabalanceada. Fase B→47564a65 P50/P95 ms: reload autenticado 390,34/436,77→414,65/511,89 (regressão repetida); navegação documentos 247,82/313,39→218,95/271,12; busca 32,33/49,00→30,87/44,95; limpar 125,28/141,28→122,87/130,96; busca offline 26,79/34,51→21,06/33,27. Observações browser: reload auth:user 48→49, REST 25→30; navegação REST 202→295. Contagens não são chamadas SDK completas nem causalidade. O caminho de startup não está certificado como melhoria; investigar isolamento da restauração SDK versus evento inicial. Não rebaixar autenticação, RLS ou gates.

V51: [48331092657](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48331092657) SUCCESS; diagnóstico com 30.001 linhas sintéticas, mesma prova; baseline PL/pgSQL P50/P95 52,690/53,556 ms, índice experimental 0,042/0,101 (novo plano) e 0,128/0,171 (reutilizado); 212.992 bytes de índice. Lock de conta comprovado, não alterado. Readback produtivo somente catálogos: aproximadamente 54 linhas de ledger, RLS ativo. Não criar índice/migração adicional agora porque escala simulada não representa produção; nenhum dado clínico acessado ou modificado. Primeira medição sem ganho e falha de delimitador da fixture intermediária permanecem registradas na PR.


### C-P02/C-P03 · Autoridade indexada e hipótese de inicialização

[48338698751](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48338698751), SHA 68c61b4f7a7caa20bf7a2170f90ea7186b3af3bf: SUCCESS, transporte 27 contratos, dispositivo R5 13, equivalência entre leitura integral e domínio indexado, testes de autoridade/metadata/reconciliação e TypeScript aprovados. O ensaio inicial 48338576677 falhou por proprietário não UUID em fixture de enrollment; a correção foi exclusivamente da fixture, preservando a validação real. O domínio indexado é exatamente o dos classificadores R2/R5: doseLogs, medicamentos, renovacoes e retiradas. Mantém todos os proprietários, linhas malformadas e escopo ausente nesse domínio; nenhuma filtragem por UID. Proteção global de metadados, backup, recuperação, outros consumidores e limites de sessão continuam intactos. Utiliza índice table já existente; sem migration. Benchmark Dexie/fake-indexeddb, 24 amostras alternadas P50/P95 ms: fila sem alheios 0,139/0,437→0,186/0,423; 10.000 alheios 22,711/25,555→0,335/0,452. Não equivale a latência de dispositivo ou ACK remoto. Somente seis blobs certificados incorporados, sem workflow focal.

[48338091689](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48338091689), SHA 5733c38e9a7ee2a60fc4216a25b2e040afaa732f: SUCCESS de execução, oito contratos de corrida de sessão e TSC. Comparação isolada com b797ba34: reload 373,92/425,72→370,62/485,79 ms P50/P95; não demonstrou melhoria de cauda, não incorporar a leitura concorrente getSession. Mantido o bootstrap SDK por evento inicial e proteção de sessão existente. A causa da regressão de reload observada em comparação com Fase B permanece aberta; não alterar contratos estáveis por hipótese não demonstrada.


### Recuperação cumulativa R5 · fixtures de IndexedDB

[48341214549](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48341214549), SHA 49108db285bb425c28f5fee1ea22ed229cc99607: V63 executou os 595 contratos, 593 sem falha; V203 access-reschedule e restore-staging falharam com SchemaError KeyPath table not indexed. Ambas as fixtures construíam syncQueue com apenas id,chave, diferentemente do schema real v62 (índice table já presente e índices compostos). Atualizadas somente as definições de schema das duas fixtures para a declaração v62 exata; nenhuma asserção, regra produtiva, migração ou proteção alterada. A falha original permanece registrada. PostgreSQL, J01 e build Web dessa candidata passaram, visual residual ainda em execução no corte. Exigir nova execução cumulativa com as fixtures corretas.


### C-P04 · Hidratação rejeitada; fechamento focal de integridade do pull

[48341602162](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48341602162) SUCCESS de execução em cdfc0410, 24 amostras por lado e quatro casos residuais de Chromium: reload 396,19/470,79→403,99/484,26 ms P50/P95, sem ganho; hipótese de reutilizar a imagem de perfil não incorporada. Preservados contratos de perfil e onboarding. A regressão de startup frente à Fase B permanece não resolvida; não reclassificar como melhoria.

[48344230983](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48344230983), 9d4dce04: cenários HTTP/Dexie e suites dirigidas passaram; TSC rejeitou chave calculada de UpdateSpec. [48345579072](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48345579072), SHA d9c88847bf22ffb0da23f23f07d3f17805598f58, tree b8f7731954ccee0bcc9dfe72506b3dcd8fa6b57f: SUCCESS, correção de tipagem com alternativas explícitas, V203 e restore-staging (fixtures v62) PASS, recuperação real HTTP, Dexie, fila concorrente, escopo de relações, logout/relogin, rollback por hook de escrita e retry, 35 ingress, 20 CAS visual, 25 residual e TSC PASS. Artefato 16304448484. A sessão invalidada não readquire autoridade no mesmo pull; guardas antes/depois de leitura e escrita, merge de tratamento e Vital recebem a mesma guarda do pull sem nova getUser. Transações existentes preservadas, merges genéricos agora transacionais para rollback da escrita. As três reconstruções históricas positivas revalidam origem e destino por proprietário/pessoa, fila inicial e atual, registro local não sincronizado e dependência antes de escrever em transação. Não removem relações com base em uma resposta totalmente vazia; ambiguidades retêm a projeção afetada e entram em diagnóstico parcial. Não atribuir cura de toda paginação, de todos os consumidores realtime ou de eventual corrida não observada pelo SDK; não é incidente produtivo comprovado. Nenhum dado real lido/escrito. Cinco blobs exatos certificados incorporados, workflow focal mantido isolado. Exigir recertificação integral da nova árvore. Sem migrations, assinatura, merge ou publicação.


### Evidência de inicialização e resiliência do runner nativo

[48346359793](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48346359793), SUCCESS, leitura dos três artefatos pareados existentes sem novo build: Fase B→47564a65, 24 amostras por lado. Diferenças P50/P95 ms: responseStart 0/1,3; domInteractive 3,2/8,0; domContentLoaded 3,2/7,9; loadEventEnd 13,2/73,9; reload autenticado 24,31/75,12. Correlação de loadEventEnd com marcador de prontidão 0,843/0,928, não demonstra causalidade; auth getSession experimental P95 loadEventEnd +54,9 e reload +60,07, perfil experimental +11,1 e +13,47. Não há fundamento para enfraquecer autenticação ou substituir restauração por hipótese; próximo diagnóstico deve separar recursos/CPU/execução e tempo de navegador versus aplicação. Novo benchmark sequencial 48341214549: reload +2,04/+12,77 ms; navegação +15,15/+17,73, busca +1,79/+20,12; limpar -0,28/+0,66, offline -0,21/-0,37. Não implica melhoria universal nem atribuição causal. Nenhuma informação produtiva usada.

48341214549 visual-export: J01, Web, SR01, H01 64/64 e 48/48 gavetas, fidelidade, histórico, export Android, bridge e patches PASS. Compile Android debug APK FAILURE: Maven Central respondeu HTTP 429 para dependências Gradle. Não reclassificar como compilação aprovada. Aplicada resiliência exclusivamente ao workflow de laboratório: cache de dependências Gradle com chave derivada das dependências/configuração bloqueadas e retry limitado a até três tentativas somente diante da assinatura 429 observada. Sem mirror, troca de versões, --offline, reaproveitamento de APK, assinatura, publicação ou relaxamento de gates. Cada tentativa registra log e remove APK anterior; exit 0 exige compilação real e APK não vazio. Se o limite persistir, job falha. Workflow executando em branch isolada de engenharia; build produtivo não alterado. A nova árvore de aplicação continua exatamente igual a dff55132; execução cumulativa anterior preservada quando ativa, uma execução ainda pendente pode ser substituída pela mais nova na mesma concurrency group.


### Fechamento focal de completude e medição independente de inicialização

[48348885791](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48348885791), SHA e48bd6a789dd562e9379778780ed8ed92ee9dfc8, tree cfaa861b784fc1ac9cc833cc8c938ad705a890f7: SUCCESS, cinco casos de completude/retry, três provas anteriores de escopo/fila/sessão/rollback, 35 ingress, 20 CAS, 25 residual, V203, restore-staging e TSC. Leitura de relações exige count exact e identidade não vazia/sem duplicidade, inclusive primeira e segunda leitura M105; mantém limite conservador anterior de 900. Resposta parcial, count ausente ou aresta inválida preservam vínculos e fila e marcam diagnóstico incompleto. Não confundir completude individual com snapshot remoto entre requisições ou paginação implementada. A contagem pode ter custo adicional em grande volume; sem alteração de SQL, sem intervenção produtiva. Incorporados exclusivamente os dois blobs certificados.

[48348151777](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48348151777), SHA 508c6916ae41a32cab8ff18691fe3d2a91a1ae23, SUCCESS, comparação contrabalanceada Fase B 86660d32 versus candidata 86c467b8 com 24 amostras por lado, Chromium estático e fixture sintética. Prontidão independente da espera load: nav visível P50/P95 290,15/373,60→304,20/349,50 ms (+14,05/-24,10); duas animações subsequentes 325,75/406,20→335,85/377,10 (+10,10/-29,10); loadEventEnd 247,85/325,10→260,25/304,40 (+12,40/-20,70); long tasks 165/208→176/185; script CPU 72,503/95,618→73,304/93,034; TaskDuration 340,206/432,500→351,601/408,578; scripts 52/55 iguais, decoded bytes +4.039, aproximadamente +0,106% da mediana; quatro fontes, transfer bytes zero por cache. A regressão de cauda anterior NÃO se reproduziu com o marcador independente nesta amostra; mediana permanece modestamente maior. Não declarar melhoria universal, causalidade ou startup físico. Hipóteses de duplicar getSession e trocar hidratação já rejeitadas. Encerrar investigação causal especulativa nesta árvore, preservar segurança e encaminhar ao MASTER a divergência de metodologia e trade-off P50/P95; não mascarar mediana. Requer certificação cumulativa da árvore final e homologação física distinta. Gate V63 na intermediária 0f3f0855 [48343656080](https://github.com/alefe-redes-computadores/vault-app/actions/runs/48343656080): 595/595 zero falhas, V70, TSC, PostgreSQL, Web, SR01, H01 geometria/fidelidade, Chromium/histórico PASS; Android ainda em execução no corte. Nenhum merge/publicação autorizado por esta evidência isolada.
