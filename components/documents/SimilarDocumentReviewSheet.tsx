"use client";
import { useState, useEffect, useRef } from "react";
import { FileText } from "lucide-react";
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
    type: "image" | "pdf";
    uploadedAt?: string;
  }>;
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
  loadExisting,
  onOpenExisting,
}: {
  editing?: boolean;
  candidates: readonly SimilarDocumentCandidate[];
  onDecision: (proceed: boolean) => void;
  loadExisting?: (candidateId: string) => Promise<SimilarExistingDocumentView | null>;
  onOpenExisting?: (candidateId: string) => void;
}) {
  const [inspected, setInspected] = useState<SimilarDocumentCandidate | null>(null);
  const [existingDetail, setExistingDetail] = useState<SimilarExistingDocumentView | null>(null);
  const [detailLoading, setDetailLoading] = useState(false);
  const [detailError, setDetailError] = useState<string | null>(null);
  const detailRequestRef = useRef(0);

  useEffect(() => {
    setInspected(null);
    setExistingDetail(null);
    setDetailError(null);
    setDetailLoading(false);
    detailRequestRef.current += 1;
  }, [candidates]);

  const selected = candidates.find((item) => item === inspected) || null;
  const selectedId = selected?.id || null;

  useEffect(() => {
    if (!selectedId || !loadExisting) {
      setExistingDetail(null);
      setDetailError(null);
      setDetailLoading(false);
      return;
    }

    const requestId = ++detailRequestRef.current;
    let active = true;
    setDetailLoading(true);
    setDetailError(null);
    setExistingDetail(null);

    Promise.resolve(loadExisting(selectedId))
      .then((detail) => {
        if (!active || detailRequestRef.current !== requestId) return;
        setDetailLoading(false);
        if (!detail) {
          setDetailError("Documento existente indisponível neste perfil.");
          return;
        }
        setExistingDetail(detail);
      })
      .catch(() => {
        if (!active || detailRequestRef.current !== requestId) return;
        setDetailLoading(false);
        setDetailError("Não foi possível carregar os detalhes deste documento.");
      });

    return () => {
      active = false;
    };
  }, [selectedId, loadExisting]);

  return (
    <BottomSheet
      isOpen={candidates.length > 0}
      onClose={() => onDecision(false)}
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
          {selected && onOpenExisting && (
            <Button
              type="button"
              variant="secondary"
              data-vault-similar-open-page=""
              aria-label="Abrir documento existente na íntegra"
              onClick={() => {
                const targetId = selected.id;
                onDecision(false);
                onOpenExisting(targetId);
              }}
            >
              Abrir ficha completa
            </Button>
          )}
          <Button type="button" variant="secondary" onClick={() => onDecision(true)}>
            {editing ? "Salvar alterações neste documento" : "Criar documento distinto"}
          </Button>
          <Button type="button" variant="ghost" onClick={() => onDecision(false)}>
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
  );
}
