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
