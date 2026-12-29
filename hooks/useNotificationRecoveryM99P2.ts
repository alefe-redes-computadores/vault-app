"use client";
/** A shared foreground event invalidates all existing consumers once per burst.
 * Clinical reconciliation and scope checks still belong to the consumers. */
import { useEffect,useState } from "react";
import { subscribeVaultForeground } from "@/lib/ui/vault-lifecycle-runtime";

export function useNotificationRecoveryM99P2(){
  const [revision,setRevision]=useState(0);
  useEffect(()=>subscribeVaultForeground(event=>{
    if(event.resume)setRevision(rev=>rev+1);
  }),[]);
  return revision;
}
