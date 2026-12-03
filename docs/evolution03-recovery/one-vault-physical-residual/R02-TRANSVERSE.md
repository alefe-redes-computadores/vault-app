# R02 — cobertura transversal de administração

Base CI B2313; produto R02 preservado em acc38ac4e7e1601f8383a2a29908f8f41a74486f; prova Chromium em 4f2dfc9d2925ab26dd9ad6fa177c78f5e46a3c7b.

Autoridade única de apresentação, unidade habitual persistente e escopo de conta/pessoa/medicamento; configuração de estoque explícita, com CAS e repositório canônico. Nova tomada com débito solicitado não pode persistir se a evidência de baixa não estiver aplicada. Registro histórico sem movimentação continua opção explícita; fatos e recibos anteriores não são recalculados. Nenhuma nova migração nem ajuste de saldo produtivo.

Consumidores auditados: Home, Hoje (individual e lote), SOS, dose rápida/extra, retroativa, notificações (encaminham para revisão) e agendamento (não constitui tomada). Escritas clínicas ativas usam o repositório canônico. A antiga rotina de unidade exclusivamente local não tem mais consumidor ativo; valores previamente salvos podem ser migrados explicitamente quando a preferência canônica está ausente.

Provas executadas: TypeScript e diff check; escritor canônico 38/38 com doubles transacionais, incluindo recusa atômica e preservação histórica; Chromium com componentes reais, IndexedDB e escritor real, autoridade sintética e portas de configuração de medicamento/contagem sintéticas. Revisão agrupada preservada (14 fatos e idempotência); SOS e QuickDose com preferência do medicamento, dois recibos de débito distintos, saldo sintético 8→6; ciclo ausente recusado sem nova dose, movimento ou fila. Capturas via artefato Vault-Residual-Chromium. Prova física e reconciliação de saldos produtivos permanecem pendentes de homologação, sem inferir débitos passados.

B2318: gate 592/593; a suíte Frente B falhou no harness hermético STB por import novo não registrado. Correção: carregar home-review real no loader de domínio e dobrar apenas a fronteira visual AdministrationStockSetup, não executada pelo harness AST. Assertivas preservadas; gate oficial ainda precisa concluir.
