# ONE VAULT — Requisitos para Homologação Independente (Muse)

Documento preparatório para futura homologação independente da candidata **B2442** (branch `engineering/guardian-xxiii-phase-h`).
Nenhuma infraestrutura remota foi provisionada, nenhum banco foi alterado e nenhuma publicação foi executada.

## 1. Pré-requisitos de ambiente e dados
- Instalação *in-place* sobre a candidata anterior (`package=com.alefejohsefe.vault`, `signer_sha256=0AB0832DC5848FED53AEF27A9A58259225D549B9488C20C998BA51ADE2D5BED1`).
- Preservar sessão, IndexedDB (Dexie), outbox, histórico clínico e preferências locais.
- Usar **apenas dados sintéticos** para cenários de escrita/exclusão de teste; nunca alterar registros clínicos reais do proprietário.

## 2. Inventário de telas e rotas principais
- `/` — Home (resumo diário, `HomeAttentionRail` / `AlertCollection`, `HomeBrainPriorityCards`, modos Essencial × Completo)
- `/hoje` — Agenda do dia, doses programadas, confirmação individual e coletiva
- `/saude/medicamentos` — Listagem de medicamentos (Compactos × Conforto), criação, edição e dose avulsa
- `/saude/medicamentos/detalhes` — Ficha completa, histórico, vínculos, receitas e QuickDose
- `/saude/medicamentos/saldo` — Conciliação física de estoque (teclado, safe-area, foco, retorno `return_to`)
- `/saude/retiradas` e `/saude/retiradas/detalhes` — Compromissos de farmácia/retiradas futuras e exclusão segura
- `/saude/renovacao` e `/saude/fornecimento` — Renovações e processos de fornecimento
- `/saude/notificacoes` — Central completa de notificações (`?tab=unread`, abas semânticas)
- `/saude/tratamentos`, `/saude/registros`, `/saude/documentos` — Jornada clínica e visualizador de anexos (`VaultAttachmentViewer`)
- `/diagnostico` e `/recuperacao` — Diagnóstico de sincronização, `Pendências de acesso` (R9) e retomada
- `/mais`, `/perfil`, `/login`, `/offline` — Configurações, identidade ONE VAULT e fallback offline

## 3. Componentes críticos e estados obrigatórios
- **Confirmação coletiva (`PendingDosesModal` + `BatchProgressContent`):**
  - Estados: `checking` (barra indeterminada com `aria-label="Conferência em andamento"`), `writing` (progresso real `saved/total`, status por item, `checkMs`/`writeMs`), sucesso local (`Salvo neste aparelho · sincronização em segundo plano`), falha parcial (`Revisar`).
  - Validar ausência de segundo portal escuro empilhado (`backdrop="soft"` apenas em fluxos standalone).
- **Dose avulsa (`QuickDoseModal`):**
  - Persistência e recuperação escopada de unidade confirmada por `(user_id, person_id, medicamento_id)` (local + `dose_habitual_r02` quando elegível).
  - Não propagar unidades entre medicamentos distintos e respeitar remoção explícita (`habitual === null`).
- **Alertas (`HomeAlertRow` + `HomeAttentionRail` + `AlertCollection`):**
  - Estados: 0 alertas, 1 alerta (direto), N alertas (recolhido mostrando prioritário + expandido em coleção horizontal *snap scroll* sem clipping).
  - Tipografia mínima `11px` em labels/badges e `12px` em texto de apoio.
- **VAULT Brain (`HomeBrainPriorityCards` + `brain-v5.ts`):**
  - Estados distintos: `Identificada`, `Em análise`, `Em acompanhamento`, `Adiada`, `Dispensada`, `Resolvida por evidência`, `Marcada pelo usuário`.
  - Critérios de segurança: alertas protegidos não aceitam dispensa nem adiamento silencioso.
- **Central de Notificações (`NotificationQuickMenu` + `NotificationInboxExperience`):**
  - Menu flutuante com ações `onRead`/`onDismiss`, fallback de não lidas e navegação `?tab=unread` funcional.
  - Abas: `Todas`, `Prioritárias`, `Não lidas`, `Rotina`, `Aquisição`, `Documentos`, `Compromissos`, `Brain`, `Histórico`.
- **Sincronização e Local First (`useSyncQueue.ts` + `Providers.tsx` + `pull.ts`):**
  - Encerramento terminal sem loop infinito com fila zerada (`handledSyncProcessEvents` WeakSet).
  - Indisponibilidade remota nunca bloqueia leitura/navegação local; fila vazia não equivale a sincronização concluída sem ACK.
- **Visualizador e Downloads (`VaultAttachmentViewer` + `ToastProvider z-[140]`):**
  - Feedback inline de progresso/conclusão/erro, deduplicação de downloads e ação `Abrir arquivo`.
- **Identidade ONE R06:**
  - Ícone adaptativo/monocromático, ícone de notificação, nome de exibição `ONE VAULT`, abertura animada `BrandOpening` sem clarão branco (`#06090E`) e sem atraso artificial.

## 4. Matriz mínima de cenários independentes
1. Atualização *in-place* preservando sessão, dados e histórico.
2. Confirmação coletiva de 1, 2 e 4+ doses (online, rede lenta e offline).
3. Registro de dose avulsa → fechar app → reabrir → confirmar que a unidade confirmada foi preservada.
4. Criar agendamento futuro de retirada sem `horario`/`quantidade_prevista` → excluir → verificar retorno contextual e preservação de aquisições realizadas.
5. Conciliação física de estoque com teclado aberto, safe-area e retorno `return_to`.
6. Expansão de múltiplos alertas na Home (coleção horizontal sem cortes).
7. Ciclo de vida do Brain (analisar, acompanhar, adiar, dispensar, resolver por evidência, tentar dispensar alerta crítico).
8. Menu flutuante de notificações → ler/dispensar → abrir `?tab=unread` → conferir paridade com Central completa.
9. Alternância Compactos × Conforto e Essencial × Completo sob fila ativa e em modo ocioso.
10. Sincronização com 0, 1, 2 e 4+ itens pendentes, offline → reconexão → encerramento terminal.
11. Download e abertura de imagem e PDF no `VaultAttachmentViewer`.
12. Abertura fria e quente no Android (splash `#06090E`, `BrandOpening`, ícone e notificação ONE R06).
