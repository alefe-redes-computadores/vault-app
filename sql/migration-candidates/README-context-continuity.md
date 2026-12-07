# Context Continuity — revisão de migração, HOLD

Candidata funcional: `d76af8b3cf476aa50446b4f51c065cd2d710ea06`, tree `adfead9a8c0ba0d5753314846e5ead162b16eccb`. Não é autorização para executar SQL. As duas cópias versionadas são **byte a byte** os scripts do laboratório PostgreSQL; manter apenas uma sequência de aplicação após autorização, nunca executar as duas cópias. Não ficam em `supabase/migrations`, portanto não entram automaticamente no deploy.

| Ordem | Candidato versionado | Origem certificada | Git blob |
|---|---|---|---|
| 1 | 20261204170000_context_continuity_home_preferences.sql | sql/context-continuity-home-preferences.lab.sql | 59b90f39cb30527c61fa1c4295ca8e5edd1780c5 |
| 2 | 20261204170100_context_continuity_prescription_policies.sql | sql/context-continuity-prescription-policies.lab.sql | 716be85005f6d2d10bbd3e0f27fa2ebcdc00a2ae |

## Pré-condições para promoção futura

- Aprovação explícita de Guardian, projeto VAULT principal correto, janela e plano de recuperação; nenhuma escrita no projeto de Edge.
- Confirmar histórico e schema efetivos: settings, persons, RLS, grants e guard CAS canônico das migrações 20261130201000, 20261130213000 e 20261201153000; notification_policies_p2 e suas políticas da 20261117221000. Qualquer divergência interrompe a aplicação.
- Conferir constraints atuais, trigger order e registros incompatíveis sem expor conteúdo de saúde. Não apagar ou corrigir dados por inferência.
- Revisar os scripts em transação conforme a ferramenta de migração escolhida (o segundo já contém BEGIN/COMMIT); conservar as garantias CAS, escopo e compatibilidade.
- PostgreSQL descartável: run 47374183204, job 145184777782 PASS (CAS, revisões por pessoa, ACK local, RLS, legado e novos offsets). Não prova ACK de produção nem transporte PostgREST autenticado; nenhuma branch Supabase de desenvolvimento foi encontrada no projeto principal e o laboratório Edge fica reservado.
- Para futura validação real, dois clientes autorizados em conta sintética: criar/editar preferências, desconectar, reiniciar, reconectar, conferir recibo, concorrência, troca de pessoa e tentativa de acesso cruzado. Não promover produto se algum ACK ficar inconclusivo.

## Rollback conservador

Reverter a aplicação por commit, mantendo a expansão compatível e os registros de preferências e filas. Não remover coluna, trigger ou políticas com dados já gravados, não reduzir o enum/check enquanto houver políticas receita ou offsets 21600. Uma eventual migração compensatória precisa de revisão e evidência de preservação, não de exclusão automática.

Estado: HOLD; scripts preparados, não aplicados em produção.
