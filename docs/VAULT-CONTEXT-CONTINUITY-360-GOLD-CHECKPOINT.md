# Context & Continuity Intelligence — registro cumulativo de engenharia

Data: 2026-12-04. Autoridade: mandato de engenharia do proprietário e adendo constitucional Guardian XII MASTER. **HOLD de integração e promoção produtivas.** Este documento é técnico e não pertence à interface cotidiana.

## Identidade e preservação

- Base imutável: `f5685e4999cecd8917e8c268e40d9b9b9c1c607e` (tree `3721e82f31c731ed2e6a6d2d935aaf2436e9d00c`).
- Candidata de código e testes: `8a89cb10f6ac0ad3e429ba463787f5feab2a5a01` (tree `815a12d7477a46d50bbf1b7a55f58f0f3aa9373e`).
- Branch de engenharia: `vault/context-continuity-360-gold`; gate: `vault/fastlane/context-continuity-360-gold`.
- APK sintético separado: `vault-lab/context-continuity-apk`, commit de workflow `f5b88b3ca44bd520aad776e96fa7e589b72d3bff`; o job faz checkout da candidata exata, não de sua própria árvore. Sem credenciais ou assinatura produtivas. Identificador Android com sufixo .contextlab; sem substituição da instalação oficial e sem promoção.
- Nenhuma escrita em banco produtivo, merge em main, publicação de release ou alteração de flags produtivas foi autorizada nesta etapa.

## Matriz funcional e garantias

| Área | Implementação e evidência exigida |
|---|---|
| Receita e documento | `lib/health-intelligence/prescription-lifecycle.ts` usa identidade de conta, pessoa, medicamento e dosagem, vínculo explícito e metadados documentais; validade desconhecida permanece desconhecida. |
| Histórico e versão | Reutiliza vínculos A1 de substituição/renovação, estados declarados do documento e aquisição vinculada a retirada realizada; não deduz dispensação, saldo reutilizável, validade legal ou resolução clínica. |
| Reposição e planejamento | A aquisição reconhecível como futura no momento de criação permanece planejamento após sua data; não entra em gasto ou estoque. Reutiliza Retirada para compromisso com origem explícita e recebimento vinculado. Guarda de edição evita transmutação de receita/plano/recebimento. |
| Consumidores | Home, Hoje, lista/detalhe de medicamentos, renovação, prontidão, previsão, continuidade, care plan e reconciliador/agenda consultam a mesma evidência. O prazo explicitamente configurado mantém precedência. Plano transferido deixa de gerar lembrete legado duplicado. |
| Home e contexto | Reutiliza HomeViva, área clínica, Brain e ação primária canônica. Dois slots, automático/híbrido/fixo, identidade de posição, rotas reais e ícones existentes, BottomSheet de preferências. Sem substituir urgência clínica pelo uso de atalhos. |
| Aprendizado | Somente uso dos acessos categorizados na Home, por conta/pessoa e dia distinto, no dispositivo: janela de 14 dias, promoção a partir de 3 dias e vantagem de 2 dias, decaimento e reset. Sem URLs clínicas, identificadores de registros, inferência de tratamento ou envio de telemetria. |
| Preferências | Campo no settings existente, revisão e CAS independentes por pessoa, fila, recibo compatível com a revisão solicitada ou revisão válida posterior. SQL isolado em `sql/context-continuity-home-preferences.lab.sql` usa autoridade canônica; não aplicado em produção. |
| Qualidade | Adendo cumulativo: não remover gates históricos, não reintroduzir identidade paralela, códigos técnicos cotidianos ou inferências clínicas. H01 canônico mantido intacto. |

## Evidências de execução

