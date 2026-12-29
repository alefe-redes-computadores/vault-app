"use client";

import { useEffect, useState } from "react";
import { HEALTH_REMINDER_ATTEMPT_EVENT,HEALTH_REMINDER_SUCCESS_EVENT,settleHealthReminderAttempt } from "@/lib/health-reminders/reconciliation-status";
import {retryDocumentCleanupsH,documentCleanupScopesFromQueueH} from "@/lib/health-reminders/document-expiry-cleanup-h";
import {cancelDocumentExpiryNotification} from "@/lib/notifications";
import { useRouter } from "next/navigation";
import { useLiveQuery } from "dexie-react-hooks";
import { App } from "@capacitor/app";
import { LocalNotifications } from "@capacitor/local-notifications";

import { useAuth } from "@/hooks/useAuth";
import { useActivePersonId } from "@/hooks/useActivePersonId";
import { db } from "@/lib/db";
import { isVaultNative } from "@/lib/native-runtime";
import { runAfterVaultBiometricUnlock } from "@/lib/notification-navigation";
import { reconcileHealthReminderNotifications } from "@/lib/health-reminders/scheduler";
import {
  reconcileHealthEventNotifications,
  type HealthEventNotificationInput,
} from "@/lib/health-reminders/event-scheduler";
import { projectPrescriptionReminderEvents } from "@/lib/health-intelligence/prescription-reminder-events";
import { getLocalTodayISO } from "@/lib/health-utils";
import { projectExamWorkspaceM2, type ExamWorkspaceM2 } from "@/lib/clinical-exams-m2/domain";
import { reconcileExamSessionNotificationsM2 } from "@/lib/clinical-exams-m2/notifications";
import {checkinInvitationsP2,dailyCheckinBudgetP2} from "@/lib/m3/checkins-p2";
import type {EventPolicyRecordP2} from "@/lib/m3/policy-record-p2";
import { isFutureAcquisition, isOpenLegacyAcquisitionPlan, isPrescriptionOnly, renewalEventDate } from "@/lib/health-supply/renewal-event";

export const HEALTH_REMINDERS_RECONCILE_EVENT =
  "vault:health-reminders-reconcile";

type NotificationExtra = {
  type?: string;
  reminderId?: string;
  vaultHealthEvent?: boolean;
  userId?: string;
  personId?: string;
  targetRoute?: string;
  vaultHealthInsight?: boolean;
  vaultCarePlan?: boolean;
  insightId?: string;
};

