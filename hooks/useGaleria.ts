// hooks/useGaleria.ts
"use client";

import { useMemo } from "react";
import { useLiveQuery } from "dexie-react-hooks";
import { db } from "@/lib/db";
import { useActivePersonId } from "./useActivePersonId";
import { useAuth } from "./useAuth";

export interface GalleryItem {
  id: string;
  source_id: string;
  source_table: "documents" | "anexos_clinicos" | "renovacoes";
  url: string;
  thumbnail_url?: string;
  file_type: "image" | "pdf";
  category: "saude" | "pessoal" | "outros";
  person_id: string;
  title: string;
  subtitle?: string;
  date: string;
}

function inferFileType(
  url: string,
  explicitType?: string
): "image" | "pdf" {
  if (explicitType === "pdf") return "pdf";
  if (explicitType === "image") return "image";

  const cleanUrl = url
    .toLowerCase()
    .split("?")[0]
    .split("#")[0];

  return cleanUrl.endsWith(".pdf")
    ? "pdf"
    : "image";
}

function normalizeDate(
  value: unknown,
  fallback = ""
): string {
  if (
    typeof value === "string" &&
    value.trim()
  ) {
    return value.trim();
  }

  if (
    value instanceof Date &&
    !Number.isNaN(value.getTime())
  ) {
    return value.toISOString();
  }

  return fallback;
}

