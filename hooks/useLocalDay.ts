"use client";
import { useEffect,useState } from "react";
import { getLocalTodayISO } from "@/lib/health-utils";
import { subscribeVaultLocalDay } from "@/lib/ui/vault-lifecycle-runtime";

/** One civil-day clock shared by all consumers; no clinical snapshot is cached. */
export function useLocalDay(clockCheckMs?:number):string{
  const [today,setToday]=useState(()=>getLocalTodayISO());
  useEffect(()=>subscribeVaultLocalDay(setToday,clockCheckMs),[clockCheckMs]);
  return today;
}