export function HealthReminderReconciler() {
  const router = useRouter();
  const { user,loading:authLoading } = useAuth();
  const { activePersonId, changePerson } = useActivePersonId();

  const [projectionRevision,setProjectionRevision]=useState(0);
  const notificationContext = useLiveQuery(
    async () => {
      if (!user) {
        return {
          reminders: [],
          events: [] as HealthEventNotificationInput[],
          policies: [] as EventPolicyRecordP2[],
          prescriptionDocumentIds: [] as string[], suppressedRenewalIds: [] as string[], ownerId: null,
          examWorkspacesM2: [] as ExamWorkspaceM2[],
        };
      }

      const [reminders, consultas, exames, retiradas, renovacoes, cirurgias, policies, medications, documents, links] = await Promise.all([
        db.health_reminders.where("user_id").equals(user.id).toArray(),
        db.consultas.where("user_id").equals(user.id).toArray(),
        db.exames.where("user_id").equals(user.id).toArray(),
        db.retiradas.where("user_id").equals(user.id).toArray(),
        db.renovacoes.where("user_id").equals(user.id).toArray(),
        db.cirurgias.where("user_id").equals(user.id).toArray(),
        db.notification_policies_p2.where("user_id").equals(user.id).toArray(),
        db.medicamentos.where("user_id").equals(user.id).toArray(),
        db.documents.where("user_id").equals(user.id).toArray(),
        db.a1_prescription_links.where("user_id").equals(user.id).toArray(),
      ]);

      // M2 projection reads canonical rows; legacy exams are never copied or overwritten.
      const [examOrdersM2,examItemsM2,examSessionsM2,examSessionLinksM2]=await Promise.all([
        db.exam_orders.where('user_id').equals(user.id).toArray(),
        db.exam_order_items.where('user_id').equals(user.id).toArray(),
        db.exam_sessions.where('user_id').equals(user.id).toArray(),
        db.exam_session_items.where('user_id').equals(user.id).toArray(),
      ]);
      const personIdsM2=new Set(examOrdersM2.map(o=>o.person_id));
      const examWorkspacesM2=[...personIdsM2].flatMap(pid=>
        projectExamWorkspaceM2(examOrdersM2,examItemsM2,examSessionsM2,examSessionLinksM2,user.id,pid));

      /*
       * V36.1:
       * Os tipos históricos de Consulta/Exame/Retirada ainda admitem
       * id/person_id opcionais, embora os repositories persistam ambos.
       * Não usamos non-null assertion: registro incompleto simplesmente
       * não vira alarme nativo.
       *
       * Exame não possui campo status no contrato atual. Para ele,
       * existência + data/hora futura é o contrato de agenda. A exclusão
       * remove o registro e a próxima reconciliação remove o alarme.
       */
      const events: HealthEventNotificationInput[] = [];

      for (const item of consultas) {
        const id = item.id?.trim();
        const personId = item.person_id?.trim();
        const eventUserId = item.user_id?.trim();
        if (!id || !personId || !eventUserId) continue;

        events.push({
          id,
          userId: eventUserId,
          personId,
          kind: "consulta",
          title: item.motivo?.trim() || "Consulta agendada",
          date: item.data,
          time: item.horario,
          status: item.status,
          targetRoute: `/saude/consultas/detalhes?id=${encodeURIComponent(id)}`,
        });
      }

      for (const item of cirurgias) {
        const id=item.id?.trim(),personId=item.person_id?.trim(),eventUserId=item.user_id?.trim();
        if(!id||!personId||!eventUserId)continue;
        events.push({id,userId:eventUserId,personId,kind:"cirurgia",title:item.procedimento||"Cirurgia cadastrada",
          date:item.data,time:item.horario,status:item.status,targetRoute:`/saude/cirurgias/detalhes?id=${encodeURIComponent(id)}`});
      }
      for (const item of exames) {
        const id = item.id?.trim();
        const personId = item.person_id?.trim();
        const eventUserId = item.user_id?.trim();
        if (!id || !personId || !eventUserId) continue;

        events.push({
          id,
          userId: eventUserId,
          personId,
          kind: "exame",
          title: item.nome?.trim() || "Exame agendado",
          date: item.data,
          time: item.horario,
          status: "agendada",
          targetRoute: `/saude/exames/detalhes?id=${encodeURIComponent(id)}`,
        });
        if(item.data_retorno)events.push({id,userId:eventUserId,personId,kind:"retorno",title:`Retorno de exame · ${item.nome}`,
          date:item.data_retorno,status:"agendada",targetRoute:`/saude/exames/detalhes?id=${encodeURIComponent(id)}`});
      }

      for (const item of retiradas) {
        const id = item.id?.trim();
        const personId = item.person_id?.trim();
        const eventUserId = item.user_id?.trim();
        if (!id || !personId || !eventUserId) continue;

        events.push({
          id,
          userId: eventUserId,
          personId,
          kind: "retirada",
          title:
            item.medicamento_nome?.trim() ||
            item.medicamento_dosagem?.trim() ||
            "Retirada de medicamento",
          date: item.data,
          time: item.horario,
          status: item.realizada_em || item.renovacao_realizada_id ? "realizada" : item.status,
          targetRoute: `/saude/retiradas/detalhes?id=${encodeURIComponent(id)}`,
        });
      }

      const today = getLocalTodayISO();
      for (const item of renovacoes) {
        const id=item.id?.trim(), personId=item.person_id?.trim(), eventUserId=item.user_id?.trim();
        if(!id||!personId||!eventUserId||isPrescriptionOnly(item)||!isOpenLegacyAcquisitionPlan(item,today,retiradas))continue;
        events.push({id,userId:eventUserId,personId,kind:"compra",title:item.medicamento_nome?.trim()||"Medicamento planejado",date:renewalEventDate(item).slice(0,10),status:"agendada",targetRoute:`/saude/renovacao/detalhes?id=${encodeURIComponent(id)}`});
      }

      const prescriptionProjection=projectPrescriptionReminderEvents({userId:user.id,today,medications,documents,renewals:renovacoes,withdrawals:retiradas,links});
      events.push(...prescriptionProjection.events);
      // Convites opcionais: jamais importar notificações retroativas nem inferir consulta concluída.
      const rawCheckins = [] as ReturnType<typeof checkinInvitationsP2>;
      for(const consultation of consultas){
        if(!consultation.id||!consultation.person_id||consultation.status!=="realizada")continue;
        const policy=policies.find(p=>p.user_id===user.id&&p.person_id===consultation.person_id&&p.event_kind==="checkin"&&p.event_id===consultation.id)??null;
        for(const invitation of checkinInvitationsP2({appointmentId:consultation.id,consultDate:consultation.data,status:consultation.status,policy,now:new Date()}))
          rawCheckins.push(invitation);
      }
      // Cada pessoa tem seu próprio limite diário; jamais silenciar um familiar por causa de outro.
      const ownerCheckinGroups = new Map<string, typeof rawCheckins>();
      for(const row of rawCheckins){
        const consult=consultas.find(c=>c.id===row.appointmentId);
        if(!consult?.person_id)continue;
        const group=ownerCheckinGroups.get(consult.person_id)??[];group.push(row);ownerCheckinGroups.set(consult.person_id,group);
      }
      for(const personRows of ownerCheckinGroups.values())for(const row of dailyCheckinBudgetP2(personRows)){
        const consultation=consultas.find(c=>c.id===row.appointmentId);
        if(!consultation?.person_id)continue;
        events.push({id:row.id,sourceId:row.appointmentId,userId:user.id,personId:consultation.person_id,
          kind:"checkin",title:"Acompanhamento voluntário do Vault",date:row.date,time:row.time,status:"agendada",
          targetRoute:`/saude/lembretes?checkin=${encodeURIComponent(row.appointmentId)}&dia=${row.day}`});
      }
      return { reminders, events, policies:policies.filter(p=>p.user_id===user.id), examWorkspacesM2, ownerId:user.id, prescriptionDocumentIds:prescriptionProjection.documentIds, suppressedRenewalIds:prescriptionProjection.suppressedRenewalIds };
    },
    [user?.id,projectionRevision]
  );

  useEffect(()=>{
    if(authLoading||!notificationContext||notificationContext.ownerId!==(user?.id??null)||!isVaultNative())return;
    let disposed=false;
    void settleHealthReminderAttempt([
      ()=>reconcileHealthReminderNotifications(notificationContext.reminders),
      ()=>reconcileHealthEventNotifications(notificationContext.events,notificationContext.policies,notificationContext.prescriptionDocumentIds,notificationContext.suppressedRenewalIds),
      ()=>reconcileExamSessionNotificationsM2(notificationContext.examWorkspacesM2),
      async()=>{
        const uid=user?.id;if(!uid||disposed)return;
        const deletions=await db.syncQueue.where("table").equals("documents").filter(row=>row.operation==="delete").toArray();
        if(disposed)return;
        await retryDocumentCleanupsH(uid,{
          current:()=>!disposed,
          read:id=>db.documents.get(id),
          ownsPerson:async id=>(await db.persons.get(id))?.user_id===uid,
          cancel:scope=>cancelDocumentExpiryNotification(scope.documentId,scope),
        },undefined,documentCleanupScopesFromQueueH(uid,deletions));
      },
    ]).then(status=>{
      // A superseded snapshot must not announce reconciliation for the new account.
      if(disposed)return;
      window.dispatchEvent(new CustomEvent(HEALTH_REMINDER_ATTEMPT_EVENT,{detail:{status}}));
      if(status==="settled")window.dispatchEvent(new Event(HEALTH_REMINDER_SUCCESS_EVENT));
    });
    return()=>{disposed=true;};
  },[notificationContext,user?.id,authLoading]);

  useEffect(() => {
    if (!isVaultNative()) return;

    const handleManualReconcile = () => setProjectionRevision(n=>n+1);
    window.addEventListener("vault:notification-preferences-changed",handleManualReconcile);
    window.addEventListener(
      HEALTH_REMINDERS_RECONCILE_EVENT,
      handleManualReconcile
    );

    let removeResume: (() => void) | undefined;

    let disposed=false;
    void App.addListener("resume", handleManualReconcile).then((handle) => {
      if(disposed) void handle.remove(); else removeResume = () => void handle.remove();
    });

    return () => {
      window.removeEventListener(
        HEALTH_REMINDERS_RECONCILE_EVENT,
        handleManualReconcile
      );
      window.removeEventListener("vault:notification-preferences-changed",handleManualReconcile);
      disposed=true;
      removeResume?.();
    };
  }, []);

  useEffect(() => {
    if (!isVaultNative() || !user) return;

    let removeAction: (() => void) | undefined;

    void LocalNotifications.addListener(
      "localNotificationActionPerformed",
      ({ notification }) => {
        const extra = notification.extra as NotificationExtra | undefined;

        // VAULT_NOTIFICATION_SINGLE_ENTRY_V87
        // Providers captura estes tipos desde o cold start. O listener
        // histórico permanece somente para compatibilidade com payloads
        // antigos que não carregavam type explícito.
        if (
          extra?.type === "dose_stock_review" ||
          extra?.type === "dose_reminder_group" ||
          extra?.type === "dose_overdue_group" ||
          extra?.type === "health_reminder" ||
          extra?.type === "health_event" ||
          extra?.type === "health_insight" ||
          extra?.type === "care_plan" ||
          extra?.vaultHealthEvent === true ||
          extra?.vaultHealthInsight === true ||
          extra?.vaultCarePlan === true
        ) {
          return;
        }

        void (async () => {
          if (extra?.reminderId) {
            const rule = await db.health_reminders.get(extra.reminderId);

            if (
              !rule ||
              rule.user_id !== user.id ||
              rule.status !== "active"
            ) {
              return;
            }

            const person = await db.persons.get(rule.person_id);
            if (!person || person.user_id !== user.id) return;

            if (rule.person_id !== activePersonId) {
              await changePerson(rule.person_id);
            }

            runAfterVaultBiometricUnlock(() => {
              router.push(rule.target_route);
            });
            return;
          }

          // VAULT_GROUPED_DOSE_DEEPLINK_PRE_APK
          if (
            extra?.type === "dose_reminder_group" &&
            extra.personId &&
            extra.targetRoute === "/hoje"
          ) {
            const person = await db.persons.get(extra.personId);
            if (!person || person.user_id !== user.id) return;

            if (extra.personId !== activePersonId) {
              await changePerson(extra.personId);
            }

            runAfterVaultBiometricUnlock(() => {
              router.push("/hoje");
            });
            return;
          }

          // VAULT_NOTIFICATION_INSIGHT_DEEPLINK_V51
          if (
            extra?.vaultHealthInsight === true &&
            extra.personId &&
            extra.targetRoute?.startsWith("/")
          ) {
            const person = await db.persons.get(extra.personId);
            if (!person || person.user_id !== user.id) return;
            if (extra.personId !== activePersonId) {
              await changePerson(extra.personId);
            }
            const destination = extra.insightId
              ? `/inteligencia?healthInsight=${encodeURIComponent(extra.insightId)}`
              : "/inteligencia";

            runAfterVaultBiometricUnlock(() => {
              router.push(destination);
            });
            return;
          }

          if (
            extra?.vaultHealthEvent === true &&
            extra.userId === user.id &&
            extra.personId &&
            extra.targetRoute?.startsWith("/saude/")
          ) {
            const person = await db.persons.get(extra.personId);
            if (!person || person.user_id !== user.id) return;

            if (extra.personId !== activePersonId) {
              await changePerson(extra.personId);
            }

            runAfterVaultBiometricUnlock(() => {
              router.push(extra.targetRoute!);
            });
          }
        })().catch((error) =>
          console.error("[Health notification navigation]", error)
        );
      }
    ).then((handle) => {
      removeAction = () => void handle.remove();
    });

    return () => removeAction?.();
  }, [user, activePersonId, changePerson, router]);

  return null;
}
