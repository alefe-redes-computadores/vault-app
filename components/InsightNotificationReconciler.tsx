"use client";

import { useEffect, useState } from "react";
import {scheduleWithInbox,cancelInboxFacts,produceInternalBrainCommunication,brainInboxSourceKey} from "@/lib/notification-inbox/native";
import {hasCommunicatedBrainSource,type InboxCommunication} from "@/lib/notification-inbox/domain";
import {readNotificationInbox} from "@/lib/repositories/notificationInbox";
import { withVaultNotificationReconciliation } from "@/lib/notification-reconciliation";
import { useNotificationRecoveryM99P2 } from "@/hooks/useNotificationRecoveryM99P2";
import { LocalNotifications } from "@capacitor/local-notifications";

import { useActivePersonId } from "@/hooks/useActivePersonId";
import { useAuth } from "@/hooks/useAuth";
import { brainV5IsSnoozed, brainV5Journeys, brainV5MatchesCurrentEvaluation } from "@/lib/health-intelligence/brain-v5";
import { useSharedHealthIntelligence as useHealthIntelligence, useSharedBrainLedger } from "@/contexts/HealthIntelligenceContext";
import { isVaultAndroid, isVaultNative } from "@/lib/native-runtime";
import {
  ensureVaultNotificationChannel,
  isNotificationPreferenceEnabled,
  VAULT_NOTIFICATION_CHANNEL_ID,
} from "@/lib/notifications";
import { getVaultBrainNotificationPresentation, isVaultNotificationCategoryEnabled } from "@/lib/notification-preferences";
import {
  getHealthInsightNotificationRoute,
  getDiscreetContextualNotificationCopy,
  getPrivacySafeBrainNotificationCopy,
  getProtectedBrainNotificationCopy,
  getBrainInboxCopy,
  rankHealthInsightNotificationCandidates,
  brainNoticeRevision,
  isCurrentBrainNotice,
} from "@/lib/health-intelligence/notification-policy";
import {
  recordHealthInsightDelivery,
  pruneHealthInsightMemory,
  shouldDeliverHealthInsight,
  readHealthInsightMemory,
  shouldCommunicateBrainRevision,
} from "@/lib/health-intelligence/insight-memory";
import {
  carePlanNotificationId,
  carePlanNotificationFingerprint,
  carePlanNotificationBody,
  isCurrentCarePlanAlarm,
  isEligibleCarePlanNotification,
  pruneCarePlanNotificationMemory,
  decideCarePlanNotification,
  recordCarePlanNotification,
} from "@/lib/health-intelligence/care-plan-notification";

const PROTECTED_CHANNEL = "vault_brain_protected_v1";
const PROTECTED_GROUP = "vault_brain_protected:";

async function protectedBrainChannel(): Promise<boolean> {
  if (!isVaultAndroid()) return false;
  try {
    await LocalNotifications.createChannel({
      id: PROTECTED_CHANNEL, name:"Avisos detalhados do Brain", importance:3, visibility:-1,
    });
    const {channels} = await LocalNotifications.listChannels();
    return channels.some(channel=>channel.id===PROTECTED_CHANNEL && channel.visibility===-1 && (channel.importance ?? 0)>0);
  } catch { return false; }
}

function stableId(value: string) {
  let hash = 2166136261;

  for (let index = 0; index < value.length; index += 1) {
    hash ^= value.charCodeAt(index);
    hash = Math.imul(hash, 16777619);
  }

  return 1_500_000_000 + ((hash >>> 0) % 400_000_000);
}

