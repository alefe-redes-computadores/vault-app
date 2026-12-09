"use client";
import { formatRegulatoryVerificationDate } from "@/lib/medication-catalog/verification-date";
import { MedicationCatalogPresentations360 } from "@/components/saude/MedicationCatalogPresentations360";
import { medicationReference360 } from "@/lib/medications/medication-experience-360";
import { Database, Info, ShieldCheck, TriangleAlert } from "lucide-react";
import type { Medicamento } from "@/lib/types";
import {
  knowledgeAuthorityLabel,
  resolveMedicationKnowledgeM153P4,
} from "@/lib/medication-intelligence/knowledge-resolver-m153p4";
import { MedicationOfficialGuidanceMacro1 } from "@/components/saude/MedicationOfficialGuidanceMacro1";
import { humanizeOfficialPresentation } from "@/lib/medications/visual-copy";
import { documentaryCoverageXIX, documentarySourceIdentityXIX, documentarySourceLinkXIX } from "@/lib/medication-intelligence/documentary-coverage-xix";
export function MedicationKnowledgePanelM153P4({
  medication,
}: {
  medication: Medicamento;
}) {
  const resolution = resolveMedicationKnowledgeM153P4(
    medication,
    medication.data_receita || undefined
  );
  const reference=resolution.catalogMatched?medicationReference360(medication):null;
  const dimensions = documentaryCoverageXIX(resolution,reference);
  if (!resolution.facts.length && !reference)
    return <MedicationOfficialGuidanceMacro1 medication={medication} />;
  return (
    <section
      id="conhecimento-regulatorio-m153p4"
      className="min-w-0 [overflow-wrap:anywhere] rounded-[20px] border border-surface-border/70 bg-surface/70 p-3.5"
    >
      <div className="flex items-start gap-3">
        <span className="grid size-10 shrink-0 place-items-center rounded-xl border border-sky-300/20 bg-sky-300/[.06] text-sky-200">
          <Database size={19} />
        </span>
        <div className="min-w-0 flex-1">
          <h2 className="text-sm font-bold text-ink-primary">
            Conhecimento do medicamento
          </h2>
          <p className="mt-1 text-xs leading-relaxed text-ink-muted">
            Cadastro, catálogo e fonte oficial permanecem separados e
            auditáveis.
          </p>
        </div>
      </div>
      <details className="mt-3 min-w-0 rounded-xl border border-surface-border/60 bg-surface/45 p-3">
        <summary className="flex min-h-11 cursor-pointer flex-wrap items-center justify-between gap-2 py-2 text-xs font-semibold text-ink-primary">
          <span>Cobertura documental por dimensão</span>
          <span className="text-ink-secondary">{dimensions.filter(row=>row.state==="documented").length} com evidência</span>
        </summary>
        <div className="mb-3 flex h-1.5 overflow-hidden rounded-full bg-surface-border" aria-hidden="true">{dimensions.filter(row=>row.state!=="not_assessed").map(row=><span key={row.id} className={`flex-1 ${row.state==="documented"?"bg-emerald-400":row.state==="historical"?"bg-sky-300":"bg-amber-300/60"}`}/>)}</div>
        <dl className="space-y-2 text-xs">
          {dimensions.map(row=><div key={row.id} className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1 border-t border-surface-border/40 pt-2"><dt className="text-ink-secondary">{row.label}</dt><dd className={row.state==="documented"?"text-emerald-300":row.state==="historical"?"text-sky-300":row.state==="not_assessed"?"text-ink-muted":"text-amber-200"}>{row.state==="documented"?"Documentada":row.state==="historical"?"Histórica":row.state==="not_assessed"?"Não avaliada":"Não confirmada"}</dd><dd className="w-full text-[11px] text-ink-muted">{row.detail}</dd></div>)}
        </dl>
        <p className="mt-3 text-[11px] text-ink-muted">Cobertura documental não confirma completude, segurança terapêutica nem validade de prescrição. Cada dimensão é independente.</p>
      </details>
      {reference && <details className="mt-3 min-w-0 rounded-xl border border-surface-border/60 bg-surface/45 p-3"><summary className="min-h-11 cursor-pointer py-2 text-xs font-semibold text-ink-primary">Identidade da referência · {reference.canonicalName}</summary><div className="space-y-1 text-xs text-ink-secondary"><p>Escopo: {reference.regulatoryIdentity?.referenceType==="product"?"Produto da referência":reference.regulatoryIdentity?.referenceType==="substance"?"Substância":"Escopo não documentado"}. Não confirma por si só a apresentação cadastrada.</p>{reference.regulatoryIdentity?.referenceType==="product"&&reference.regulatoryIdentity.registrationNumber&&<p>Registro regulatório da referência: <span className="select-all">{reference.regulatoryIdentity.registrationNumber}</span></p>}{Boolean(reference.pharmaceuticalForms?.length)&&<p>Formas documentadas: {reference.pharmaceuticalForms?.join(" · ")}</p>}{Boolean(reference.aliases?.length)&&<details className="mt-2"><summary className="min-h-11 cursor-pointer py-2">Outros nomes registrados ({reference.aliases?.length})</summary><p>{reference.aliases?.join(" · ")}</p></details>}</div></details>}
      <div className="mt-3 space-y-2">
        {resolution.facts.map((fact, index) => (
          <details
            key={`${fact.kind}:${index}`}
            className={`rounded-xl border p-3 ${
              fact.authority === "conflict"
                ? "border-amber-400/30 bg-amber-400/[.055]"
                : "border-surface-border/70 bg-surface/55"
            }`}
          >
            <summary className="flex min-h-11 cursor-pointer list-none items-center justify-between gap-3">
              <span className="min-w-0">
                <span className="block text-[10px] font-semibold uppercase tracking-[.14em] text-ink-muted">
                  {fact.label}
                </span>
                <strong className="mt-1 block break-words text-sm leading-relaxed text-ink-primary">
                  {fact.kind === "presentation" ? humanizeOfficialPresentation(fact.value) : fact.value}
                </strong>
                <span className="mt-1 block break-words text-[10px] font-semibold text-ink-secondary" data-vault-knowledge-authority={fact.authority}>
                  {knowledgeAuthorityLabel(fact.authority)}
                </span>
                {fact.kind === "active_ingredient" && fact.limitation ? (
                  <span className="mt-1 block break-words text-[10px] leading-snug text-ink-muted">{fact.limitation}</span>
                ) : null}
              </span>
              {fact.authority === "conflict" ? (
                <TriangleAlert size={17} className="shrink-0 text-amber-300" aria-hidden="true" />
              ) : fact.authority === "official_exact" ? (
                <ShieldCheck size={17} className="shrink-0 text-sky-300" aria-hidden="true" />
              ) : (
                <Info size={17} className="shrink-0 text-ink-muted" aria-hidden="true" />
              )}
            </summary>
            <div className="mt-2 border-t border-surface-border/60 pt-2 text-[11px] leading-relaxed text-ink-muted">
              <p className="font-semibold text-sky-200">
                {knowledgeAuthorityLabel(fact.authority)}
              </p>
              {fact.kind === "presentation" && humanizeOfficialPresentation(fact.value) !== fact.value ? (
                <details className="mt-2">
                  <summary className="min-h-9 cursor-pointer text-ink-secondary">Ver descrição técnica original</summary>
                  <p className="break-words font-mono text-[10px]">{fact.value}</p>
                </details>
              ) : null}
              {fact.scope && <p>Escopo: {({personal:"Cadastro pessoal",product:"Produto da referência",substance:"Substância",reference:"Referência"})[fact.scope]}.</p>}
              {fact.actuality==="historical"&&<p>Fonte histórica; vigência atual não confirmada.</p>}
              {fact.sources&&fact.sources.length>1&&<details className="mt-2"><summary className="min-h-11 cursor-pointer text-ink-secondary">Fontes por vínculo</summary><div className="space-y-2">{Array.from(new Map(fact.sources.map(source=>[documentarySourceIdentityXIX(source),source])).values()).map(source=>{const link=documentarySourceLinkXIX(source);return <div key={documentarySourceIdentityXIX(source)} className="break-words rounded-lg border border-surface-border/40 p-2"><p>{source.label} · {source.version||"Versão não informada"}</p><p>{source.active===false?"Fonte histórica":source.active===true?"Versão marcada ativa no catálogo":"Estado da fonte não confirmado"}</p>{source.publishedAt&&<p>Publicação informada: {formatRegulatoryVerificationDate(source.publishedAt)}</p>}{source.verifiedAt&&<p>Registro no catálogo: {formatRegulatoryVerificationDate(source.verifiedAt)}</p>}{link&&<a href={link} target="_blank" rel="noopener noreferrer" className="inline-flex min-h-11 items-center text-xs font-semibold text-sky-200 underline underline-offset-2">Consultar fonte oficial</a>}</div>})}</div></details>}
              {fact.source ? (
                <p className="mt-1">
                  Origem: {fact.source.label}
                  {fact.source.authority === "anvisa" ? " · Anvisa" : ""}
                </p>
              ) : null}
              {fact.catalogVersion ? (
                <details><summary className="min-h-11 cursor-pointer py-2">Versão e proveniência</summary><p className="select-all [overflow-wrap:anywhere]">Versão: {fact.catalogVersion}</p></details>
              ) : null}
              {fact.verifiedAt ? (
                <p>
                  Data registrada de verificação/importação:{" "}
                  {formatRegulatoryVerificationDate(fact.verifiedAt)}
                </p>
              ) : null}
              {fact.source?.publishedAt&&<p>Publicação informada pela fonte: {formatRegulatoryVerificationDate(fact.source.publishedAt)}</p>}
              {fact.source&&documentarySourceLinkXIX(fact.source)&&<a href={documentarySourceLinkXIX(fact.source)!} target="_blank" rel="noopener noreferrer" className="mt-1 inline-flex min-h-11 items-center text-xs font-semibold text-sky-200 underline underline-offset-2">Consultar fonte oficial</a>}
              {(fact.source||fact.verifiedAt)&&<p className="mt-1">A data de verificação ou importação não comprova a vigência atual da fonte.</p>}
              {fact.declaredValue && fact.officialValue ? (
                <p className="mt-1">
                  Declarado: {fact.declaredValue} · Catálogo:{" "}
                  {fact.officialValue}
                </p>
              ) : null}
              {fact.limitation ? (
                <p className="mt-2 flex items-start gap-1.5">
                  <Info size={13} className="mt-0.5 shrink-0" />
                  {fact.limitation}
                </p>
              ) : null}
            </div>
          </details>
        ))}
      </div>
      {Boolean(resolution.unavailable?.length) && <details className="mt-3 min-w-0 rounded-xl border border-surface-border/60 bg-surface/45 p-3"><summary className="min-h-11 cursor-pointer py-2 text-xs font-semibold text-ink-secondary">Informações ainda indisponíveis ({resolution.unavailable?.length})</summary><div className="space-y-1 text-xs text-ink-muted">{resolution.unavailable?.map(item=><p key={item}>{item}</p>)}</div></details>}
      <div className="mt-3"><MedicationCatalogPresentations360 reference={reference}/></div>
      <p className="mt-3 text-[11px] leading-relaxed text-ink-muted">
        O VAULT organiza fatos regulatórios e registros pessoais. Não
        diagnostica, não presume segurança de uma dose e não altera prescrição.
      </p>
      <div className="mt-3">
        <MedicationOfficialGuidanceMacro1 medication={medication} />
      </div>
    </section>
  );
}
