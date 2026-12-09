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