// VAULT_INSIGHT_RECONCILER_V61
export function InsightNotificationReconciler() {
  const { activePersonId } = useActivePersonId();
  const { user,loading:authLoading } = useAuth();
  const { insights, careCommand, context, isLoading } = useHealthIntelligence();
  const sharedLedger=useSharedBrainLedger();
  const recoveryRevision = useNotificationRecoveryM99P2();
  const [preferenceRevision,setPreferenceRevision]=useState(0);
  useEffect(()=>{
    const refresh=()=>setPreferenceRevision(n=>n+1);
    window.addEventListener("vault:notification-preferences-changed",refresh);
    return()=>window.removeEventListener("vault:notification-preferences-changed",refresh);
  },[]);

  useEffect(() => {
    if (authLoading) return;
    let cancelled = false;
    const userId = user?.id;
    const personId = activePersonId;
    const owns = (extra: Record<string,unknown> | undefined) =>
      extra?.vaultCarePlan === true || extra?.vaultHealthInsight === true;
    // Use the existing native serialization queue shared by reminder reconciliation.
    // Every queued reconciliation checks its scope again after each native await.
    void (async () => {
      await withVaultNotificationReconciliation(async () => {
        if (cancelled) return;
        const native = isVaultNative();
        const pending = native ? await LocalNotifications.getPending() : {notifications:[]};
        if (cancelled) return;
        const contextual = pending.notifications.filter(n=>owns(n.extra));
        const categoryEnabled = isVaultNotificationCategoryEnabled("insights");
        const notificationsEnabled = isNotificationPreferenceEnabled() && categoryEnabled;
        const permission = native ? await LocalNotifications.checkPermissions() : {display:"denied"};
        if(cancelled)return;
        const disabled = !userId || !personId || !notificationsEnabled || permission.display !== "granted";
        const presentation = getVaultBrainNotificationPresentation(userId,personId);
        let protectedMode = !disabled && presentation==="detailed" && await protectedBrainChannel();
        if (cancelled) return;
        const groupForScope = PROTECTED_GROUP + JSON.stringify([userId,personId]);
        if (isVaultAndroid()) {
          try {
            const delivered = await LocalNotifications.getDeliveredNotifications();
            if (cancelled) return;
            const exposed = delivered.notifications.filter(n=>n.group?.startsWith(PROTECTED_GROUP) && (!protectedMode || n.group!==groupForScope));
            if (exposed.length) await LocalNotifications.removeDeliveredNotifications({notifications:exposed});
          } catch { protectedMode = false; }
        }
        if (cancelled) return;
        const effectiveMode=protectedMode?"detailed":presentation==="discreet"?"discreet":"contextual";
        const careMode=effectiveMode==="discreet"?"discreet":"contextual";
        const obsolete = contextual.filter(n=>disabled||n.extra?.userId!==userId||n.extra?.personId!==personId||n.extra?.discreetVersion!==1||(n.extra?.protectedCopy===true&&!protectedMode)||n.extra?.copyMode!==(n.extra?.vaultCarePlan===true?careMode:effectiveMode));
        if(obsolete.length){await LocalNotifications.cancel({notifications:obsolete.map(n=>({id:n.id}))});await cancelInboxFacts(obsolete);}
        if(cancelled||!categoryEnabled||!user?.id||!activePersonId||sharedLedger.isLoading||sharedLedger.scopeKey!==JSON.stringify([user.id,activePersonId]))return;
        const contextualCopy = presentation !== "discreet";
        const ownerKey = `${user.id}:${activePersonId}`;
        // Unavailable or still-loading context is not evidence that a pendency was resolved.
        if (isLoading || !context || context.userId !== user.id || context.personId !== activePersonId) return;
        pruneHealthInsightMemory(activePersonId);
        const plan = careCommand?.plan?.ownerKey===ownerKey ? careCommand.plan : null;
        const planMemory = plan ? pruneCarePlanNotificationMemory(plan) : null;
        const planDecision = plan ? decideCarePlanNotification(plan, planMemory) : null;

        const ledger=sharedLedger.records;
        const snoozedIds=new Set(ledger.filter(item=>brainV5IsSnoozed(item)).map(item=>item.insight_id));
        const journeyPrimaryIds=new Set(brainV5Journeys(ledger).filter(item=>!brainV5IsSnoozed(item.primary)).map(item=>item.primary.insight_id));
        // Do not send a prior ledger version while the shared provider is reconciling
        // a changed evaluation. Exact snapshot identity is already the Brain contract.
        const insightById=new Map(insights.map(insight=>[insight.id,insight]));
        const currentRecords=new Map(ledger.flatMap(row=>{
          const insight=insightById.get(row.insight_id);
          return insight&&brainV5MatchesCurrentEvaluation(row,insight)?[[row.insight_id,row] as const]:[];
        }));
        const candidates=rankHealthInsightNotificationCandidates(insights,Math.max(5,insights.length)).filter(candidate=>!snoozedIds.has(candidate.id)&&journeyPrimaryIds.has(candidate.id)&&currentRecords.has(candidate.id));
        const eligible = candidates.map(
          (candidate) => ({
            candidate,
            decision: shouldDeliverHealthInsight(activePersonId, candidate),
          })
        );
        // Device permission is a transport constraint, not an authority over internal communications.
        // Same candidate ranking, exact revision and existing cooldown/occurrence policy.
        let priorRows:InboxCommunication[]=[];
        try{priorRows=(await readNotificationInbox(user.id)).filter(r=>r.person_id===activePersonId&&hasCommunicatedBrainSource(r));}catch{/* exact revision memory prevents periodic duplicate scheduling */ }
        const priorInternal=new Set(priorRows.map(r=>r.source_key??r.id));
        if(cancelled)return;
        const insightExtra=(candidate:typeof insights[number])=>{const current=currentRecords.get(candidate.id);return current?{type:"health_insight",vaultHealthInsight:true,insightId:candidate.id,brainRevision:brainNoticeRevision(current)}:null;};
        const careExtra=planDecision?.item?{type:"care_plan",vaultCarePlan:true,carePlanItemId:planDecision.item.id,careOccurrence:carePlanNotificationFingerprint(planDecision.item)}:null;
        const careKey=careExtra?await brainInboxSourceKey(user.id,activePersonId,careExtra).catch(()=>undefined):undefined;
        const keys=new Map<string,string|undefined>();
        for(const item of eligible){const extra=insightExtra(item.candidate);keys.set(item.candidate.id,extra?await brainInboxSourceKey(user.id,activePersonId,extra).catch(()=>undefined):undefined);}
        const novel=eligible.filter(item=>{
          const current=currentRecords.get(item.candidate.id),key=keys.get(item.candidate.id);
          return !!current&&shouldCommunicateBrainRevision({decision:item.decision,previous:readHealthInsightMemory(activePersonId,item.candidate),revision:brainNoticeRevision(current),detectedAt:current.last_detected_at,alreadyCommunicated:!!key&&priorInternal.has(key),knownOtherRevision:!!key&&priorRows.some(row=>row.source_key&&row.source_key!==key&&row.destination.kind==="brain"&&!row.destination.parentId&&row.destination.id===item.candidate.id)});
        });
        const selected = novel[0];
        const publishInternal=async(items:typeof novel)=>{for(const item of items){if(cancelled)return;const extra=insightExtra(item.candidate);if(extra)try{await produceInternalBrainCommunication(user.id,activePersonId,extra,getBrainInboxCopy(item.candidate));}catch{if(typeof window!=='undefined')window.dispatchEvent(new Event('vault:inbox-storage-error'));}}};
        if(cancelled)return;
        if(disabled){
          // In-app communication does not require notification permission.
          // Keep each genuine eligible revision, rather than a generic reminder.
          await publishInternal(novel);
          if(!cancelled&&plan&&planDecision?.deliver&&planDecision.item&&careExtra&&careKey&&!priorInternal.has(careKey)){
            await produceInternalBrainCommunication(user.id,activePersonId,careExtra,{title:planDecision.item.title.slice(0,180),body:carePlanNotificationBody(planDecision.item)});
          }
          return;
        }

        // Preserve an already accepted, still-valid alarm across ranking changes.
        // Only an authoritative snapshot can mark an occurrence obsolete.
        const obsoleteIds=new Set(obsolete.map(n=>n.id));
        const activeCare=new Map((plan?.items??[]).filter(isEligibleCarePlanNotification).map(item=>[carePlanNotificationId(ownerKey,item),item]));
        const activeInsights=new Map(rankHealthInsightNotificationCandidates(insights,Math.max(5,insights.length)).map(item=>[item.id,item] as const));
        const stale=contextual.filter(n=>{
          if(obsoleteIds.has(n.id))return false;
          const extra=n.extra;
          if(extra?.vaultCarePlan===true) {
            if(!plan)return false;
            const item=activeCare.get(n.id);
            return !item||!isCurrentCarePlanAlarm(item,planMemory,extra);
          }
          if(typeof extra?.insightId!=="string"||!activeInsights.has(extra.insightId)||snoozedIds.has(extra.insightId))return true;
          const current=activeInsights.get(extra.insightId)!;
          return !isCurrentBrainNotice(extra,currentRecords.get(extra.insightId),getHealthInsightNotificationRoute(current));
        });
        if(stale.length){await LocalNotifications.cancel({notifications:stale.map(n=>({id:n.id}))});await cancelInboxFacts(stale);}
        if(cancelled)return;
        // At most one contextual alarm pending. Do not flood the shade after an unrelated recomputation.
        const staleIds=new Set(stale.map(n=>n.id));
        if(contextual.some(n=>!obsoleteIds.has(n.id)&&!staleIds.has(n.id))){await publishInternal(novel);return;}
        await ensureVaultNotificationChannel();
        if(cancelled||!isNotificationPreferenceEnabled()||!isVaultNotificationCategoryEnabled("insights"))return;

        if (plan && planDecision?.deliver && planDecision.item && (!careKey||!priorInternal.has(careKey)) && selected?.candidate.gravidadeSeguranca!=="critica") {
          await publishInternal(novel);
          if(cancelled)return;
          const item=planDecision.item;
          const scheduledAt=Date.now()+2500;
          const nextId=carePlanNotificationId(plan.ownerKey,item);
          await scheduleWithInbox([{
            id:nextId,...(contextualCopy ? getPrivacySafeBrainNotificationCopy("care_plan",item.phenomenon) : getDiscreetContextualNotificationCopy("care_plan")),schedule:{at:new Date(scheduledAt),allowWhileIdle:true},
            channelId:VAULT_NOTIFICATION_CHANNEL_ID,
            extra:{type: "care_plan",vaultCarePlan:true,discreetVersion:1,copyMode:careMode,userId:user.id,personId:activePersonId,carePlanItemId:item.id,careOccurrence:carePlanNotificationFingerprint(item),targetRoute: item.href,memoryReason:planDecision.reason},
          }],notifications=>LocalNotifications.schedule({notifications}),new Map([[nextId,{title:item.title.slice(0,180),body:carePlanNotificationBody(item)}]]));
          if(cancelled){await LocalNotifications.cancel({notifications:[{id:nextId}]});return;}
          recordCarePlanNotification(plan, item, scheduledAt);
          return;
        }

        if (!selected) return;
        // Preserve other new material observations inside the single inbox;
        // the highest priority item alone competes for a native alarm.
        await publishInternal(novel.slice(1));
        if(cancelled)return;
        const { candidate, decision }=selected;
        const currentRecord=currentRecords.get(candidate.id);
        if(!currentRecord)return;
        const scheduledAt=Date.now()+2500;
        const id=stableId(`${activePersonId}:${candidate.id}`);
        await scheduleWithInbox([{
          id,...(protectedMode ? getProtectedBrainNotificationCopy(candidate) : contextualCopy ? getPrivacySafeBrainNotificationCopy("health_insight",candidate.categoria) : getDiscreetContextualNotificationCopy("health_insight")),schedule:{at:new Date(scheduledAt),allowWhileIdle:true},
          channelId:protectedMode ? PROTECTED_CHANNEL : VAULT_NOTIFICATION_CHANNEL_ID,
          group:protectedMode ? groupForScope : undefined,
          extra:{type:"health_insight",vaultHealthInsight:true,discreetVersion:1,protectedCopy:protectedMode,copyMode:effectiveMode,brainRevision:brainNoticeRevision(currentRecord),userId:user.id,personId:activePersonId,insightId:candidate.id,targetRoute:getHealthInsightNotificationRoute(candidate),memoryReason:decision.reason},
        }],notifications=>LocalNotifications.schedule({notifications}),new Map([[id,getBrainInboxCopy(candidate)]]));
        if(cancelled){await LocalNotifications.cancel({notifications:[{id}]});return;}
        // The timestamp records accepted scheduling, not delivery.
        recordHealthInsightDelivery(activePersonId,candidate,scheduledAt,brainNoticeRevision(currentRecord));
      });
    })().catch(()=>{if(!cancelled&&typeof window!=="undefined")window.dispatchEvent(new Event("vault:inbox-storage-error"));});
    return () => { cancelled = true; };
  }, [activePersonId, careCommand, insights, context, isLoading, sharedLedger, user?.id, preferenceRevision,authLoading,recoveryRevision]);
  return null;
}
