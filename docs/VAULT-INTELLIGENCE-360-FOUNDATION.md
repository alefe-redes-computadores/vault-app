# Intelligence 360 Foundation

Base independente `568f9d9663dff2a2067dd795207f077ea8380360` da main. Branch `vault-lab/intelligence-360-foundation`. Organization PR #45 continua em `7841e9d56c9aea9d1d53a322a6a6c361aa7e1a44` em HOLD. O delta funcional verificado está no commit `59a6f7860d583c392a6c945a1ef830b435c553d4`, árvore `2621ac1901eabe2585e059770097945429b57785`.

## Fontes recuperadas

- `VAULT-INTELLIGENCE-360-MANDATO-MESTRE.md`, cópia original dentro de `VAULT-GUARDIAN8-CONTINUIDADE-20261129.zip`.
- `VAULT-INTELLIGENCE-BY-DEFAULT-360-CONSTITUICAO-V1.md`.
- Pacote Guardian VIII com Estado Mestre, Macro02/H01, Experience, MED360, Macro03, PharmaLens e caderno visual.
- Histórico do repositório em `docs/M96-BRAIN-V5-1-CARE-EPISODES.md`, `docs/M97-BRAIN-CORRELACAO-EVOLUCOES.md`, `docs/VAULT-M153-P6-EXPLICABILIDADE-360.md` e trilha CI360.

## Autoridades e consumidores

| Domínio | Autoridade atual | Consumidores e fronteira da Foundation |
|---|---|---|
| Brain e contexto | `HealthIntelligenceContext`, `lib/health-insights.ts`, ledger `brainV5AlertLedger` e hook `useBrainV5Alerts` | Brain Central, Home, Hoje, Avatar. Novo consumidor somente no dossiê central. |
| Inteligência medicamentosa | Autoridades de `lib/medication-catalog`, `lib/medication-intelligence` e `medication-safety.ts` | H01, gavetas, detalhes e Brain. Mantém independência por atributo e as referências existentes. |
| Rotina, adesão e Central de Doses | `dose-slot-authority`, `lib/dose-premium`, `brain-evidence-window-ci360.ts` | Hoje, Central e resumo de evidências. Gen2 preservada. |
| Tratamentos e estoque | `medication-continuity.ts`, autoridade de estoque e vínculos de medicamento/tratamento | Continuidade, retornos e dossiê. O vínculo explícito pode ser apresentado sem nova correlação clínica. |
| Fornecimento | `lib/health-supply`, `withdrawal-evidence-p6.ts`, `supply-insights.ts` | Retiradas e planejamento operacional. Nome da retirada somente por ID já registrado e escopo confirmado. |
| Documentos e receitas | `care-document-readiness.ts`, `clinical-document-review-p6.ts`, planejamento de prescrição e repositórios existentes | Relatório, detalhe e renovação. Tipos documentais demandam contratos de identidade mais precisos antes de novos consumidores. |
| Registros, episódios e longitudinal | `care-episodes.ts`, `care-cross-correlation.ts`, `clinical-longitudinal-evidence-p6.ts`, `pattern-timeline-m113.ts` | Brain, histórico e relatórios. Dossiê apresenta relações confirmadas, sem interpretação por texto, proximidade ou silêncio. |

## Contrato entregue

`projectBrainEvidenceContext` projeta leitura do snapshot existente da conta/pessoa e do alerta já selecionado. Resolve referências por tipo e ID, exige uma linha única no mesmo escopo e preserva registros sem vínculos resolvidos. Diferencia a última mudança material da análise, a janela declarada pelo produtor e a ausência de dados. A marca de 30 dias é um rótulo de interface e deixa a prioridade, o estado do alerta e as fontes sob suas autoridades atuais. Evidência textual presente não implica validação clínica.

