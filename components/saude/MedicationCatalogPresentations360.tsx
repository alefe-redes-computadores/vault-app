"use client";
import { Package, ChevronDown } from "lucide-react";
import type { MedicationReference } from "@/lib/medication-intelligence/types";
import { catalogPresentationGroups360 } from "@/lib/medications/medication-experience-360";
import { humanizeOfficialPresentation } from "@/lib/medications/visual-copy";
/** All available rows in this reference, without pretending to cover the entire catalogue. */
export function MedicationCatalogPresentations360({reference}:{reference:MedicationReference|null}){
 const groups=catalogPresentationGroups360(reference);
 const count=groups.reduce((n,g)=>n+g.rows.length,0);
 if(!count)return null;
 return <details className="group min-w-0 rounded-xl border border-surface-border/60 bg-surface/45 p-3 [overflow-wrap:anywhere]" data-vault-med360-presentations>
  <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2 text-xs font-semibold text-ink-primary"><Package size={16} className="shrink-0 text-sky-300"/><span className="min-w-0 flex-1">Todas as apresentações disponíveis nesta referência ({count})</span><ChevronDown size={15} className="shrink-0 text-ink-muted group-open:rotate-180"/></summary>
  <p className="mb-3 text-[11px] leading-relaxed text-ink-muted">Referência: {reference?.canonicalName}. {reference?.regulatoryIdentity?.referenceType==="product"?"Registro de produto vinculado ao catálogo.":"Referência sem produto exato confirmado."} A lista não confirma correspondência com o cadastro, disponibilidade comercial ou equivalência de uso.</p>
  <div className="space-y-2">{groups.map(g=><section key={g.key} className="min-w-0 rounded-xl border border-surface-border/45 p-2.5">
   <div className="flex flex-wrap gap-1.5">{[g.strength,g.form].filter(Boolean).map((v,i)=><span key={i} className="rounded-lg border border-sky-300/20 bg-sky-300/[.055] px-2 py-1 text-[11px] text-sky-200">{v}</span>)}{!g.strength&&!g.form&&<span className="text-[11px] text-ink-muted">Descrição da fonte</span>}</div>
   <div className="mt-2 space-y-1.5">{g.rows.map((row,i)=><details key={i} className="min-w-0 rounded-lg bg-surface-raised/40 px-2 py-1"><summary className="min-h-11 cursor-pointer py-2 text-xs leading-snug text-ink-primary">{humanizeOfficialPresentation(row.label)}</summary><p className="whitespace-pre-wrap text-[11px] text-ink-muted">{row.label}</p>{row.packageDescription&&<p className="mt-1 whitespace-pre-wrap text-[11px] text-ink-secondary">Embalagem documentada: {row.packageDescription}</p>}{!row.productId&&<p className="mt-1 text-[11px] text-amber-200">Descrição histórica sem identificador de produto vinculado; correspondência não confirmada.</p>}{Array.isArray(row.sources)&&row.sources.length>0?<div className="mt-2 space-y-1 text-[10px] text-ink-muted">{row.sources.map((source,index)=><p key={`${source.id}:${index}`}>{source.label} · {source.version||"Versão não informada"} · {source.active===false?"Fonte histórica":source.active===true?"Fonte marcada ativa":"Atualidade não confirmada"}{source.verifiedAt?` · Registro da fonte: ${source.verifiedAt.slice(0,10).split("-").reverse().join("/")}`:""}</p>)}</div>:<p className="mt-1 text-[11px] text-ink-muted">Proveniência individual não informada.</p>}</details>)}</div>
  </section>)}</div>
 </details>;
}