export function useGaleria() {
  const { activePersonId } =
    useActivePersonId();
  const {user}=useAuth();
  const ownerId=user?.id??null;

  const documentosQuery=useLiveQuery(async()=>{
    const rows=ownerId&&activePersonId?await db.documents.where("person_id").equals(activePersonId).filter(row=>row.user_id===ownerId).toArray():[];
    return {ownerId,personId:activePersonId,rows};
  },[ownerId,activePersonId]);

  const anexosClinicosQuery=useLiveQuery(async()=>{
    const rows=ownerId&&activePersonId?await db.anexos_clinicos.where("person_id").equals(activePersonId).filter(row=>row.user_id===ownerId).toArray():[];
    return {ownerId,personId:activePersonId,rows};
  },[ownerId,activePersonId]);

  const renovacoesQuery=useLiveQuery(async()=>{
    const rows=ownerId&&activePersonId?await db.renovacoes.where("person_id").equals(activePersonId).filter(row=>row.user_id===ownerId).toArray():[];
    return {ownerId,personId:activePersonId,rows};
  },[ownerId,activePersonId]);

  // Dexie may retain the previous result until the new query resolves.
  const current=(result:{ownerId:string|null;personId:string|null}|undefined)=>Boolean(result&&result.ownerId===ownerId&&result.personId===activePersonId);
  const documentsReady=current(documentosQuery),attachmentsReady=current(anexosClinicosQuery),renewalsReady=current(renovacoesQuery);
  const isLoading=Boolean(ownerId&&activePersonId)&&!(documentsReady&&attachmentsReady&&renewalsReady);
  const documentosRaw=documentsReady?documentosQuery?.rows??[]:[];
  const anexosClinicosRaw=attachmentsReady?anexosClinicosQuery?.rows??[]:[];
  const renovacoesRaw=renewalsReady?renovacoesQuery?.rows??[]:[];

  const items = useMemo(() => {
    if (!ownerId||!activePersonId) {
      return [];
    }

    const combined: GalleryItem[] =
      [];

    documentosRaw.forEach(
      (doc) => {
        if (
          doc.user_id !== ownerId || doc.person_id !==
          activePersonId
        ) {
          return;
        }

        if (
          !doc.attachments?.length
        ) {
          return;
        }

        const attachmentCounts=new Map<string,number>();
        for(const att of doc.attachments)if(att?.id)attachmentCounts.set(att.id,(attachmentCounts.get(att.id)??0)+1);
        doc.attachments.forEach(
          (att, index) => {
            if (!att?.url) {
              return;
            }

            combined.push({
              id: att.id&&attachmentCounts.get(att.id)===1?`doc-${doc.id}:attachment:${att.id}`:`doc-${doc.id}-${index}`,
              source_id: doc.id!,
              source_table:
                "documents",
              url: att.url,
              thumbnail_url: att.thumbnail_url,
              file_type:
                inferFileType(
                  att.url,
                  att.type
                ),
              category:
                doc.category_id ===
                "pessoal"
                  ? "pessoal"
                  : "saude",
              person_id:
                doc.person_id,
              title:
                doc.title,
              subtitle:
                doc.type
                  ?.toUpperCase()
                  .replaceAll(
                    "_",
                    " "
                  ) ||
                "Documento",
              date:
                normalizeDate(
                  doc.metadata
                    ?.date ??
                    doc.metadata
                      ?.issue_date ??
                    doc.created_at
                ),
            });
          }
        );
      }
    );

    anexosClinicosRaw.forEach(
      (anexo) => {
        if (
          anexo.user_id !== ownerId || anexo.person_id !==
          activePersonId
        ) {
          return;
        }

        if (!anexo.url) {
          return;
        }

        combined.push({
          id: `anx-${anexo.id}`,
          source_id:
            anexo.id!,
          source_table:
            "anexos_clinicos",
          url: anexo.url,
          thumbnail_url:
            anexo.thumbnail_url,
          file_type:
            inferFileType(
              anexo.url
            ),
          category: "saude",
          person_id:
            anexo.person_id,
          title:
            anexo.nome || anexo.tipo ||
            "Anexo Clínico",
          subtitle:
            (
              (anexo.tags as string[]) ||
              []
            ).join(", ") ||
            "Arquivo de saúde",
          date:
            normalizeDate(
              anexo.created_at
            ),
        });
      }
    );

    renovacoesRaw.forEach(
      (ren) => {
        if (
          ren.user_id !== ownerId || ren.person_id !==
          activePersonId
        ) {
          return;
        }

        if (!ren.anexo_url) {
          return;
        }

        combined.push({
          id: `ren-${ren.id}`,
          source_id:
            ren.id!,
          source_table:
            "renovacoes",
          url:
            ren.anexo_url,
          file_type:
            inferFileType(
              ren.anexo_url
            ),
          category: "saude",
          person_id:
            ren.person_id,
          title:
            "Comprovante / Receita",
          subtitle:
            ren.medicamento_nome
              ?.trim()
              ? `Renovação · ${ren.medicamento_nome.trim()}`
              : "Renovação de medicamento",
          date:
            normalizeDate(
              ren.data,
              normalizeDate(
                ren.created_at
              )
            ),
        });
      }
    );

    return combined.sort(
      (a, b) => {
        const aTime =
          new Date(
            a.date
          ).getTime();

        const bTime =
          new Date(
            b.date
          ).getTime();

        const safeA =
          Number.isNaN(aTime)
            ? 0
            : aTime;

        const safeB =
          Number.isNaN(bTime)
            ? 0
            : bTime;

        return safeB - safeA;
      }
    );
  }, [
    ownerId,
    activePersonId,
    documentosRaw,
    anexosClinicosRaw,
    renovacoesRaw,
  ]);

  const groupedItems =
    useMemo(() => {
      const groups: Record<
        string,
        GalleryItem[]
      > = {};

      items.forEach(
        (item) => {
          const d =
            new Date(
              item.date
            );

          if(Number.isNaN(d.getTime())){(groups["Data não informada"]??=[]).push(item);return;}

          const mesAno =
            d.toLocaleDateString(
              "pt-BR",
              {
                month: "long",
                year: "numeric",
              }
            );

          const label =
            mesAno
              .charAt(0)
              .toUpperCase() +
            mesAno.slice(1);

          if (
            !groups[label]
          ) {
            groups[label] =
              [];
          }

          groups[label].push(
            item
          );
        }
      );

      return groups;
    }, [items]);

  return {
    items,
    groupedItems,
    isLoading,
  };
}