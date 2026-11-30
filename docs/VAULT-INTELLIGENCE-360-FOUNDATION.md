# Intelligence 360 Foundation

Base independente `568f9d9663dff2a2067dd795207f077ea8380360` da main. Branch `vault-lab/intelligence-360-foundation`. Organization PR #45 continua em `7841e9d56c9aea9d1d53a322a6a6c361aa7e1a44` em HOLD. A identidade do checkpoint é o commit que contém este documento e sua árvore, recuperáveis com `git rev-parse HEAD HEAD^{tree}`.

## Fontes recuperadas

- `VAULT-INTELLIGENCE-360-MANDATO-MESTRE.md`, cópia original dentro de `VAULT-GUARDIAN8-CONTINUIDADE-20261129.zip`.
- `VAULT-INTELLIGENCE-BY-DEFAULT-360-CONSTITUICAO-V1.md`, versão Biblioteca `libfile_88b940443fac8191a73ffcf3c9b48a8b`.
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

`node scripts/test-intelligence-360-foundation.cjs` cobre datas com offset, dia inválido, data futura, vínculos homônimos, conflito de ID, os dois recortes de isolamento, tipos distintos, ordem de conjuntos, ausência de mutação e HTML do dossiê real. O teste renderiza React estático. A certificação física Android é separada.

Fontes externas continuam sob controle dos produtores. O ledger atual registra mudanças materiais e não registra a última reavaliação de todos os produtores. Frescor de avaliação, fato clínico, hipótese, inferência e fonte documental precisam de proveniência tipada por produtor. A ausência de atividade não estabelece resolução clínica. Não há mudança na política de transições do ledger neste checkpoint.

Próximos passos: contratos tipados de proveniência por fonte e ação, validar escopo documental, revisar critérios de ciclo de vida no ledger, adoção gradual em Home/gavetas/fornecimento e homologação Chromium e física da fronteira implementada. Macro03 e PharmaLens seguem em HOLD. Integrações futuras devem apresentar IDs, versão, escopo e proveniência via suas autoridades. A Foundation permanece sem migrações e sem alterações em H01, Gen2, notificações ou bancos produtivos.

## Rollback

Reverter o commit de Foundation na branch isolada. O patch é reproduzível com `git diff --binary --full-index 568f9d9663dff2a2067dd795207f077ea8380360 HEAD` e o reverso com `git diff -R --binary --full-index 568f9d9663dff2a2067dd795207f077ea8380360 HEAD`. Merge, deploy e publicação permanecem em HOLD.
