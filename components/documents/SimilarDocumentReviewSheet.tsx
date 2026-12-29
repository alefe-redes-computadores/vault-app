"use client";
import { useState, useEffect, useRef } from "react";
import { VaultAttachmentViewer } from "@/components/documents/VaultAttachmentViewer";
import { ExternalLink, Eye, FileText } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";
import type { SimilarDocumentCandidate } from "@/lib/health-documents/similar-document-review";

export interface SimilarExistingDocumentView {
  id: string;
  title: string;
  categoryId?: string;
  type?: string;
  description?: string;
  metadataEntries: ReadonlyArray<{ key: string; value: string }>;
  attachments: ReadonlyArray<{
    id: string;
    label: string;
    originalName?: string;
    type: "image" | "pdf";
    uploadedAt?: string;
    previewUrl?: string;
    thumbnailUrl?: string;
  }>;
  createdAt?: string;
  updatedAt?: string;
}

const reasons = {
  identificador: "Identificador em comum",
  vinculo: "Mesmo vínculo e data",
  titulo: "Mesmo título e data",
  arquivo: "Mesmo título e nome de arquivo",
  titulo_formato: "Mesmo título e formato de arquivo",
} as const;

const formatCivilDatePrefix = (iso?: string): string | null => {
  if (!iso || typeof iso !== "string") return null;
  const datePart = iso.slice(0, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(datePart)) return null;
  return datePart.split("-").reverse().join("/");
};

