"use client";
import { useEffect, useRef, type Dispatch, type SetStateAction } from "react";
import { useRouter } from "next/navigation";
import { useAuth } from "@/hooks/useAuth";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import { useSharedHealthIntelligence } from "@/contexts/HealthIntelligenceContext";
import { useToast } from "@/components/ToastProvider";
import { runAfterVaultBiometricUnlock } from "@/lib/notification-navigation";
import { resolveContextualNotificationIntent, type ContextualNotificationIntent } from "@/lib/health-intelligence/contextual-notification-entry";

/** CE05: consumes the single Providers intent only after the authenticated profile and shared clinical snapshot are ready. */
export function ContextualNotificationEntry({intent,onConsume}:{intent:ContextualNotificationIntent|null;onConsume:Dispatch<SetStateAction<ContextualNotificationIntent|null>>}){
  const {user,loading}=useAuth();
  const {activePersonId,loading:personLoading}=useActivePersonId();
  const health=useSharedHealthIntelligence();
  const router=useRouter();
  const {showInfo}=useToast();
  const consumed=useRef<ContextualNotificationIntent|null>(null);
  const scope=useRef({userId:user?.id,personId:activePersonId});
  scope.current={userId:user?.id,personId:activePersonId};
  useEffect(()=>{
    if(!intent||consumed.current===intent)return;
    const ready=!loading&&!personLoading&&!health.isLoading&&Boolean(health.context&&health.context.userId===user?.id&&health.context.personId===activePersonId);
    const decision=resolveContextualNotificationIntent(intent,{userId:user?.id,personId:activePersonId,ready},health.careCommand?.plan??null,health.insights);
    if(decision.state==="wait")return;
    consumed.current=intent;
    onConsume(current=>current===intent?null:current);
    if(decision.state==="discard"||!("href" in decision))return;
    runAfterVaultBiometricUnlock(()=>{
      if(scope.current.userId!==intent.userId||scope.current.personId!==intent.personId)return;
      if(decision.state==="unavailable"&&intent.kind==="care_plan")showInfo("Esta pendência não está mais disponível nos registros atuais. Confira o plano de cuidado.");
      router.push(decision.href);
    });
  },[intent,onConsume,user?.id,loading,activePersonId,personLoading,health.context,health.isLoading,health.careCommand,health.insights,router,showInfo]);
  return null;
}
