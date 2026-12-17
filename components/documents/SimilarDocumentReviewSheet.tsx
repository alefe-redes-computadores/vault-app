"use client";
import {useState,useEffect} from "react";
import {FileText} from "lucide-react";
import {BottomSheet} from "@/components/ui/BottomSheet";
import {Button} from "@/components/ui/Button";
import type {SimilarDocumentCandidate} from "@/lib/health-documents/similar-document-review";

const reasons={identificador:"Identificador em comum",vinculo:"Mesmo vínculo e data",titulo:"Mesmo título e data",arquivo:"Mesmo título e nome de arquivo",titulo_formato:"Mesmo título e formato de arquivo"} as const;
export function SimilarDocumentReviewSheet({candidates,onDecision,editing=false}:{editing?:boolean;candidates:readonly SimilarDocumentCandidate[];onDecision:(proceed:boolean)=>void}){
 const [inspected,setInspected]=useState<SimilarDocumentCandidate|null>(null);
 useEffect(()=>{setInspected(null)},[candidates]);
 const selected=candidates.find(item=>item===inspected);
 return <BottomSheet isOpen={candidates.length>0} onClose={()=>onDecision(false)} title="Documento semelhante" titleIcon={<FileText size={21}/>} subtitle={editing?"Confira os registros antes de salvar.":"Confira os registros antes de criar outro."} footer={<div className="flex flex-col gap-2"><Button type="button" variant="primary" onClick={()=>selected?setInspected(null):setInspected(candidates[0])}>{selected?"Voltar à lista":"Conferir documento existente"}</Button><Button type="button" variant="secondary" onClick={()=>onDecision(true)}>{editing?"Salvar alterações neste documento":"Criar documento distinto"}</Button><Button type="button" variant="ghost" onClick={()=>onDecision(false)}>Voltar e conferir</Button></div>}>
  <p className="mb-3 text-sm text-ink-muted">Encontramos documentos com dados em comum. Isso não significa que sejam iguais. {editing?"Os outros registros serão preservados.":"Nenhum registro existente será alterado."}</p>
  <div className="space-y-2">{(selected?[selected]:candidates).map(candidate=><button type="button" onClick={()=>setInspected(candidate)} key={candidate.id} className="w-full text-left rounded-2xl border border-surface-border bg-surface p-3"><p className="break-words font-medium text-ink-primary">{candidate.title||"Documento sem título"}</p><p className="mt-1 text-xs text-ink-muted">{reasons[candidate.reason]}{candidate.date?" · "+candidate.date.split("-").reverse().join("/"):""}</p>{selected&&<span className="mt-2 block text-xs text-ink-secondary">{candidate.reason==="identificador"?"O identificador coincide. Confira se é uma nova versão.":candidate.reason==="arquivo"?"O nome e o título coincidem. O conteúdo dos arquivos pode ser diferente.":candidate.reason==="vinculo"?"O vínculo e a data coincidem. Confira se os registros são distintos.":candidate.reason==="titulo_formato"?"O título e o formato coincidem. O conteúdo pode ser diferente.":"O título e a data coincidem. Confira se é uma nova versão."}</span>}</button>)}</div>
 </BottomSheet>;
}
