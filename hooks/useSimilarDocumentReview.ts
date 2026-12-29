"use client";
import {useLayoutEffect,useRef,useState} from "react";
import {documentsRepository} from "@/lib/repositories/documents";
import {DocumentReviewCancelled,documentSimilarityApproval,type SimilarDocumentCandidate,type SimilarDocumentDraft} from "@/lib/health-documents/similar-document-review";

type Pending={lease:object;userId:string;personId:string;candidates:SimilarDocumentCandidate[];resolve:(proceed:boolean)=>void};
/** Transient per-form decision: no storage, no automatic reuse, no writer permission. */
export function useSimilarDocumentReview(userId:string|undefined,personId:string|null|undefined,editingId?:string){
 const leaseRef=useRef<object|null>(null);
 const pendingRef=useRef<Pending|null>(null);
 const [pending,setPending]=useState<Pending|null>(null);
 useLayoutEffect(()=>{
  const lease={};leaseRef.current=lease;setPending(null);
  return ()=>{leaseRef.current=null;const p=pendingRef.current;if(p?.lease===lease){pendingRef.current=null;p.resolve(false);}};
 },[userId,personId,editingId]);
 function decide(proceed:boolean){
  const p=pendingRef.current;
  if(!p||p.lease!==leaseRef.current)return;
  pendingRef.current=null;setPending(null);p.resolve(proceed);
 }
 async function review(draft:SimilarDocumentDraft){
  const lease=leaseRef.current;
  const assertCurrent=()=>{if(!lease||leaseRef.current!==lease)throw new DocumentReviewCancelled();};
  assertCurrent();
  if(!userId||!personId)throw Error("Não foi possível identificar a pessoa ativa.");
  const scope={userId,personId};
  const matches=await documentsRepository.findSimilar(scope,draft);
  const candidates=editingId?matches.filter(item=>item.id!==editingId):matches;
  assertCurrent();
  if(candidates.length){
   if(pendingRef.current)throw Error("Já existe uma revisão em andamento.");
   const approved=await new Promise<boolean>(resolve=>{const p={lease:lease!,userId,personId,candidates,resolve};pendingRef.current=p;setPending(p);});
   assertCurrent();
   if(!approved)throw new DocumentReviewCancelled();
  }
  return {approval:documentSimilarityApproval(scope,draft,candidates),assertCurrent};
 }
 return {review,candidates:pending&&pending.lease===leaseRef.current&&pending.userId===userId&&pending.personId===personId?pending.candidates:[],decide};
}