- Run [47353818441](https://github.com/alefe-redes-computadores/vault-app/actions/runs/47353818441), SHA `d47cbba81abeb9ec0335a2f7f8df383392b24645`: três jobs PASS. Contratos dirigidos (42 asserções, compatibilidade de settings, harmonia Home e contratos V281/IA20), Chromium real da Home/BottomSheet/IndexedDB/outbox local, persistência após reload, isolamento, rotas, decaimento e geometria em 320/360/390; PostgreSQL 16 real com papéis sintéticos, RLS, CAS e revisões; exportação web real com 157 páginas de origem, 159 HTML e matriz H01 canônica 32/32 em 320/360/390/430, Legacy/Premium, escala 1/1,25, compact/comfort.
- Run [47353818322](https://github.com/alefe-redes-computadores/vault-app/actions/runs/47353818322), mesmo SHA: TypeScript PASS, V63 593 executados/3 falhas. As falhas eram expectativa histórica de transformação temporal de compra e marcadores estáticos do helper anterior. Foram mantidos os três scripts, adaptados os marcadores e ampliado V222 com dia planejado, dia posterior e recebimento explícito separado, incluindo valor zero do plano.
- A comparação entre `d47cbba8...` e a candidata `8a89cb10f6ac0ad3e429ba463787f5feab2a5a01` confirma alteração exclusiva dos três scripts de testes: `test-p15-r9-r4-evidence-home-fenix.cjs`, `test-v222-continuity-avatar-experience.cjs`, `test-v286-planned-purchase-native-agenda.cjs`. Não há delta de produto nesse commit.
- Reexecução candidata: [gate 47354989106](https://github.com/alefe-redes-computadores/vault-app/actions/runs/47354989106), [laboratório 47354989127](https://github.com/alefe-redes-computadores/vault-app/actions/runs/47354989127). Laboratório concluído: targeted, postgres e H01 PASS, 32/32. Exportação web SHA-256 5468d74daa3dd9988a1aa91571c9310bad5be0f68a25b6a1a7e975103a6cb7b0. Artefatos [geometria 15853155003](https://github.com/alefe-redes-computadores/vault-app/actions/runs/47354989127/artifacts/15853155003) e [H01 15852612083](https://github.com/alefe-redes-computadores/vault-app/actions/runs/47354989127/artifacts/15852612083). Gate integral concluído com `V63_COLETA_INTEGRAL_APROVADA | executadas=593 | falhas=0`, `V63_V70_CANONICO=PASS`, `TSC=PASS`, `FALHAS=0` e `RESULTADO=GATE_INTEGRAL_APROVADO`. Os três contratos históricos corrigidos passaram.
- Build Android isolado: [47355361768](https://github.com/alefe-redes-computadores/vault-app/actions/runs/47355361768), concluído PASS. `STATIC_EXPORT=ANDROID_PASS` (157 páginas de origem, 160 HTML, zero server artifacts, zero source maps; digest estático `b287a25210d627e5efa3e32d97433deea4179e5d33ead6d40aa3a2a36fcd8c35`), Gradle `BUILD SUCCESSFUL`, verificação de assinatura e package `com.alefejohsefe.vault.contextlab` concluídas. [Artefato privado 15851822034](https://github.com/alefe-redes-computadores/vault-app/actions/runs/47355361768/artifacts/15851822034), ZIP 19.827.065 bytes, contendo APK e identidade/digest. Não é APK oficial; não comprova sincronização com produção nem atualização sobre versão instalada.

## Limites de certificação e decisões explícitas

1. Dados legados sem timestamp de criação confiável não permitem distinguir todos os planejamentos antigos de recebimentos por inferência. O prefixo de data registrado é usado deterministicamente; não se inventa fuso horário, confirmação ou migração histórica. A reconciliação de casos ambíguos exige evidência real.
2. O aprendizado implementado é dos acessos da Home, não monitoramento global de navegação ou aprendizado clínico. Preferências sincronizáveis e aprendizado local são intencionalmente distintos.
3. O laboratório Chromium usa DB sintético e mocks de transporte/serviço não relacionado; PostgreSQL valida a operação real em ambiente descartável, mas não certifica PostgREST produtivo nem sincronização entre dois dispositivos físicos.
4. A cobertura H01 é a matriz canônica de fidelidade, não alegação de execução de todas as jornadas M01–M10/J01–J16. A redação integral individual dessas jornadas não está disponível neste registro; não atribuir aprovação a cada número sem conferência da fonte.
5. A compilação sintética separada é decisão de contenção: identidade distinta e assinatura debug efêmera, sem caminho de promoção. A ferramenta disponível não oferece workflow_dispatch para o build oficial. Nenhum segredo deve ser extraído ou mecanismo de revisão contornado.
6. Esta certificação não substitui homologação física de teclado/IME, safe area nativa, alarmes, sincronização APK/PWA e testes das jornadas reais completas.
7. Reconciliar por diff os arquivos compartilhados com CORE Sweep, PharmaLens e Cloudflare Edge antes de qualquer integração. Não assumir compatibilidade com branches não integradas ou ainda em evolução.

## Sobreposições verificadas no repositório, sem alteração das outras branches

Comparações contra a base comum em 2026-12-04:

- CORE Sweep SHA `02026a1f313a03a723811212e7c896606d576361`: 28 arquivos, sobreposição com Hoje (`app/hoje/page.tsx`) e `hooks/useSyncQueue.ts`. Conservar revisão/autoridade de doses e ack/CAS por pessoa; revisar as duas intenções, não escolher automaticamente o arquivo inteiro de uma branch.
- PharmaLens F06 SHA `605ccd315d64241f02a36e7aff3cca16d8dc040a`: dois arquivos, nenhuma sobreposição de caminho na comparação. Isso não certifica compatibilidade indireta.
- Edge R5 SHA `d7b8322ddd68bf8c33130a237b6c48a5980ac55c`: história divergente da base (3 ahead, 4 behind), sobreposição em lista/detalhe de medicamentos, `hooks/useSyncQueue.ts` e `lib/types.ts`. Não confundir diff contra a base com conflito textual; exigir revisão de contratos semânticos e de origem antes da integração.

## Retomada, integração e rollback

- Ler os três runs e seus artefatos, conferir conclusões e SHA. Não executar novamente suites aprovadas sem delta material.
- Preservar a árvore candidata; se houver falha, identificar contrato e corrigir a causa em commit novo, nunca ocultar saída de erro ou remover proteção histórica.
- Após eventual integração autorizada, comparar com base real e executar gates afetados no SHA integrado. A migração settings deve passar revisão, ambiente de teste e política RLS/CAS; implantação não faz parte deste HOLD.
- Rollback de engenharia: reverter commits identificados em nova revisão, sem force-push, sem reset da main, sem apagar registros clínicos. Se SQL for autorizado futuramente, plano de rollback deve preservar preferências e filas pendentes.
- Retomada direta: git diff --check BASE HEAD; npm run test:release; node scripts/test-context-continuity-360.cjs; workflow de laboratório isolado. Nenhuma etapa de produção até autorização explícita.

**Resultado da candidata isolada: gates automatizados executados aprovados.** Homologação física, jornadas não certificadas individualmente, SQL/PostgREST integrado e compatibilidade com as demais engenharias permanecem pendências antes da aprovação de produção. **Estado de publicação: HOLD.** Não confundir build, teste, artefato, homologação física e promoção.


---

## Sucessão terminal Guardian XII — 04/12/2026

Estado de produto: HOLD; nenhuma publicação, merge em main, SQL produtivo, credencial nova ou mudança no laboratório Edge. Main confirmada `f5685e4999cecd8917e8c268e40d9b9b9c1c607e`. Candidata recebida `2749a0c6e47b560c0ef3767f49b2644f0ad259ee`, tree `4a4c4b14a1933b1b1fe21c91c5c5e57aa080f784`.

### Identidades e evolução

- `e388b8cfc9625e482389e813f2625964ed59ec11`: contrato V300 adaptado à seção documental, preserva posição da identidade, CTA clínico e fornecimento.
- `a1c2ba25c8c6a4bf4ddd2b75488047994ff1bd7d`: aquisição vinculada a documento isolado por identidade explícita, conta/pessoa/medicamento/dosagem, data e quantidade; utiliza transação e aquisição existentes.
- `e8b813d3aa0d7745647a236237f12d49b9382115`: fatos existentes de rotina, reagendamento, recebimento e desfecho declarado alimentam seleção de atalhos; não persistir conteúdo clínico nem presumir resolução por ausência.
- `f60a805625bd1bc407354bdb49104e3ac3ff01f3`: história de planejamento preservada após conclusão e reset resistente à virada UTC; IA20 P4 preserva comportamento e acrescenta promoção/decaimento.
- `1abc23084f5ea79822ee7ce033f3816e57210e0d`: propriedade documental usada antes de agendar alarme legado, preserva plano futuro distinto, navegação restrita, fingerprint discreto e limpeza de aviso especial.
- **Candidata funcional** `d76af8b3cf476aa50446b4f51c065cd2d710ea06`, **tree** `adfead9a8c0ba0d5753314846e5ead162b16eccb`: reutiliza `medicationLifecycle360` para encerrar contexto de curso explicitamente declarado, sem tocar em doses.
- `8ae42e6dad9eacf2c6bd743ebc181512af6e54e1`: preparação de migrações para revisão, duas cópias versionadas com os mesmos blobs aprovados, fora de deploy automático.
- `534197047b87869ed275a6e6529fb100b48ba385`: V242 preserva navegação/identidade/ação e verifica a privacidade nova. Comparação com `d76af8b3...` confirma somente quatro arquivos: um script de teste e três arquivos de revisão SQL, **nenhuma alteração em app, componentes, libs, hooks, runtime, build ou configuração de produto**. Não restaurar o título sensível para satisfazer contrato histórico.

### Evidência cumulativa e limites

- 47369073554: TypeScript PASS; 593 executados, uma falha V300 por condição textual antiga. 47369073717: targeted, PostgreSQL e H01 aprovados no checkpoint recebido.
- 47372502379: TypeScript PASS; 593 executados, uma falha IA20 P4 pela variável textual anterior. V300 aprovado. 47372502499: PostgreSQL e H01 PASS; targeted parou no marcador IA20 após contratos novos.
- **47374183204**, candidata funcional d76: targeted **PASS**, inclusive IA20 P4 53 verificações, Home Harmony 32, contratos de ciclo de vida, adapter nativo sintético, configuração, Chromium real em 320/360/390, IndexedDB/outbox/persistência e isolamento. Artefato 15860788535. PostgreSQL **PASS**, guard CAS, RLS, revisões, conflito, titular, legado e novas políticas. H01 **PASS 32/32**, artefato 15860423010; export web real 157 páginas/159 HTML, digest d851cb6112d15e01b3f1b1ef1bea521d507c69eaeb222c32cd6509be4aad5361.
- **47374182948** d76: TypeScript PASS; V63/V70 593 executados, 592 aprovados, uma falha V242 por exigir literal de título anterior. Correção apenas no contrato, sem restaurar texto sensível. Gate integral isolado 47375797121 na revisão 534197..., sem repetir Chromium/Postgres/H01 em bytes de aplicação iguais.
- **47374514162**: workflow APK lab 35248d7945fa82404479e803f637670d3047b1aa faz checkout explícito de d76 e verifica tree adfead9a. Export Android passou na primeira tentativa; Gradle foi bloqueado por HTTP 429 Maven Central, antes de assinar. Uma nova tentativa somente do job falho, sem alterar código/dependências ou assinatura. Ver conclusão do job 145189319854 antes de afirmar binário gerado.

### Matriz de fechamento R01–R07

| Frente | Evidência disponível | Limite real |
|---|---|---|
| R01 | Fatos por categoria e titular, janela 14 dias/3 dias distintos/vantagem 2, reset, decaimento, contexto fechado por declaração canônica, Chromium e H01 | Não infere evolução clínica nem testa semanas de utilização humana real |
| R02 | Relacionamento explícito em formulário e transação existente; contratos positivos/negativos de aquisição, receita independente, quantidade, conta/pessoa/dosagem, documento distinto e cancelamento | Não afirmar que saldo restante foi dispensado. Jornadas completas com dados reais e backend autenticado ainda não homologadas |
| R03 | Projeção e reconciliação de identidade, preferência individual, silêncio, reagendamento, deduplicação, privacidade, troca de conta no adapter; Chromium valida persistência | Adapter sintético não é entrega física de alarme; verificar bloqueio, reinício, Android e permissão reais |
| R04 | PostgreSQL descartável real e scripts versionados em sql/migration-candidates, blobs 59b90f39cb30527c61fa1c4295ca8e5edd1780c5 e 716be85005f6d2d10bbd3e0f27fa2ebcdc00a2ae | Não existe branch de desenvolvimento encontrada no Supabase principal; Edge reservado. ACK/PostgREST reais não certificados. Não aplicar SQL produtivo |
| R05 | H01 32/32 e Chromium contextual aprovados; gate histórico novo em avaliação | Nenhuma afirmação individual para todos M01–M10/J01–J16 sem especificação e evidência; não equivale a QA física integral |
| R06 | Comparação de arquivos e trechos das frentes paralelas fixadas abaixo | Não houve integração de branches nem execução de gate sobre árvore combinada |
| R07 | Export Android da árvore exata; tentativa Gradle separada | APK lab debug, backend sintético, não substitui APK instalado nem homologação física |

### R06 — sobreposição revisada por trechos (sem merge)

Base main f5685e4. Pontos fixados novamente em 04/12: CORE `9054e24844cc25c3551e498396ce389b834e6eea`; PharmaLens `68153fd11fabfd3b842c4019563fe9c578ced3bc`; Edge `d7b8322ddd68bf8c33130a237b6c48a5980ac55c`. Comparação de alterações por linhas dos arquivos compartilhados:

- Hoje: a única inserção coincidente com CORE é o bloco de imports (`useDocuments` vs `operationFeedback`); conservar ambos. Demais alterações de Hoje são distintas; conservar revisão/autoridade das doses e acesso documental.
- Detalhes medicamentos: CORE muda unidade de dose; Pharma/Edge reforçam `useAuth` + `scopedMedication` por conta/pessoa/id; Context adiciona continuidade/CTA. Trechos distintos; não substituir página inteira.
- Lista medicamentos: Pharma/Edge distinguem conhecimento documental, aplicabilidade e conferência; Context projeta ciclo de receita. Trechos distintos, manter dois conjuntos.
- Nova aquisição: CORE reinicializa conversor pela identidade e unidade; Context valida vínculo de documento dentro da transação e interface existente. Trechos distintos.
- Providers: CORE normaliza rotas, entrada autenticada, onboarding e contagem após pull do titular; Context valida identidade da receita e rota pós-biometria. Trechos distintos; preservar ambos e testar conjuntamente.
- useSyncQueue: CORE apresentação de erros; Edge canário seletivo de anexos; Context ACK de revisão Home. Trechos distintos, não expandir canário para produção.
- lib/types.ts: Edge tipo edge_attachment_lab; Context prefs/documentos. Trechos distintos.
- Esta análise é comparação de fonte, não certificado de merge automático: Edge possui história divergente, e dependências indiretas precisam do gate integrado. Não importar Edge lab ou credenciais para produto.

### Critério de saída

Separar candidato funcional, atualização de contrato, scripts de revisão, compilação, homologação física e autorização de promoção. Estado produtivo HOLD. Não declarar GOLD final de produção com ausência de transporte autenticado, física ou gate integral inconclusivo.

## Fechamento da certificação laboratorial — 04/12/2026, 13h29 BRT

- Gate final [47375797121](https://github.com/alefe-redes-computadores/vault-app/actions/runs/47375797121), job 145190422876, revisão 534197047b87869ed275a6e6529fb100b48ba385: SUCCESS. Logs: `V63_COLETA_INTEGRAL_APROVADA | executadas=593 | falhas=0`, `V63_V70_CANONICO=PASS`, `TSC=PASS`, `FALHAS=0`, `RESULTADO=GATE_INTEGRAL_APROVADO`. V300, IA20 P4 e V242 corrigidos por preservar comportamento e autoridade, sem restauração de apresentação antiga. H01 32/32 e Chromium/PostgreSQL permanecem válidos sobre d76af8b, sem alteração de runtime na revisão de certificação.
- APK laboratorial [47374514162](https://github.com/alefe-redes-computadores/vault-app/actions/runs/47374514162), segunda tentativa job 145189319854: SUCCESS. Export Android 157 páginas/160 HTML; SHA256 do export 91364794751867f58595a6ed525d92dc98e9a2b52f04fa39b83cd5d7450f944c. Gradle BUILD SUCCESSFUL, assinatura verificada, pacote com.alefejohsefe.vault.contextlab, versionCode 1, versionName 1.0. [Artefato 15860823592](https://github.com/alefe-redes-computadores/vault-app/actions/runs/47374514162/artifacts/15860823592), ZIP 19838079 bytes, SHA256 do ZIP bcd1590662af4cbee462627bb16f2bfb8151bbfbb7d0fcbf1da3838601f5eb05. Contém APK, identidade, certificados e hash do binário. Build da candidata funcional d76af8b3cf476aa50446b4f51c065cd2d710ea06 / tree adfead9a8c0ba0d5753314846e5ead162b16eccb. APK debug isolado, backend sintético, não atualização da instalação oficial.
- Estado: **CANDIDATA LABORATORIAL APROVADA — HOLD PRODUÇÃO**. Permanecem homologação física de alarmes/permissões/reinício e jornadas reais, transporte autenticado com ACK/reconciliação, comprovação individual das jornadas sem evidência suficiente e certificação combinada com as frentes paralelas após coordenação. Nenhum SQL produtivo, deploy Vercel, merge ou promoção executado. Não se confunde aceitação pelo adapter com entrega física observada.