export function SimilarDocumentReviewSheet({
  candidates,
  onDecision,
  editing = false,
  scopeKey,
  loadExisting,
}: {
  editing?: boolean;
  candidates: readonly SimilarDocumentCandidate[];
  onDecision: (proceed: boolean) => void;
  scopeKey?: string;
  loadExisting?: (candidateId: string) => Promise<SimilarExistingDocumentView | null>;
  onOpenExisting?: (candidateId: string) => void;
}) {
  const [inspected, setInspected] = useState<SimilarDocumentCandidate | null>(null);
  const [existingDetail, setExistingDetail] = useState<SimilarExistingDocumentView | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const [fullViewOpen, setFullViewOpen] = useState(false);
  const [previewAttachmentId, setPreviewAttachmentId] = useState<string | null>(null);
  const [viewerModalOpen, setViewerModalOpen] = useState(false);
  const detailRequestRef = useRef(0);
  const scopeRef = useRef(scopeKey);
  scopeRef.current = scopeKey;

  useEffect(() => {
    setInspected(null);
    setExistingDetail(null);
    setDetailError(null);
    setDetailLoading(false);
    setFullViewOpen(false);
    setPreviewAttachmentId(null);
    detailRequestRef.current += 1;
  }, [candidates, scopeKey]);

  const selected = candidates.find((item) => item === inspected) || null;
  const selectedId = selected?.id || null;

  useEffect(() => {
    if (!selectedId || !loadExisting) {
      setExistingDetail(null);
      setDetailError(null);
      setDetailLoading(false);
      setFullViewOpen(false);
      setPreviewAttachmentId(null);
      return;
    }

    const requestId = ++detailRequestRef.current;
    const expectedScope = scopeRef.current;
    let active = true;
    setDetailLoading(true);
    setDetailError(null);
    setExistingDetail(null);
    setPreviewAttachmentId(null);

    Promise.resolve(loadExisting(selectedId))
      .then((detail) => {
        if (!active || detailRequestRef.current !== requestId || scopeRef.current !== expectedScope) return;
        setDetailLoading(false);
        if (!detail) {
          setDetailError("Documento existente indisponível neste perfil.");
          return;
        }
        setExistingDetail(detail);
      })
      .catch(() => {
        if (!active || detailRequestRef.current !== requestId || scopeRef.current !== expectedScope) return;
        setDetailLoading(false);
        setDetailError("Não foi possível carregar os detalhes deste documento.");
      });

    return () => {
      active = false;
    };
  }, [selectedId, loadExisting, scopeKey]);

  const previewAttachment =
    existingDetail?.attachments.find((att) => att.id === previewAttachmentId) || null;

  return (
    <>
      <BottomSheet
        isOpen={candidates.length > 0}
        onClose={() => {
          setFullViewOpen(false);
          setPreviewAttachmentId(null);
          onDecision(false);
        }}
        title="Documento semelhante"
        titleIcon={<FileText size={21} />}
        subtitle={editing ? "Confira os registros antes de salvar." : "Confira os registros antes de criar outro."}
        footer={
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="primary"
              onClick={() => (selected ? setInspected(null) : setInspected(candidates[0]))}
            >
              {selected ? "Voltar à lista" : "Conferir documento existente"}
            </Button>
            {selected && loadExisting && (
              <Button
                type="button"
                variant="secondary"
                data-vault-similar-open-page=""
                aria-label="Abrir documento existente na íntegra sem sair do formulário"
                onClick={() => {
                  setPreviewAttachmentId(null);
                  setFullViewOpen(true);
                }}
              >
                Abrir ficha completa
              </Button>
            )}
            <Button type="button" variant="secondary" onClick={() => onDecision(true)}>
              {editing ? "Salvar alterações neste documento" : "Criar documento distinto"}
            </Button>
            <Button
              type="button"
              variant="ghost"
              onClick={() => {
                setFullViewOpen(false);
                setPreviewAttachmentId(null);
                onDecision(false);
              }}
            >
              Voltar e conferir
            </Button>
          </div>
        }
      >
        <p className="mb-3 text-sm text-ink-muted">
          Encontramos documentos com dados em comum. Isso não significa que sejam iguais.{" "}
          {editing ? "Os outros registros serão preservados." : "Nenhum registro existente será alterado."}
        </p>
        <div className="space-y-2">
          {(selected ? [selected] : candidates).map((candidate) => (
            <button
              type="button"
              onClick={() => setInspected(candidate)}
              key={candidate.id}
              className="w-full rounded-2xl border border-surface-border bg-surface p-3 text-left"
            >
              <p className="break-words font-medium text-ink-primary">
                {candidate.title || "Documento sem título"}
              </p>
              <p className="mt-1 text-xs text-ink-muted">
                {reasons[candidate.reason]}
                {candidate.date ? " · " + candidate.date.split("-").reverse().join("/") : ""}
              </p>
              {selected && (
                <span className="mt-2 block text-xs text-ink-secondary">
                  {candidate.reason === "identificador"
                    ? "O identificador coincide. Confira se é uma nova versão."
                    : candidate.reason === "arquivo"
                      ? "O nome e o título coincidem. O conteúdo dos arquivos pode ser diferente."
                      : candidate.reason === "vinculo"
                        ? "O vínculo e a data coincidem. Confira se os registros são distintos."
                        : candidate.reason === "titulo_formato"
                          ? "O título e o formato coincidem. O conteúdo pode ser diferente."
                          : "O título e a data coincidem. Confira se é uma nova versão."}
                </span>
              )}
            </button>
          ))}

          {selected && loadExisting && (
            <section
              data-vault-similar-existing-detail=""
              aria-label="Conteúdo completo do documento existente"
              className="space-y-2 rounded-2xl border border-surface-border bg-surface-raised p-3 text-xs text-ink-secondary"
            >
              {detailLoading && <p>Carregando detalhes do documento existente…</p>}
              {!detailLoading && detailError && <p role="status">{detailError}</p>}
              {!detailLoading && !detailError && existingDetail && (
                <>
                  <div className="flex flex-wrap items-center justify-between gap-1 text-[11px] text-ink-muted">
                    <span>
                      {existingDetail.type || "documento"}
                      {existingDetail.categoryId ? ` · ${existingDetail.categoryId}` : ""}
                    </span>
                    {formatCivilDatePrefix(existingDetail.updatedAt) && (
                      <span>Atualizado em {formatCivilDatePrefix(existingDetail.updatedAt)}</span>
                    )}
                  </div>
                  {existingDetail.description && (
                    <p className="break-words text-ink-primary">{existingDetail.description}</p>
                  )}
                  {existingDetail.metadataEntries.length > 0 && (
                    <dl data-vault-similar-existing-meta="" className="grid grid-cols-1 gap-1 pt-1">
                      {existingDetail.metadataEntries.map((entry) => (
                        <div key={entry.key} className="flex justify-between gap-2 border-t border-surface-border/40 pt-1">
                          <dt className="capitalize text-ink-muted">{entry.key}</dt>
                          <dd className="break-words text-right text-ink-primary">{entry.value}</dd>
                        </div>
                      ))}
                    </dl>
                  )}
                  <div data-vault-similar-existing-attachments="" className="border-t border-surface-border/40 pt-1">
                    <p className="font-medium text-ink-primary">
                      Anexos ({existingDetail.attachments.length})
                    </p>
                    {existingDetail.attachments.length > 0 && (
                      <ul className="mt-1 space-y-0.5 text-ink-muted">
                        {existingDetail.attachments.map((att) => (
                          <li key={att.id} className="break-words">
                            {att.label} ({att.type.toUpperCase()})
                          </li>
                        ))}
                      </ul>
                    )}
                  </div>
                </>
              )}
            </section>
          )}
        </div>
      </BottomSheet>

      <BottomSheet
        height="full"
        isOpen={fullViewOpen && Boolean(selected) && candidates.length > 0}
        onClose={() => {
          setPreviewAttachmentId(null);
          setFullViewOpen(false);
        }}
        title="Ficha completa do documento existente"
        titleIcon={<FileText size={21} />}
        subtitle="Somente leitura · rascunho atual preservado"
        footer={
          <div className="flex flex-col gap-2">
            <Button
              type="button"
              variant="primary"
              data-vault-similar-close-full-viewer=""
              onClick={() => {
                setPreviewAttachmentId(null);
                setFullViewOpen(false);
              }}
            >
              Voltar à revisão
            </Button>
            <Button
              type="button"
              variant="secondary"
              data-vault-similar-return-form=""
              onClick={() => {
                setPreviewAttachmentId(null);
                setFullViewOpen(false);
                onDecision(false);
              }}
            >
              Voltar ao formulário
            </Button>
          </div>
        }
      >
        <div data-vault-similar-full-viewer="" className="space-y-4">
          {detailLoading && (
            <p className="text-sm text-ink-muted">Carregando ficha completa do documento existente…</p>
          )}
          {!detailLoading && (detailError || !existingDetail) && (
            <p role="status" className="rounded-2xl border border-coral/30 bg-coral/10 p-3 text-sm text-ink-primary">
              {detailError || "Documento existente indisponível neste perfil."}
            </p>
          )}
          {!detailLoading && !detailError && existingDetail && (
            <>
              <div className="rounded-2xl border border-surface-border bg-surface p-3.5">
                <h3 className="break-words font-display text-base font-semibold text-ink-primary">
                  {existingDetail.title}
                </h3>
                <div className="mt-1 flex flex-wrap gap-x-3 gap-y-1 text-xs text-ink-muted">
                  <span>
                    {existingDetail.type || "documento"}
                    {existingDetail.categoryId ? ` · ${existingDetail.categoryId}` : ""}
                  </span>
                  {formatCivilDatePrefix(existingDetail.createdAt) && (
                    <span>Criado em {formatCivilDatePrefix(existingDetail.createdAt)}</span>
                  )}
                  {formatCivilDatePrefix(existingDetail.updatedAt) && (
                    <span>Atualizado em {formatCivilDatePrefix(existingDetail.updatedAt)}</span>
                  )}
                </div>
                {existingDetail.description && (
                  <p data-vault-similar-full-description="" className="mt-3 break-words text-sm leading-relaxed text-ink-primary">
                    {existingDetail.description}
                  </p>
                )}
              </div>

              {existingDetail.metadataEntries.length > 0 && (
                <section className="rounded-2xl border border-surface-border bg-surface p-3.5">
                  <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                    Dados e identificadores
                  </h4>
                  <dl data-vault-similar-full-meta="" className="space-y-1.5 text-xs">
                    {existingDetail.metadataEntries.map((entry) => (
                      <div key={entry.key} className="flex justify-between gap-3 border-t border-surface-border/40 pt-1.5 first:border-t-0 first:pt-0">
                        <dt className="capitalize text-ink-muted">{entry.key}</dt>
                        <dd className="break-words text-right font-medium text-ink-primary">{entry.value}</dd>
                      </div>
                    ))}
                  </dl>
                </section>
              )}

              <section data-vault-similar-full-attachments="" className="rounded-2xl border border-surface-border bg-surface p-3.5">
                <h4 className="mb-2 text-xs font-semibold uppercase tracking-wide text-ink-muted">
                  Anexos ({existingDetail.attachments.length})
                </h4>
                {existingDetail.attachments.length === 0 ? (
                  <p className="text-xs text-ink-muted">Nenhum anexo registrado neste documento.</p>
                ) : (
                  <ul className="space-y-2">
                    {existingDetail.attachments.map((att) => {
                      const activePreview = previewAttachmentId === att.id;
                      return (
                        <li key={att.id} className="rounded-xl border border-surface-border/60 bg-surface-raised p-2.5 text-xs">
                          <div className="flex items-center justify-between gap-2">
                            <div className="min-w-0 flex-1">
                              <p className="break-words font-medium text-ink-primary">
                                {att.label} ({att.type.toUpperCase()})
                              </p>
                              {formatCivilDatePrefix(att.uploadedAt) && (
                                <p className="text-[11px] text-ink-muted">
                                  Enviado em {formatCivilDatePrefix(att.uploadedAt)}
                                </p>
                              )}
                            </div>
                            <Button
                              type="button"
                              variant="secondary"
                              size="sm"
                              data-vault-similar-attachment-preview=""
                              aria-expanded={activePreview}
                              onClick={() => setPreviewAttachmentId(activePreview ? null : att.id)}
                            >
                              <Eye size={14} />
                              {activePreview ? "Ocultar anexo" : "Visualizar anexo"}
                            </Button>
                          </div>
                        </li>
                      );
                    })}
                  </ul>
                )}

                {previewAttachment && (
                  <div
                    data-vault-similar-attachment-panel=""
                    role="region"
                    aria-label={`Pré-visualização de ${previewAttachment.label}`}
                    className="mt-3 space-y-2 rounded-xl border border-ice/30 bg-void/40 p-3 text-xs"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <p className="break-words font-medium text-ink-primary">
                        {previewAttachment.label} · {previewAttachment.type.toUpperCase()}
                      </p>
                      <button
                        type="button"
                        onClick={() => setPreviewAttachmentId(null)}
                        className="text-xs font-medium text-ice underline"
                      >
                        Fechar visualização
                      </button>
                    </div>
                    {previewAttachment.type === "image" && (previewAttachment.thumbnailUrl || previewAttachment.previewUrl) && (
                      <img
                        src={previewAttachment.thumbnailUrl || previewAttachment.previewUrl}
                        alt={previewAttachment.label}
                        className="max-h-60 w-full rounded-lg border border-surface-border object-contain bg-surface"
                      />
                    )}
                    {previewAttachment.previewUrl ? (
                      <>
                        <button
                          type="button"
                          onClick={() => setViewerModalOpen(true)}
                          className="inline-flex min-h-10 items-center gap-1.5 rounded-lg border border-surface-border bg-surface-raised px-3 py-1.5 text-xs font-medium text-ice"
                        >
                          <ExternalLink size={14} />
                          Visualizar no VAULT
                        </button>
                        {viewerModalOpen && (
                          <VaultAttachmentViewer
                            open={viewerModalOpen}
                            onClose={() => setViewerModalOpen(false)}
                            items={[{
                              id: previewAttachment.id,
                              label: previewAttachment.label,
                              filename: previewAttachment.label + (previewAttachment.type === "pdf" ? ".pdf" : ".jpg"),
                              url: previewAttachment.previewUrl,
                              mimeType: previewAttachment.type === "pdf" ? "application/pdf" : undefined,
                            }]}
                          />
                        )}
                      </>
                    ) : (
                      <p className="text-ink-muted">
                        Arquivo registrado sem URL de pré-visualização disponível neste perfil.
                      </p>
                    )}
                  </div>
                )}
              </section>
            </>
          )}
        </div>
      </BottomSheet>
    </>
  );
}
