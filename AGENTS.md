# ONE VAULT — Engineering Governance (`AGENTS.md`)

Princípios permanentes para qualquer executor humano ou agente trabalhando neste repositório:

1. **Causa raiz acima de sintoma:** nunca mascarar erro com casts inseguros, timeouts artificiais, ocultação de indicador ou enfraquecimento de testes.
2. **Adoção real > helper órfão:** criar um componente ou utilitário não encerra um requisito; só conta como entregue quando efetivamente adotado nas superfícies e coberto por teste executável.
3. **ZERO FALSE GREEN:** distinguir sempre:
   - *Implementado* (código no branch);
   - *Certificado automaticamente* (TypeScript, contratos locais, `Guardian XXII` e `Guardian XXI` no mesmo SHA);
   - *Certificado visualmente* (evidência de captura/renderização);
   - *Pendente de homologação física* (S24 Ultra — CI verde nunca substitui validação em aparelho real).
4. **Local First & ONE Sync Truth:** indisponibilidade remota nunca deve bloquear leitura/navegação local; fila vazia não comprova sincronização concluída; preservar `ACK/CAS`, idempotência, `handledSyncProcessEvents` e `pullUserRef`.
5. **Segurança clínica & integridade:** nunca presumir doses, unidades, conversões ou equivalências clínicas; nunca permitir exclusão de aquisições realizadas/com recibo; nunca silenciar alertas críticos de segurança.
6. **Ciclo de vida do Brain:** distinguir explicitamente `Identificada`, `Em análise`, `Em acompanhamento`, `Adiada`, `Dispensada`, `Resolvida por evidência` e `Marcada pelo usuário`. Dispensar ≠ adiar ≠ resolver.
7. **Navegação contextual:** preservar `return_to` em rotas secundárias, garantir que parâmetros de busca (ex.: `?tab=unread`) sejam realmente consumidos e envolver `useSearchParams()` em `<Suspense>` para `output: "export"`.
8. **Design DNA, autoridade dos desenhos & legibilidade:** os desenhos aprovados constituem **contratos vinculantes de experiência**, não sugestões ou listas de funcionalidades; conformidade exige simultaneamente qualidade funcional, visual e experiencial. Piso tipográfico mínimo de `11px` em labels/badges e `12px` em texto de apoio; evitar sobreposição de portais escuros (usar `backdrop="soft"` ou renderização inline); usar `AlertCollection` / rail horizontal quando houver múltiplos alertas equivalentes.
9. **Governança de release:** `git diff --check` obrigatório antes de push; **não** gerar APK intermediária apenas por CI verde; merge em `main`, promoção e publicação permanecem em **HOLD** até homologação física e autorização soberana.
10. **Paridade Schema × Contrato Remoto × Inicialização:** antes de liberar qualquer ambiente remoto/HML, executar auditoria automatizada de paridade cobrindo chamadas single-line, multiline e dinâmicas (`scripts/hml/check-pull-schema-parity.cjs`), colunas selecionadas explicitamente (ex.: `tratamentos.visual_icon_expanded`), policies RLS CRUD em 100% das tabelas e correlação com `edge_logs`/`postgres_logs` reais sob identidade `authenticated` (nunca presumir paridade apenas por contagem de tabelas ou testes SQL com privilégio administrativo).