A Central usa a comparação temporal estrita em filtros limitados. Timestamp inválido ou futuro não satisfaz uma janela de recência, mas os filtros sem período mantêm o registro acessível. Sinais históricos encerrados ficam individualmente acessíveis. A chave de jornada preserva tipos e conjuntos de IDs explícitos, agrupando sem fundir evidências. Vínculos ambíguos permanecem independentes. O dossiê informa proveniência temporal e entidades em seção recolhível.

Arquivos de produto: `app/inteligencia/alertas/page.tsx`, `components/vault-intelligence/BrainV5DetailSheet.tsx`, `hooks/useBrainV5Alerts.ts`, `lib/health-intelligence/brain-evidence-context.ts`, `lib/health-intelligence/brain-v5.ts`. `vercel.json` desabilita deploy automático somente da branch de laboratório.

## Verificação e limites

Sobre a árvore de produto verificada:

- `tsc --noEmit` e `git diff --check` aprovados.
- V63 em coleta integral 593/593, zero falhas. SHA-256 do log local `b790c3d435b0bbe711e22ee2ecd941a4920c9eb0348778321f117add2c877a27`. V70 Final e M64 702 aprovados dentro da coleta.
- Contratos V245, V246, V250 e Brain V5 Completion aprovados.
- Diff vazio contra a base em `lib/dose-premium`, `lib/sync`, `supabase`, `android`, `app/globals.css` e listagem H01.
- A Action [46464446389](https://github.com/alefe-redes-computadores/vault-app/actions/runs/46464446389) executou contrato direcionado, build e export web em `b19fc643a09c9f5d6e147ae9be04c406c558b976`, árvore `3495402b56840b04738ef1869b09e56fbc0dcefa`. Resultado: 157 páginas exportadas, SHA-256 do artefato web `a26dce616edd895b02ea8bb4a25a16181226ebeaec72365c1962da231b8436d2`.
- O commit posterior altera apenas este documento. A prova de interface é renderização estática do componente. Navegação Chromium ponta a ponta e Android físico desta frente permanecem abertos.


`node scripts/test-intelligence-360-foundation.cjs` cobre datas com offset, dia inválido, data futura, vínculos homônimos, conflito de ID, os dois recortes de isolamento, tipos distintos, ordem de conjuntos, ausência de mutação e HTML do dossiê real. O teste renderiza React estático. A certificação física Android é separada.

Fontes externas continuam sob controle dos produtores. O ledger atual registra mudanças materiais e não registra a última reavaliação de todos os produtores. Frescor de avaliação, fato clínico, hipótese, inferência e fonte documental precisam de proveniência tipada por produtor. A ausência de atividade não estabelece resolução clínica. Não há mudança na política de transições do ledger neste checkpoint.

Próximos passos: contratos tipados de proveniência por fonte e ação, validar escopo documental, revisar critérios de ciclo de vida no ledger, adoção gradual em Home/gavetas/fornecimento e homologação Chromium e física da fronteira implementada. Macro03 e PharmaLens seguem em HOLD. Integrações futuras devem apresentar IDs, versão, escopo e proveniência via suas autoridades. A Foundation permanece sem migrações e sem alterações em H01, Gen2, notificações ou bancos produtivos.

## Rollback

Para reverter a implementação na branch isolada, reverta primeiro `59a6f7860d583c392a6c945a1ef830b435c553d4` e depois `ef7aeabaf303402af9fc8dea9a7752d5975bd89f`. O checkpoint documental pode permanecer. O patch é reproduzível com `git diff --binary --full-index 568f9d9663dff2a2067dd795207f077ea8380360 HEAD` e o reverso com `git diff -R --binary --full-index 568f9d9663dff2a2067dd795207f077ea8380360 HEAD`. Merge, deploy e publicação permanecem em HOLD.

## Continuidade R2 — 30/11/2026 (código preparado; certificação pendente)

I01: projeção por item; cadastro vinculado confirma existência apenas, documento não comprova conteúdo/validade, comparação estruturada é observação calculada, fonte externa é referência declarada, texto legado não possui tipo comprovado. Inferência sustentada e hipótese são categorias reservadas para futuros produtores tipados; não inferidas por palavras. I02: primeira detecção e mudança material separadas de evento, criação e avaliação (não disponíveis no ledger). I03: estado, recorrência do sinal e adiamento são metadados, não resolução clínica. I04: documentos e renovações por tipo/ID e escopo; ambiguidades não resolvidas. I05: contexto usa destino interno declarado, motivo e limite, sem ação médica. I06: agrupamento anterior mantido, nenhuma fusão de evidências. I07: somente dossiê e proteção de escopo do seletor; demais consumidores pendentes. I08: tipos preparados; Macro03/PharmaLens HOLD. Não se atribui resultado de Action anterior ao novo código.

A política existente de reconcileBrainV5 encerra sinais ausentes em uma coleta completa; resolução manual também altera o ledger. Não distingue no histórico se o encerramento foi automático ou manual, nem comprova resolução clínica. Não alteramos a política. Sobreposição com Organization: app/inteligencia/alertas/page.tsx e vercel.json; reconciliar semanticamente e recertificar, mantendo PR45 intocada. Rollback seletivo: reverter R2 na branch experimental ou retornar ao checkpoint original por nova branch, nunca sobrescrever a main.

R2 first attempt 46467353601 failed before tests: checkout depth 1 did not contain base for git diff --check (fatal bad object). R3 fetches full history; added strict civil time checks, account guard for reconciliation, scope reset/deep-link guard and lab-only Chromium harness. Browser uses real exported page and loopback synthetic account; no production data, no clinical writes. Browser profile isolation uses a separate synthetic authenticated context, not an in-session profile switch. Certification pending.

## R4 — continuidade GO FINAL
R3 Action 46467910839: V63 593/593, TypeScript, V70 Super/Final, M64 702, Brain Completion, build e export web passaram; Chromium falhou no retorno do medicamento à Central (regressão real); Android foi pulado. Artifact 15401359287, digest cd12948245bb400472596f127d3f19dd0d458c3783a4a1abfa847da0b0913235, expira 30/12/2026 UTC. R4 corrige com withReturnTarget para a Central e insight exato. Acrescenta contrato aditivo de evidência declarada pelo produtor no HealthInsight e snapshot Brain existente; adoção em availability e recorded-dose-routine, classificação explícita de observação calculada, referências de DoseLog e relações de fornecimento/ciclo resolvidas por escopo. Não altera prioridade, escritor clínico, política de encerramento, fingerprint histórico ou banco. A autoridade do produtor é validada por allowlist de adoção desta etapa; não inferir tipos de texto. Testes e R4 pendentes. Ainda não há paridade universal, nem evidência de resolução clínica. Merge HOLD.

## R5 — expansão incremental
Contrato readProducerEvidence compartilhado, valida versão/natureza/identidade dos quatro produtores adotados e rejeita metadados malformados. Fornecimento e longitudinal declaram referências tipadas sem fundir eventos. Recibo M119 (consumidores existentes da explicação) mostra proveniência do produtor, sem tratar IDs declarados como validados. Ledger registra motivo de encerramento prospectivamente, com estado clínico sempre não estabelecido; legado permanece desconhecido. Identidade material compara evidências tipadas apenas quando ambas as versões possuem metadados, sem transformar a adoção do contrato em novo acontecimento. Retorno usa contrato canônico. Longitudinal não inventa meia-noite para horário ausente; contexto restringe conta quando informada. Não altera H01, dose writer, Macro03/PharmaLens. Certificação pendente. Ação em lote da jornada permanece autoridade V246, não confundir agrupamento com dedup semântica. Mandato mestre original (20 capítulos no MD extraído) exige ainda normalização semântica de sintomas, conhecimento farmacêutico por atributo, preparação de consultas, atualização de fontes e consumidores universais; não reivindicar Gold integral pela aprovação desta Foundation.

## R6 — adoção contextual sem novo motor
O seletor canônico selectContextualHealthInsights usa contexto autenticado quando fornecido, exige identidade única e resolve referências declaradas por produtor. Consulta agendada recebe assuntos para discussão apenas de medicamentos diretamente vinculados e resolvidos; não infere especialidade ou vínculo clínico. Dedup de repetição do mesmo insight pelo ID existente, sem fundir acontecimentos distintos. Gavetas/detalhes que já usam HealthInsightSheet ganham o recibo M119, destino canônico seguro e proveniência declarada; preparação de consulta inclui fonte e limite no resumo existente. A classificação lexical de sintomas é conservadora (aliases exatos, ambiguidades/negação/terceiros não promovidos), não altera identidade, não gera alertas e não deduz diagnóstico. Os textos e registros originais permanecem intactos. Não implementa correspondência de bula sem dados estruturados e aplicabilidade: MedicationReference atual não possui campos de reações adversas estruturadas; a integração depende de contrato verificável da frente PharmaLens DATA-ONLY. Não afirmar resolução plena de sintomas livres, cobertura universal nem ciclo clínico completo. R6 ainda necessita certificação na árvore exata. Macro03 e PharmaLens intocadas.

## R7–R9: auditoria e adendo Guardian
R4 Chromium aprovado (artifact 15404630565, SHA256 527e0295dafa320456db921e4da9f2ca65ec403dfdf55b79aabdeeed274f016c); export Android compilou, gate rejeitou ambiente Web. R7 corrige ambiente Android do verificador, preserva regra de validação. R5/R6 falharam V63: P15 R8 R4 não carregava brain-provenance real, V61 exigia filtro explícito, V224 rejeitava novos imports. R8 executa dependência real do ledger e conserva V61; ambos contratos direcionados passaram em 46472855191. R9 corrige carregador V224, sem excluir assertivas. R7 acrescenta segurança (fato e hipótese separados), consulta futura por data válida e ID único, dedup exata, proteção reativa de escopo e relações tipadas no agrupamento. R9 aplica guard semântico ao motor existente e longitudinal, conserva narrativa e mencões com polaridade/temporalidade/terceiros, exclui relatos mistos/incertos da contagem automática; vocabulário conservador, não compreensão semântica universal. Comparador de utilização usa autoridade de dose e unidade histórica em painel existente, separa cadastro/receita, hábito documentado e tomadas; ativo sem tomada recente é desconhecido. Briefing reutiliza resolver M153P4 de atributos e vínculos explícitos, sem confirmar receita ou consumo. Teste sintético integrado verifica conhecimento por atributo independente de apresentação, registro de sintomas e projeção à consulta. Harness adiciona troca de pessoa no mesmo navegador autenticado; execução ainda pendente. Não prova RLS real, conta distinta, preservação de rolagem ou Android físico.

### Reconciliação das matrizes (histórica H-I01–H-I09 × continuidade C-I01–C-I08)
| Histórico | Continuidade aplicável | Estado e evidência exigida |
|---|---|---|
| H-I01 Knowledge Audit 360 | C-I01,C-I04,C-I07,C-I08 | Inventário de autoridades existente; cadeia fonte/identidade/resolver/hidratação por consumidor ainda parcial. |
| H-I02 Maximum Knowledge Utilization | C-I01,C-I04,C-I05,C-I07 | Resolver por atributo M153P4, briefing R9; fixture positiva/negativa a certificar. Paridade H01 preservada, não universal. |
| H-I03 PharmaLens Evidence Intelligence | C-I01,C-I02,C-I04,C-I06,C-I08 | Semântica conservadora R9, originais preservados; efeitos adversos estruturados por formulação ausentes do contrato atual, não fabricar dados. Frente DATA-ONLY independente. |
| H-I04 Longitudinal Intelligence | C-I01,C-I02,C-I04,C-I05 | Prescrito/cadastro × habitual × registrado no painel longitudinal R9, fonte e unidades separadas; falta certificação interativa e cobertura de histórico documental completo. |
| H-I05 Episodic Contextual Intelligence | C-I02,C-I03,C-I04,C-I06,C-I07 | Estado e motivos de encerramento Brain sem resolução clínica; Today/episódios permanecem sob Organization e CareFlow, certificar integração. |
| H-I06 Consultation Intelligence | C-I04,C-I05,C-I07 | Briefing por vínculos explícitos e futuras, fonte por atributo, relatório existente; não inferir especialidade ou causalidade. |
| H-I07 Provenance & Freshness | C-I01,C-I02,C-I03 | Produtores tipados, fontes e janela; revisão de fonte/última reavaliação real não universal. |
| H-I08 Universal Consumers | C-I05,C-I06,C-I07,C-I08 | Central, gavetas contextuais, consulta, painel longitudinal/recibo. Outros consumidores requerem prova positiva e negativa. |
| H-I09 Guardian Certification 360 | C-I01–C-I08 | Gate completo, Chromium, equivalência produto/lab e integração Organization em HOLD. Não declarar aprovado antes da prova. |

### Contratos compartilhados (sem persistência paralela)
CanonicalEntityRef = tipo+ID em ProducerEvidence.refs e BrainEvidenceContext.relations; escopo = HealthInsightContext.userId/personId e snapshot do ledger. TypedProvenance = ProducerEvidence v1 + MedicationKnowledgeFact por atributo + BrainProvenance (projeção). ObservationIdentity = ID do produtor, brainV5Key e contextualObservationIdentity (repetição exata de apresentação); agrupamento brainV5JourneyKey não equivale a dedup semântica. TemporalContext = janela declarada, detecção/mudança material, fonte externa e evento separados. Applicability = regra da autoridade produtora, escopo e limite explícito; não promover referência de substância a produto. Macro03 e PharmaLens devem usar as autoridades respectivas, não duplicar. Este mapa é uma especificação de integração, não comprovação de adoção nas branches independentes.

### Matriz de aproveitamento por atributo/consumidor (estado conservador)
| Atributo | Consumidores existentes elegíveis | Prova / pendência |
|---|---|---|
| Princípio ativo / receita declarada / apresentação | H01 lista/gaveta, Detalhes, consulta | M153P4 existente e R9 briefing; testar apresentação pendente separadamente; H01 congelada. |
| Documento vinculado e regra administrativa | Detalhes, Fornecimento, CareFlow, Consultas, Brain | Projeção ID/escopo, readiness e supply-insights; confirmar real hidratação e ação específica. |
| Utilização e unidade histórica | Hoje, Home, Central de Doses, Brain longitudinal, Avatar/Modo Médico | Autoridades DoseLog/Gen2 preservadas; R9 comparação; não pressupor uso por cadastro ativo. |
| Sintoma e relação temporal | Brain, Histórico, Consultas, Avatar, CareFlow | Semântica e referências explícitas no motor/longitudinal; auditar consumidores que leem diretamente registros crus, não confundir exclusão analítica com apagamento. |
| Sinal, prioridade, ciclo, evidências | Brain, Home, Hoje, Gavetas, Detalhes | Reuso ledger e contexto; R7 dedup exata e R9 contratos; ainda não demonstrada paridade universal entre superfícies. |
| Conhecimento farmacêutico específico de bula | PharmaLens e projeções elegíveis | Contrato/fonte por atributo e aplicabilidade devem ser entregues pelo domínio de catálogo; dados faltantes não são equivalência negativa. |

Rollback: nenhuma mudança produtiva; cada R4–R9 é descendente da árvore anterior. Reverter commits em ordem inversa ou criar branch a partir de SHA preservado, sem reset destrutivo. H01, Macro02 Gen2 e branches Macro03/PharmaLens preservadas. Organização #45 possui sobreposição apenas Central e vercel.json no diff R8; revisar novamente após R9. Não confundir esta matriz de trabalho com certificação GOLD.
