import { cycleAfterOrdinaryUpdate, cycleAfterConfirmedCount, assertCountSnapshot, type StockCountSnapshot } from "@/lib/dose-premium/stock-cycle";
import type { ConnectConnection, ConnectImport } from "@/lib/health-connect/types";
import { resolveWritableSlot } from "@/lib/dose-premium/slot-write-guard";
import type {HealthProfile,HealthDevice} from "@/lib/health-profile/types";
import type {SupplyProcess,SupplyCycle,SupplyItem,SupplyDocumentLink} from "@/lib/health-supply/types";
import type { A1TreatmentPhase, A1PrescriptionLink, A1SupplyLocation } from "@/lib/clinical-a1/types";
import type { SimilarDocumentApproval } from "@/lib/health-documents/similar-document-review";
import type {GalleryUploadRef} from "@/lib/health-documents/gallery-upload-journal";
// lib/db/index.ts

import Dexie, {
  type Table,
  type UpdateSpec,
} from 'dexie';

import type {
  Person,
  Document,
  SyncQueueItem,
  Medicamento,
  UpdateMedicamentoInput,
  Renovacao,
  Retirada,
  Vault,
  VaultMember,
  Medico,
  Farmacia,
  Hospital,
  DoseLog,
  Credential,
  BankCard,
  InstituicaoEnsino,
  Tratamento,
  Exame,
  Cid,
  LocalSaude,
  Consulta,
  Cirurgia,
  AppSettings,
  Versiculo,
  RegistroSaude,
  ActiveProbe,
  ActiveProbeResponse,
} from '@/lib/types';

import type { CareFlowEventM2 } from '@/lib/careflow-m2/domain';
import type { ExamOrderM1, ExamOrderItemM1, ExamSessionM1, ExamSessionItemM1, ClinicalAssetM1, ClinicalAssetLinkM1, ConsultationExamOrderLinkM1 } from '@/lib/clinical-exams-m1/types';
import type { SurgeryConsultationLinkM4P2 } from '@/lib/clinical-journey-m4/surgery-links-p2';
import type { RehabProgramM5, RehabTeamM5, RehabSessionM5, RehabSessionTeamM5, RehabOriginM5, RehabSessionEventM5, RehabMilestoneM5 } from '@/lib/rehab-m5/types';
import type { A5Episode,A5Stay,A5Team,A5Event,A5Relation,A5Discharge } from '@/lib/hospitalizations-a5/types';
import type {A7Event,A7Team} from '@/lib/surgery-a7/types';
import type {SurgicalIntentA7M5,SurgeryEvidenceLinkA7M5} from '@/lib/surgery-continuity-a7m5/types';
import type {A8Course,A8Event} from '@/lib/vaccination-a8/types';
import type {A9Procedure,A9Sensitivity} from '@/lib/clinical-a9/types';
import type { EventPolicyRecordP2 } from '@/lib/m3/policy-record-p2';
import type { VaultLocalPdfM2 } from '@/lib/careflow-m2/pdf-library';
import type { HealthReminderRule } from '@/lib/health-reminders/types';
import type { HealthGoal } from '@/lib/health-goals/types';


import { getLocalTodayISO } from '@/lib/health-utils';

// ============================================================
// HELPERS
// ============================================================

function generateId(): string {
  if (typeof crypto !== 'undefined' && crypto.randomUUID) {
    return crypto.randomUUID();
  }

  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(
    /[xy]/g,
    (c) => {
      const r = (Math.random() * 16) | 0;
      const v = c === 'x' ? r : (r & 0x3) | 0x8;
      return v.toString(16);
    }
  );
}

function nowIso(): string {
  return new Date().toISOString();
}

// ============================================================
// TIPOS INTERNOS DE RELACIONAMENTOS LEGADOS
// ============================================================

interface MedicamentoTratamento {
  id?: string;
  medicamento_id: string;
  tratamento_id: string;
}

interface ExameTratamento {
  id?: string;
  exame_id: string;
  tratamento_id: string;
}

interface AnexoClinico {
  id?: string;
  user_id: string;
  person_id?: string;
  medicamento_id?: string;
  exame_id?: string;
  consulta_id?: string;
  cirurgia_id?: string;
  tratamento_id?: string;
  tipo?: string;
  nome?: string;
  url?: string;
  thumbnail_url?: string;
  created_at?: string;
  updated_at?: string;
  synced?: boolean;
  [key: string]: unknown;
}

// ============================================================
// TIPOS INTERNOS PARA MIGRAÇÕES LEGADAS
//
// Os tipos canônicos atuais exigem person_id em Vault,
// Credential e BankCard.
//
// Porém a migration v34 precisa conseguir ler registros criados
// antes dessa obrigatoriedade.
// ============================================================

type LegacyVault = Omit<Vault, 'person_id'> & {
  person_id?: string;
};

type LegacyCredential = Omit<Credential, 'person_id'> & {
  person_id?: string;
};

type LegacyBankCard = Omit<BankCard, 'person_id'> & {
  person_id?: string;
};

type LegacyVaultMember = Omit<VaultMember, 'status'> & {
  status: VaultMember['status'] | 'rejected';
};

type LegacySyncQueueItem = Omit<SyncQueueItem, 'payload'> & {
  payload: Record<string, unknown>;
};

// ============================================================
// DATABASE
// ============================================================

import { VITAL_STORES, VITAL_RECIPE_STORES } from '@/lib/vital/storage-dexie';
import { DRAFT_STORE } from '@/lib/vital/drafts';
import { VITAL_ACK_STORE } from '@/lib/vital/cloud-transport';
// Evolution: additions to the existing database, never a second Dexie instance.
class VaultDB extends Dexie {
  persons!: Table<Person, string>;
  documents!: Table<Document, string>;
  syncQueue!: Table<SyncQueueItem, string>;

  medicamentos!: Table<Medicamento, string>;
  renovacoes!: Table<Renovacao, string>;
  retiradas!: Table<Retirada, string>;
  fornecimentos!: Table<SupplyProcess,string>;
  fornecimento_ciclos!: Table<SupplyCycle,string>;
  fornecimento_itens!: Table<SupplyItem,string>;
  fornecimento_documentos!: Table<SupplyDocumentLink,string>;

  vaults!: Table<Vault, string>;
  vaultMembers!: Table<VaultMember, string>;

  a1_treatment_phases!: Table<A1TreatmentPhase,string>;
  a1_prescription_links!: Table<A1PrescriptionLink,string>;
  a1_supply_locations!: Table<A1SupplyLocation,string>;
  medicos!: Table<Medico, string>;
  farmacias!: Table<Farmacia, string>;
  hospitais!: Table<Hospital, string>;
  locais!: Table<LocalSaude, string>;

  exames!: Table<Exame, string>;
  doseLogs!: Table<DoseLog, string>;

  credentials!: Table<Credential, string>;
  bankCards!: Table<BankCard, string>;

  instituicoes!: Table<InstituicaoEnsino, string>;
  tratamentos!: Table<Tratamento, string>;
  cids!: Table<Cid, string>;

  consultas!: Table<Consulta, string>;
  cirurgias!: Table<Cirurgia, string>;

  anexos_clinicos!: Table<AnexoClinico, string>;

  settings!: Table<AppSettings, string>;

  medicamento_tratamentos!: Table<MedicamentoTratamento, string>;
  exame_tratamentos!: Table<ExameTratamento, string>;

  versiculos!: Table<Versiculo, string>;

  health_profiles!: Table<HealthProfile,string>;
  health_devices!: Table<HealthDevice,string>;
  health_connect_connections!: Table<ConnectConnection,string>;
  health_connect_imports!: Table<ConnectImport,string>;
  registros_saude!: Table<RegistroSaude, string>;

  careflow_events_m2!: Table<CareFlowEventM2,string>;
  careflow_reports_m2!: Table<VaultLocalPdfM2,string>;
  exam_orders!: Table<ExamOrderM1,string>;
  exam_order_items!: Table<ExamOrderItemM1,string>;
  exam_sessions!: Table<ExamSessionM1,string>;
  exam_session_items!: Table<ExamSessionItemM1,string>;
  clinical_assets!: Table<ClinicalAssetM1,string>;
  clinical_asset_links!: Table<ClinicalAssetLinkM1,string>;
  consultation_exam_order_links!: Table<ConsultationExamOrderLinkM1,string>;
  surgery_consultation_links_m4!: Table<SurgeryConsultationLinkM4P2,string>;
  rehab_programs_m5!: Table<RehabProgramM5,string>;
  rehab_program_team_m5!: Table<RehabTeamM5,string>;
  rehab_sessions_m5!: Table<RehabSessionM5,string>;
  rehab_session_team_m5!: Table<RehabSessionTeamM5,string>;
  rehab_origin_links_m5!: Table<RehabOriginM5,string>;
  rehab_session_events_m5!: Table<RehabSessionEventM5,string>;
  rehab_milestones_m5!: Table<RehabMilestoneM5,string>;
  hospitalizations_a5!: Table<A5Episode,string>;
  hospitalization_stays_a5!: Table<A5Stay,string>;
  hospitalization_team_a5!: Table<A5Team,string>;
  hospitalization_events_a5!: Table<A5Event,string>;
  hospitalization_relations_a5!: Table<A5Relation,string>;
  hospitalization_discharge_a5!: Table<A5Discharge,string>;
  surgery_journey_events_a7!: Table<A7Event,string>;
  surgery_team_a7!: Table<A7Team,string>;
  vaccination_courses_a8!: Table<A8Course,string>;
  vaccination_events_a8!: Table<A8Event,string>;
  surgical_intents_a7m5!: Table<SurgicalIntentA7M5,string>;
  surgery_evidence_links_a7m5!: Table<SurgeryEvidenceLinkA7M5,string>;
  procedure_events_a9!: Table<A9Procedure,string>;
  sensitivity_events_a9!: Table<A9Sensitivity,string>;
  health_reminders!: Table<HealthReminderRule, string>;
  notification_policies_p2!: Table<EventPolicyRecordP2,string>;
  health_goals!: Table<HealthGoal, string>;
  brain_active_probes!: Table<ActiveProbe, string>;
  brain_active_probe_responses!: Table<ActiveProbeResponse, string>;

  constructor() {
    super('vault-db');

    // ==========================================================
    // VERSÃO 2
    // ==========================================================

    this.version(2).stores({
      persons: 'id',
      documents: 'id',
      syncQueue: 'id',
    });

    // ==========================================================
    // VERSÃO 3
    // ==========================================================

    this.version(3).stores({
      medicamentos: 'id',
      renovacoes: 'id',
    });

    // ==========================================================
    // VERSÃO 4
    // ==========================================================

    this.version(4).stores({
      persons: 'id',
      documents: 'id',
      syncQueue: 'id',
      medicamentos: 'id',
      renovacoes: 'id',
      vaults: 'id, user_id, name',
      vaultMembers: 'id',
    });

    // ==========================================================
    // VERSÃO 5
    // ==========================================================

    this.version(5).stores({
      medicos: 'id',
      farmacias: 'id',
      hospitais: 'id',
    });

    // ==========================================================
    // VERSÃO 6
    // ==========================================================

    this.version(6).stores({
      documents: 'id',
    });

    // ==========================================================
    // VERSÃO 7
    // ==========================================================

    this.version(7).stores({
      medicamentos: null,
      renovacoes: null,
    });

    // ==========================================================
    // VERSÃO 8
    // ==========================================================

    this.version(8).stores({
      medicamentos: 'id',
      renovacoes: 'id',
    });

    // ==========================================================
    // VERSÃO 9
    // ==========================================================

    this.version(9).stores({
      doseLogs: 'id',
    });

    // ==========================================================
    // VERSÃO 10
    // ==========================================================

    this.version(10).stores({
      credentials: 'id',
    });

    // ==========================================================
    // VERSÃO 11
    // ==========================================================

    this.version(11).stores({
      bankCards: 'id',
    });

    // ==========================================================
    // VERSÃO 12
    // ==========================================================

    this.version(12).stores({
      instituicoes: 'id',
      tratamentos: 'id',
    });

    // ==========================================================
    // VERSÃO 13
    // ==========================================================

    this.version(13).stores({
      laboratorios: 'id',
    });

    // ==========================================================
    // VERSÃO 14
    // ==========================================================

    this.version(14).stores({
      exames: 'id',
    });

    // ==========================================================
    // VERSÃO 15
    // ==========================================================

    this.version(15).stores({
      medicamento_tratamentos: 'id',
      anexos_clinicos: 'id',
    });

    // ==========================================================
    // VERSÃO 16
    // ==========================================================

    this.version(16).stores({
      cids: 'id',
      exame_tratamentos: 'id',
    });

    // ==========================================================
    // VERSÃO 17
    // ==========================================================

    this.version(17).stores({
      locais: 'id',
      consultas: 'id',
      cirurgias: 'id',
    });

    // ==========================================================
    // VERSÃO 18
    // ==========================================================

    this.version(18)
      .stores({
        persons: 'id, user_id, name, synced, updated_at',

        documents:
          'id, user_id, person_id, category_id, is_favorite, synced, updated_at, vault_id, hospital_id, medico_id',

        medicamentos:
          'id, user_id, person_id, document_id, medico_id, farmacia_id, estabelecimento_id, status, synced, updated_at, *tratamento_ids',

        renovacoes:
          'id, user_id, person_id, medicamento_id, medico_id, farmacia_id, local_id, synced, updated_at',

        medicos: 'id, user_id, nome, especialidade, synced, updated_at',

        farmacias: 'id, user_id, nome, synced, updated_at',

        hospitais: 'id, user_id, nome, tipo, synced, updated_at',

        locais: 'id, user_id, nome, synced, updated_at',

        laboratorios: 'id, user_id, nome, synced, updated_at',

        exames:
          'id, user_id, person_id, medico_id, laboratorio_id, synced, updated_at, *tratamento_ids',

        consultas:
          'id, user_id, person_id, medico_id, hospital_id, status, synced, updated_at',

        cirurgias:
          'id, user_id, person_id, medico_id, hospital_id, status, synced, updated_at',

        doseLogs:
          'id, user_id, person_id, medicamento_id, data, horario, synced, updated_at',

        credentials: 'id, user_id, vault_id, category, synced, updated_at',

        bankCards: 'id, user_id, type, synced, updated_at',

        instituicoes: 'id, user_id, nome, synced, updated_at',

        tratamentos:
          'id, user_id, person_id, nome, status, synced, updated_at, *cid_ids',

        cids: 'id, user_id, codigo, synced, updated_at',

        anexos_clinicos: 'id, user_id, synced, updated_at',

        syncQueue: 'id, table, operation, created_at, retry_count, failed',
      })
      .upgrade(async (tx) => {
        const medicamentos = await tx.table('medicamentos').toArray();

        const vinculosMedicamentos = await tx
          .table('medicamento_tratamentos')
          .toArray();

        const vinculosPorMedicamento = new Map<string, string[]>();

        for (const vinculo of vinculosMedicamentos) {
          const lista =
            vinculosPorMedicamento.get(vinculo.medicamento_id) ?? [];

          lista.push(vinculo.tratamento_id);

          vinculosPorMedicamento.set(vinculo.medicamento_id, lista);
        }

        for (const med of medicamentos) {
          const medRaw = med as any;

          if (
            Array.isArray(medRaw.tratamento_ids) &&
            medRaw.tratamento_ids.length > 0
          ) {
            continue;
          }

          const ids = vinculosPorMedicamento.get(medRaw.id) ?? [];

          if (ids.length === 0 && medRaw.tratamento_id) {
            ids.push(medRaw.tratamento_id);
          }

          if (ids.length > 0) {
            await tx.table('medicamentos').update(medRaw.id, {
              tratamento_ids: ids,
            });
          }
        }

        const exames = await tx.table('exames').toArray();

        const vinculosExames = await tx
          .table('exame_tratamentos')
          .toArray();

        const vinculosPorExame = new Map<string, string[]>();

        for (const vinculo of vinculosExames) {
          const lista =
            vinculosPorExame.get(vinculo.exame_id) ?? [];

          lista.push(vinculo.tratamento_id);

          vinculosPorExame.set(vinculo.exame_id, lista);
        }

        for (const exame of exames) {
          const exameRaw = exame as any;

          if (
            Array.isArray(exameRaw.tratamento_ids) &&
            exameRaw.tratamento_ids.length > 0
          ) {
            continue;
          }

          const ids = vinculosPorExame.get(exameRaw.id) ?? [];

          if (ids.length > 0) {
            await tx.table('exames').update(exameRaw.id, {
              tratamento_ids: ids,
            });
          }
        }
      });

    // ==========================================================
    // VERSÃO 19
    // ==========================================================

    this.version(19)
      .stores({
        persons: 'id, user_id, name, synced, updated_at',

        documents:
          'id, user_id, person_id, category_id, is_favorite, synced, updated_at, vault_id, hospital_id, medico_id',

        medicamentos:
          'id, user_id, person_id, document_id, medico_id, farmacia_id, estabelecimento_id, status, synced, updated_at, *tratamento_ids',

        renovacoes:
          'id, user_id, person_id, medicamento_id, medico_id, farmacia_id, local_id, synced, updated_at',

        medicos: 'id, user_id, nome, especialidade, synced, updated_at',

        farmacias: 'id, user_id, nome, synced, updated_at',

        hospitais: 'id, user_id, nome, tipo, synced, updated_at',

        locais: 'id, user_id, nome, synced, updated_at',

        laboratorios: 'id, user_id, nome, synced, updated_at',

        exames:
          'id, user_id, person_id, medico_id, laboratorio_id, synced, updated_at, *tratamento_ids',

        consultas:
          'id, user_id, person_id, medico_id, hospital_id, status, synced, updated_at',

        cirurgias:
          'id, user_id, person_id, medico_id, hospital_id, status, synced, updated_at',

        doseLogs:
          'id, user_id, person_id, medicamento_id, data, horario, synced, updated_at',

        credentials: 'id, user_id, vault_id, category, synced, updated_at',

        bankCards: 'id, user_id, type, synced, updated_at',

        instituicoes: 'id, user_id, nome, synced, updated_at',

        tratamentos:
          'id, user_id, person_id, nome, status, synced, updated_at, *cid_ids',

        cids: 'id, user_id, codigo, synced, updated_at',

        anexos_clinicos: 'id, user_id, synced, updated_at',

        syncQueue: 'id, table, operation, created_at, retry_count, failed',
      })
      .upgrade(async (tx) => {
        const tratamentos = await tx.table('tratamentos').toArray();

        for (const tratamento of tratamentos) {
          const tratRaw = tratamento as any;

          if (Array.isArray(tratRaw.cid_ids)) {
            continue;
          }

          const cidIds = tratRaw.cid_id ? [tratRaw.cid_id] : [];

          await tx.table('tratamentos').update(tratRaw.id, {
            cid_ids: cidIds,
          });
        }
      });

    // ==========================================================
    // VERSÃO 20
    // ==========================================================

    this.version(20)
      .stores({
        persons: 'id, user_id, name, synced, updated_at',

        documents:
          'id, user_id, person_id, category_id, is_favorite, synced, updated_at, vault_id, hospital_id, medico_id',

        medicamentos:
          'id, user_id, person_id, document_id, medico_id, farmacia_id, hospital_id, local_id, status, synced, updated_at, *tratamento_ids',

        renovacoes:
          'id, user_id, person_id, medicamento_id, medico_id, farmacia_id, hospital_id, local_id, synced, updated_at',

        medicos: 'id, user_id, nome, especialidade, synced, updated_at',

        farmacias: 'id, user_id, nome, synced, updated_at',

        hospitais: 'id, user_id, nome, tipo, synced, updated_at',

        locais: 'id, user_id, nome, synced, updated_at',

        exames:
          'id, user_id, person_id, medico_id, local_id, synced, updated_at, *tratamento_ids',

        consultas:
          'id, user_id, person_id, medico_id, hospital_id, local_id, status, synced, updated_at',

        cirurgias:
          'id, user_id, person_id, medico_id, hospital_id, local_id, status, synced, updated_at',

        doseLogs:
          'id, user_id, person_id, medicamento_id, data, horario, synced, updated_at',

        credentials: 'id, user_id, vault_id, category, synced, updated_at',

        bankCards: 'id, user_id, type, synced, updated_at',

        instituicoes: 'id, user_id, nome, synced, updated_at',

        tratamentos:
          'id, user_id, person_id, nome, status, synced, updated_at, *cid_ids',

        cids: 'id, user_id, codigo, synced, updated_at',

        anexos_clinicos: 'id, user_id, synced, updated_at',

        syncQueue: 'id, table, operation, created_at, retry_count, failed',

        laboratorios: null,
      })
      .upgrade(async (tx) => {
        const medicamentos = await tx.table('medicamentos').toArray();

        for (const medicamento of medicamentos) {
          const medRaw = medicamento as any;

          if (!medRaw.local_id && medRaw.estabelecimento_id) {
            await tx.table('medicamentos').update(medRaw.id, {
              local_id: medRaw.estabelecimento_id,
            });
          }
        }

        const exames = await tx.table('exames').toArray();

        for (const exame of exames) {
          const exameRaw = exame as any;

          if (!exameRaw.local_id && exameRaw.laboratorio_id) {
            await tx.table('exames').update(exameRaw.id, {
              local_id: exameRaw.laboratorio_id,
            });
          }
        }
      });

    // ==========================================================
    // VERSÃO 21 (PULADA)
    // ==========================================================

    // ==========================================================
    // VERSÃO 22
    // ==========================================================

    this.version(22).stores({
      renovacoes:
        'id, user_id, person_id, medicamento_id, medico_id, farmacia_id, hospital_id, local_id, document_id, data, tipo_aquisicao, data_proxima_retirada, exige_nova_receita, synced, updated_at',
    });

    // ==========================================================
    // VERSÃO 23
    // ==========================================================

    this.version(23).stores({
      persons: 'id, user_id, name, synced, updated_at',

      documents:
        'id, user_id, person_id, category_id, is_favorite, synced, updated_at, vault_id, hospital_id, medico_id',

      medicamentos:
        'id, user_id, person_id, document_id, medico_id, farmacia_id, hospital_id, local_id, status, synced, updated_at, *tratamento_ids',

      renovacoes:
        'id, user_id, person_id, medicamento_id, medico_id, farmacia_id, hospital_id, local_id, document_id, data, tipo_aquisicao, data_proxima_retirada, exige_nova_receita, synced, updated_at',

      medicos: 'id, user_id, nome, especialidade, synced, updated_at',

      farmacias: 'id, user_id, nome, synced, updated_at',

      hospitais: 'id, user_id, nome, tipo, synced, updated_at',

      locais: 'id, user_id, nome, synced, updated_at',

      exames:
        'id, user_id, person_id, medico_id, local_id, document_id, data, synced, updated_at, *tratamento_ids',

      consultas:
        'id, user_id, person_id, medico_id, hospital_id, local_id, document_id, status, data, synced, updated_at',

      cirurgias:
        'id, user_id, person_id, medico_id, hospital_id, local_id, document_id, status, data, synced, updated_at',

      doseLogs:
        'id, user_id, person_id, medicamento_id, data, horario, synced, updated_at',

      credentials: 'id, user_id, vault_id, category, synced, updated_at',

      bankCards: 'id, user_id, type, synced, updated_at',

      instituicoes: 'id, user_id, nome, synced, updated_at',

      tratamentos:
        'id, user_id, person_id, nome, status, synced, updated_at, *cid_ids',

      cids:
        'id, user_id, person_id, codigo, medico_id, hospital_id, local_id, synced, updated_at',

      anexos_clinicos: 'id, user_id, synced, updated_at',

      syncQueue: 'id, chave, table, operation, created_at, retry_count, failed',

      laboratorios: null,
    });

    // ==========================================================
    // VERSÃO 24
    // ==========================================================

    this.version(24).stores({
      settings: 'id, user_id, default_person_id, updated_at',
    });

    // ==========================================================
    // VERSÃO 25
    // ==========================================================

    (this as any).version(25).stores({
      anexos_clinicos: 'id, user_id, person_id, synced, updated_at',
    });

    // ==========================================================
    // VERSÃO 26
    // ==========================================================

    (this as any).version(26).stores({
      medicos:
        'id, user_id, nome, especialidade, synced, updated_at, *hospital_ids, *tratamento_ids',

      hospitais:
        'id, user_id, nome, tipo, synced, updated_at, *medico_ids, *tratamento_ids',
    });

    // ==========================================================
    // VERSÃO 27
    // ==========================================================

    (this as any).version(27).stores({
      medicos:
        'id, user_id, nome, especialidade, synced, updated_at, *hospital_ids, *tratamento_ids',

      hospitais:
        'id, user_id, nome, tipo, synced, updated_at, *medico_ids, *tratamento_ids',

      versiculos:
        'id, user_id, created_at',
    });

    // ==========================================================
    // VERSÃO 28
    // ==========================================================

    (this as any).version(28).stores({
      renovacoes:
        'id, user_id, person_id, medicamento_id, medico_id, farmacia_id, hospital_id, local_id, document_id, data, tipo_aquisicao, data_proxima_retirada, exige_nova_receita, synced, updated_at',
    });

    // ==========================================================
    // VERSÃO 29
    // ==========================================================

    (this as any).version(29).stores({
      persons:
        'id, user_id, name, synced, updated_at',

      documents:
        'id, user_id, person_id, category_id, is_favorite, synced, updated_at, vault_id, hospital_id, medico_id',

      medicamentos:
        'id, user_id, person_id, document_id, medico_id, farmacia_id, hospital_id, local_id, status, synced, updated_at, *tratamento_ids',

      renovacoes:
        'id, user_id, person_id, medicamento_id, medico_id, farmacia_id, hospital_id, local_id, document_id, data, tipo_aquisicao, data_proxima_retirada, exige_nova_receita, synced, updated_at',

      medicos:
        'id, user_id, person_id, nome, especialidade, synced, updated_at, *hospital_ids, *tratamento_ids',

      farmacias:
        'id, user_id, person_id, nome, synced, updated_at',

      hospitais:
        'id, user_id, person_id, nome, tipo, synced, updated_at, *medico_ids, *tratamento_ids',

      locais:
        'id, user_id, person_id, nome, synced, updated_at',

      exames:
        'id, user_id, person_id, medico_id, local_id, document_id, data, synced, updated_at, *tratamento_ids',

      consultas:
        'id, user_id, person_id, medico_id, hospital_id, local_id, document_id, status, data, synced, updated_at',

      cirurgias:
        'id, user_id, person_id, medico_id, hospital_id, local_id, document_id, status, data, synced, updated_at',

      doseLogs:
        'id, user_id, person_id, medicamento_id, data, horario, synced, updated_at',

      credentials:
        'id, user_id, vault_id, category, synced, updated_at',

      bankCards:
        'id, user_id, type, synced, updated_at',

      instituicoes:
        'id, user_id, nome, synced, updated_at',

      tratamentos:
        'id, user_id, person_id, nome, status, synced, updated_at, *cid_ids',

      cids:
        'id, user_id, person_id, codigo, medico_id, hospital_id, local_id, synced, updated_at',

      anexos_clinicos:
        'id, user_id, person_id, synced, updated_at',

      syncQueue:
        'id, chave, table, operation, created_at, retry_count, failed',

      settings:
        'id, user_id, default_person_id, updated_at',

      versiculos:
        'id, user_id, created_at',
    });

    // ==========================================================
    // VERSÃO 30 — Registros de Saúde
    // ==========================================================

    (this as any).version(30).stores({
      persons:
        'id, user_id, name, synced, updated_at',

      documents:
        'id, user_id, person_id, category_id, is_favorite, synced, updated_at, vault_id, hospital_id, medico_id',

      medicamentos:
        'id, user_id, person_id, document_id, medico_id, farmacia_id, hospital_id, local_id, status, synced, updated_at, *tratamento_ids',

      renovacoes:
        'id, user_id, person_id, medicamento_id, medico_id, farmacia_id, hospital_id, local_id, document_id, data, tipo_aquisicao, data_proxima_retirada, exige_nova_receita, synced, updated_at',

      medicos:
        'id, user_id, person_id, nome, especialidade, synced, updated_at, *hospital_ids, *tratamento_ids',

      farmacias:
        'id, user_id, person_id, nome, synced, updated_at',

      hospitais:
        'id, user_id, person_id, nome, tipo, synced, updated_at, *medico_ids, *tratamento_ids',

      locais:
        'id, user_id, person_id, nome, synced, updated_at',

      exames:
        'id, user_id, person_id, medico_id, local_id, document_id, data, synced, updated_at, *tratamento_ids',

      consultas:
        'id, user_id, person_id, medico_id, hospital_id, local_id, document_id, status, data, synced, updated_at',

      cirurgias:
        'id, user_id, person_id, medico_id, hospital_id, local_id, document_id, status, data, synced, updated_at',

      doseLogs:
        'id, user_id, person_id, medicamento_id, data, horario, synced, updated_at',

      credentials:
        'id, user_id, vault_id, category, synced, updated_at',

      bankCards:
        'id, user_id, type, synced, updated_at',

      instituicoes:
        'id, user_id, nome, synced, updated_at',

      tratamentos:
        'id, user_id, person_id, nome, status, synced, updated_at, *cid_ids',

      cids:
        'id, user_id, person_id, codigo, medico_id, hospital_id, local_id, synced, updated_at',

      anexos_clinicos:
        'id, user_id, person_id, synced, updated_at',

      syncQueue:
        'id, chave, table, operation, created_at, retry_count, failed',

      settings:
        'id, user_id, default_person_id, updated_at',

      versiculos:
        'id, user_id, created_at',

      registros_saude:
        'id, user_id, person_id, data, categoria, tipo, synced',
    });

    // ==========================================================
    // VERSÃO 31 — Correção do Cofre
    // ==========================================================

    (this as any).version(31).stores({
      vaultMembers:
        'id, vault_id, user_id',

      vaults:
        'id, user_id, name',
    });

    // ==========================================================
    // VERSÃO 32 — DocumentManager
    // ==========================================================

    (this as any).version(32).stores({
      documents:
        'id, user_id, person_id, category_id, is_favorite, synced, updated_at, vault_id, hospital_id, medico_id, entidade_tipo, entidade_id, [entidade_tipo+entidade_id]',
    });

    // ==========================================================
    // VERSÃO 33
    // ==========================================================

    this.version(33)
      .stores({
        vaults:
          'id, user_id, person_id, name',

        vaultMembers:
          'id, vault_id, user_id, person_id, email, status, permission, [user_id+person_id], [email+status]',
      })
      .upgrade(async (tx) => {
        const members =
          (await tx
            .table('vaultMembers')
            .toArray()) as LegacyVaultMember[];

        for (const member of members) {
          if (!member.id) {
            continue;
          }

          const changes: Record<string, unknown> = {};

          if (
            typeof member.user_id === 'string' &&
            member.user_id.trim() === ''
          ) {
            changes.user_id = undefined;
          }

          if (!member.created_at) {
            changes.created_at =
              member.invited_at ||
              member.updated_at ||
              nowIso();
          }

          if (Object.keys(changes).length > 0) {
            await tx
              .table('vaultMembers')
              .update(member.id, changes);
          }
        }
      });

    // ==========================================================
    // VERSÃO 34
    // ==========================================================

    this.version(34)
      .stores({
        credentials:
          'id, user_id, person_id, vault_id, category, synced, updated_at',

        bankCards:
          'id, user_id, person_id, type, synced, updated_at',

        vaults:
          'id, user_id, person_id, name',

        vaultMembers:
          'id, vault_id, user_id, person_id, email, status, permission, [user_id+person_id], [email+status]',
      })
      .upgrade(async (tx) => {
        const persons =
          (await tx
            .table('persons')
            .toArray()) as Person[];

        const settings =
          (await tx
            .table('settings')
            .toArray()) as AppSettings[];

        const credentials =
          (await tx
            .table('credentials')
            .toArray()) as LegacyCredential[];

        const cards =
          (await tx
            .table('bankCards')
            .toArray()) as LegacyBankCard[];

        const vaults =
          (await tx
            .table('vaults')
            .toArray()) as LegacyVault[];

        const members =
          (await tx
            .table('vaultMembers')
            .toArray()) as LegacyVaultMember[];

        const queueItems =
          (await tx
            .table('syncQueue')
            .toArray()) as LegacySyncQueueItem[];

        const personsByUser =
          new Map<string, Person[]>();

        for (const person of persons) {
          if (!person.user_id) {
            continue;
          }

          const userPersons =
            personsByUser.get(person.user_id) ?? [];

          userPersons.push(person);

          personsByUser.set(
            person.user_id,
            userPersons
          );
        }

        const settingsByUser =
          new Map<string, AppSettings>();

        for (const setting of settings) {
          if (!setting.user_id) {
            continue;
          }

          settingsByUser.set(
            setting.user_id,
            setting
          );
        }

        const resolvePersonId = (
          userId: string
        ): string | null => {
          if (!userId) {
            return null;
          }

          const userPersons =
            personsByUser.get(userId) ?? [];

          const validPersons =
            userPersons.filter(
              (person): person is Person & { id: string } =>
                typeof person.id === 'string' &&
                person.id.length > 0
            );

          if (validPersons.length === 0) {
            return null;
          }

          const setting =
            settingsByUser.get(userId);

          if (setting?.default_person_id) {
            const settingsPerson =
              validPersons.find(
                (person) =>
                  person.id ===
                  setting.default_person_id
              );

            if (settingsPerson) {
              return settingsPerson.id;
            }
          }

          const defaultPersons =
            validPersons.filter(
              (person) =>
                person.isDefault === true
            );

          if (defaultPersons.length === 1) {
            return defaultPersons[0].id;
          }

          if (validPersons.length === 1) {
            return validPersons[0].id;
          }

          return null;
        };

        const credentialPersonIds =
          new Map<string, string>();

        const cardPersonIds =
          new Map<string, string>();

        const vaultPersonIds =
          new Map<string, string>();

        for (const credential of credentials) {
          if (
            !credential.id ||
            credential.person_id
          ) {
            continue;
          }

          const personId =
            resolvePersonId(
              credential.user_id
            );

          if (!personId) {
            console.warn(
              `⚠️ [Dexie v34] Credencial ${credential.id} permaneceu sem person_id porque não foi possível determinar com segurança a Person correta.`
            );

            continue;
          }

          await tx
            .table('credentials')
            .update(
              credential.id,
              {
                person_id: personId,
              }
            );

          credentialPersonIds.set(
            credential.id,
            personId
          );
        }

        for (const card of cards) {
          if (
            !card.id ||
            card.person_id
          ) {
            continue;
          }

          const personId =
            resolvePersonId(
              card.user_id
            );

          if (!personId) {
            console.warn(
              `⚠️ [Dexie v34] Cartão ${card.id} permaneceu sem person_id porque não foi possível determinar com segurança a Person correta.`
            );

            continue;
          }

          await tx
            .table('bankCards')
            .update(
              card.id,
              {
                person_id: personId,
              }
            );

          cardPersonIds.set(
            card.id,
            personId
          );
        }

        for (const vault of vaults) {
          if (
            !vault.id ||
            vault.person_id
          ) {
            continue;
          }

          const personId =
            resolvePersonId(
              vault.user_id
            );

          if (!personId) {
            console.warn(
              `⚠️ [Dexie v34] Vault ${vault.id} permaneceu sem person_id porque não foi possível determinar com segurança a Person correta.`
            );

            continue;
          }

          await tx
            .table('vaults')
            .update(
              vault.id,
              {
                person_id: personId,
              }
            );

          vaultPersonIds.set(
            vault.id,
            personId
          );
        }

        for (const member of members) {
          if (
            !member.id ||
            member.status !== 'rejected'
          ) {
            continue;
          }

          await tx
            .table('vaultMembers')
            .update(
              member.id,
              {
                status: 'declined',
              }
            );
        }

        for (const queueItem of queueItems) {
          if (!queueItem.id) {
            continue;
          }

          const payload =
            queueItem.payload &&
            typeof queueItem.payload === 'object'
              ? { ...queueItem.payload }
              : {};

          const payloadId =
            typeof payload.id === 'string'
              ? payload.id
              : null;

          let changed = false;

          if (
            queueItem.table === 'vaultMembers' &&
            payload.status === 'rejected'
          ) {
            payload.status = 'declined';
            changed = true;
          }

          if (
            queueItem.table === 'vaults' &&
            payloadId &&
            queueItem.operation !== 'delete'
          ) {
            const personId =
              vaultPersonIds.get(payloadId);

            if (
              personId &&
              payload.person_id !== personId
            ) {
              payload.person_id = personId;
              changed = true;
            }
          }

          if (
            queueItem.table === 'credentials' &&
            payloadId &&
            queueItem.operation !== 'delete'
          ) {
            const personId =
              credentialPersonIds.get(
                payloadId
              );

            if (
              personId &&
              payload.person_id !== personId
            ) {
              payload.person_id = personId;
              changed = true;
            }
          }

          if (
            queueItem.table === 'cards' &&
            payloadId &&
            queueItem.operation !== 'delete'
          ) {
            const personId =
              cardPersonIds.get(payloadId);

            if (
              personId &&
              payload.person_id !== personId
            ) {
              payload.person_id = personId;
              changed = true;
            }
          }

          if (!changed) {
            continue;
          }

          await tx
            .table('syncQueue')
            .update(
              queueItem.id,
              {
                payload,
                updated_at: nowIso(),
                retry_count: 0,
                failed: false,
                next_retry_at: null,
                error: null,
              }
            );
        }
      });
    // ==========================================================
    // VERSÃO 35 — Retiradas
    // ==========================================================
    this.version(35).stores({
      retiradas: 'id, user_id, person_id, medicamento_id, renovacao_origem_id, renovacao_realizada_id, data, status, synced, updated_at',
    });

    // ==========================================================
    // VERSÃO 36 — Registros de Saúde longitudinais
    // ==========================================================
    this.version(36).stores({
      registros_saude:
        'id, user_id, person_id, data, categoria, tipo, registro_chave, [person_id+data], [person_id+registro_chave], synced, updated_at',
    }).upgrade(async (tx) => {
      const table = tx.table('registros_saude');
      const records = await table.toArray();

      for (const record of records) {
        const identity = String(record.tipo || record.nome || 'geral')
          .trim().toLocaleLowerCase('pt-BR')
          .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
          .replace(/[^a-z0-9]+/g, '_').replace(/^_+|_+$/g, '') || 'geral';

        await table.update(record.id, {
          registro_chave: record.registro_chave || `${record.categoria}:${identity}`,
        });
      }
    });

    // ==========================================================
    // VERSÃO 37 — Regras sincronizadas de lembretes de saúde
    // ==========================================================
    this.version(37).stores({
      health_reminders:
        'id, user_id, person_id, status, time, target_type, [person_id+status], synced, updated_at',
    });

    this.version(38).stores({
      health_goals: 'id, user_id, person_id, goal_type, [person_id+goal_type], synced, updated_at',
    });

    // V39 — metadados aditivos de origem da dose; sem novo índice.
    this.version(39).stores({});
    this.version(40).stores({
      fornecimentos: "id, user_id, person_id, status, synced, updated_at",
      fornecimento_ciclos: "id, user_id, person_id, processo_id, status, synced, updated_at",
      fornecimento_itens: "id, user_id, person_id, processo_id, ciclo_id, medicamento_id, [ciclo_id+medicamento_id], synced, updated_at",
      fornecimento_documentos: "id, user_id, person_id, processo_id, ciclo_id, document_id, retirada_id, synced, updated_at",
      retiradas: "id, user_id, person_id, medicamento_id, renovacao_origem_id, renovacao_realizada_id, data, status, fornecimento_id, fornecimento_ciclo_id, synced, updated_at",
    });
    this.version(41).stores({health_profiles:"id, user_id, &person_id, synced, updated_at",health_devices:"id, user_id, person_id, active, synced, updated_at"});
    // V113: phone-local permissions and import ledger; clinical records keep the canonical sync queue.
    this.version(42).stores({health_connect_connections:"id, user_id, person_id",health_connect_imports:"id, user_id, person_id, record_id"});

    // V205: hot paths that always operate inside the active account/person context.
    // Additive indexes only: records and sync payloads remain untouched.
    this.version(43).stores({
      documents:
        'id, user_id, person_id, [user_id+person_id], category_id, is_favorite, synced, updated_at, vault_id, hospital_id, medico_id, entidade_tipo, entidade_id, [entidade_tipo+entidade_id]',
      medicamentos:
        'id, user_id, person_id, [user_id+person_id], document_id, medico_id, farmacia_id, hospital_id, local_id, status, synced, updated_at, *tratamento_ids',
      credentials:
        'id, user_id, person_id, [user_id+person_id], vault_id, category, synced, updated_at',
      bankCards:
        'id, user_id, person_id, [user_id+person_id], type, synced, updated_at',
    });

    // V206: indexed Today-page reads scoped to account, person and day.
    this.version(44).stores({
      tratamentos:
        'id, user_id, person_id, [user_id+person_id], nome, status, synced, updated_at, *cid_ids',
      renovacoes:
        'id, user_id, person_id, [user_id+person_id], medicamento_id, medico_id, farmacia_id, hospital_id, local_id, document_id, data, tipo_aquisicao, data_proxima_retirada, exige_nova_receita, synced, updated_at',
      medicos:
        'id, user_id, person_id, [user_id+person_id], nome, especialidade, synced, updated_at, *hospital_ids, *tratamento_ids',
      farmacias:
        'id, user_id, person_id, [user_id+person_id], nome, synced, updated_at',
      hospitais:
        'id, user_id, person_id, [user_id+person_id], nome, tipo, synced, updated_at, *medico_ids, *tratamento_ids',
      consultas:
        'id, user_id, person_id, [user_id+person_id], [user_id+person_id+data], medico_id, hospital_id, local_id, document_id, status, data, synced, updated_at',
      cirurgias:
        'id, user_id, person_id, [user_id+person_id], [user_id+person_id+data], medico_id, hospital_id, local_id, document_id, status, data, synced, updated_at',
      exames:
        'id, user_id, person_id, [user_id+person_id], [user_id+person_id+data], medico_id, local_id, document_id, data, synced, updated_at, *tratamento_ids',
      registros_saude:
        'id, user_id, person_id, [user_id+person_id], [user_id+person_id+data], data, categoria, tipo, registro_chave, [person_id+data], [person_id+registro_chave], synced, updated_at',
      doseLogs:
        'id, user_id, person_id, [user_id+person_id], [user_id+person_id+data], medicamento_id, data, horario, synced, updated_at',
    });

    // V207: remaining Brain context sources join the account/person hot path.
    this.version(45).stores({
      cids:
        'id, user_id, person_id, [user_id+person_id], codigo, medico_id, hospital_id, local_id, synced, updated_at',
      retiradas:
        'id, user_id, person_id, [user_id+person_id], medicamento_id, renovacao_origem_id, renovacao_realizada_id, data, status, fornecimento_id, fornecimento_ciclo_id, synced, updated_at',
      fornecimentos:
        'id, user_id, person_id, [user_id+person_id], status, synced, updated_at',
      fornecimento_ciclos:
        'id, user_id, person_id, [user_id+person_id], processo_id, status, synced, updated_at',
      fornecimento_itens:
        'id, user_id, person_id, [user_id+person_id], processo_id, ciclo_id, medicamento_id, [ciclo_id+medicamento_id], synced, updated_at',
      fornecimento_documentos:
        'id, user_id, person_id, [user_id+person_id], processo_id, ciclo_id, document_id, retirada_id, synced, updated_at',
    });

    this.version(46).stores({
      brain_active_probes: 'id, &idempotency_key, user_id, person_id, [user_id+person_id], status, due_at, sync_state',
      brain_active_probe_responses: 'id, &probe_id, user_id, person_id, [user_id+person_id], answered_at, sync_state',
    });
    // CI360 M2 — schema aditivo, nenhum dado legado removido.
    this.version(47).stores({
      careflow_events_m2: 'id, user_id, person_id, [user_id+person_id], kind, parent_id, related_id, [person_id+kind], synced, created_at',
      careflow_reports_m2: 'id, user_id, person_id, [user_id+person_id], year, created_at',
    });
    // CI360 M3 P2: tabela aditiva, sem migração destrutiva de dados.
    this.version(48).stores({
      notification_policies_p2: 'id, user_id, person_id, [user_id+person_id], [user_id+person_id+event_kind+event_id], event_kind, updated_at, synced',
    });
    // M1 exams: new stores only. Version 49 never modifies or clears legacy data.
    this.version(49).stores({
      exam_orders:'id, user_id, person_id, [user_id+person_id], order_kind, requested_on, updated_at, deleted_at, synced',
      exam_order_items:'id, user_id, person_id, [user_id+person_id], order_id, status, updated_at, deleted_at, synced',
      exam_sessions:'id, user_id, person_id, [user_id+person_id], order_id, scheduled_at, status, updated_at, deleted_at, synced',
      exam_session_items:'id, user_id, person_id, [user_id+person_id], order_id, session_id, exam_order_item_id, status, updated_at, deleted_at, synced',
      clinical_assets:'id, user_id, person_id, [user_id+person_id], sha256, storage_path, upload_status, updated_at, deleted_at, synced',
      clinical_asset_links:'id, user_id, person_id, [user_id+person_id], asset_id, [entity_type+entity_id], updated_at, deleted_at, synced',
      consultation_exam_order_links:'id, user_id, person_id, [user_id+person_id], order_id, consultation_id, role, updated_at, deleted_at, synced',
    });
    // A1: fully additive tables. Existing stores and M1/M2 migrations untouched.
    this.version(50).stores({
      a1_treatment_phases: 'id, user_id, person_id, [user_id+person_id], tratamento_id, data_efetiva, updated_at, deleted_at, synced',
      a1_prescription_links: 'id, user_id, person_id, [user_id+person_id], medicamento_id, renovacao_atual_id, updated_at, deleted_at, synced',
      a1_supply_locations: 'id, user_id, person_id, [user_id+person_id], fornecimento_id, inicio_vigencia, updated_at, deleted_at, synced',
    });
    // M4 P2: schema aditivo, versão superior à A1 V50. Sem migração destrutiva.
    this.version(51).stores({
      surgery_consultation_links_m4: 'id, user_id, person_id, [user_id+person_id], cirurgia_id, consulta_id, role, updated_at, deleted_at, synced',
    });
    // M5 REAB: v52 aditiva, não substitui versão clínica 51.
    this.version(52).stores({
      rehab_programs_m5: 'id, user_id, person_id, [user_id+person_id], status, updated_at, deleted_at, synced',
      rehab_program_team_m5: 'id, user_id, person_id, [user_id+person_id], program_id, professional_id, updated_at, deleted_at, synced',
      rehab_sessions_m5: 'id, user_id, person_id, [user_id+person_id], program_id, scheduled_at, status, updated_at, deleted_at, synced',
      rehab_session_team_m5: 'id, user_id, person_id, [user_id+person_id], session_id, program_team_id, updated_at, deleted_at, synced',
      rehab_origin_links_m5: 'id, user_id, person_id, [user_id+person_id], program_id, origin_type, updated_at, deleted_at, synced',
      rehab_session_events_m5: 'id, user_id, person_id, [user_id+person_id], session_id, action, created_at, updated_at, deleted_at, synced',
    });
    // M5 MACRO2: additive Dexie v53; legacy programs/sessions preserved.
    this.version(53).stores({
      rehab_milestones_m5: 'id, user_id, person_id, [user_id+person_id], program_id, session_id, kind, recorded_at, updated_at, deleted_at, synced',
    }).upgrade(async tx=>{
      // Preserve old M5 rows while making new TS -> Dexie -> SQL -> push/pull fields explicit.
      await tx.table('rehab_programs_m5').toCollection().modify((p:Record<string,unknown>)=>{
        for(const key of ['modality','primary_professional_id','primary_facility_id','discharged_at','discharge_summary','interruption_reason'])
          if(p[key]===undefined)p[key]=null;
      });
      await tx.table('rehab_sessions_m5').toCollection().modify((p:Record<string,unknown>)=>{
        for(const key of ['procedures_notes','functional_notes','pain_before','pain_after','professional_id'])
          if(p[key]===undefined)p[key]=null;
        if(p.reminder_opt_in===undefined)p.reminder_opt_in=false;
      });
    });
    // A5 Internações 360: six additive stores, local and remote names identical.
    this.version(54).stores({
      hospitalizations_a5: 'id, user_id, person_id, [user_id+person_id], status, planned_admission_on, admitted_on, updated_at, deleted_at, synced',
      hospitalization_stays_a5: 'id, user_id, person_id, [user_id+person_id], hospitalization_id, entered_on, updated_at, deleted_at, synced',
      hospitalization_team_a5: 'id, user_id, person_id, [user_id+person_id], hospitalization_id, professional_id, updated_at, deleted_at, synced',
      hospitalization_events_a5: 'id, user_id, person_id, [user_id+person_id], hospitalization_id, kind, occurred_on, updated_at, deleted_at, synced',
      hospitalization_relations_a5: 'id, user_id, person_id, [user_id+person_id], hospitalization_id, entity_id, [entity_type+entity_id], updated_at, deleted_at, synced',
      hospitalization_discharge_a5: 'id, user_id, person_id, [user_id+person_id], hospitalization_id, updated_at, deleted_at, synced',
    });
    // A7/M6: historical surgical facts + procedure-specific professionals. A5 remains the hospital authority.
    this.version(55).stores({
      surgery_journey_events_a7:'id, user_id, person_id, [user_id+person_id], cirurgia_id, [user_id+person_id+cirurgia_id], stage, kind, occurred_on, corrects_event_id, updated_at, deleted_at, synced',
      surgery_team_a7:'id, user_id, person_id, [user_id+person_id], cirurgia_id, [user_id+person_id+cirurgia_id], professional_id, updated_at, deleted_at, synced',
    });
    // A8 vacinação: somente stores aditivas, sem promover registros históricos M144 automaticamente.
    this.version(56).stores({
      vaccination_courses_a8: 'id, user_id, person_id, [user_id+person_id], vaccine_name, updated_at, deleted_at, synced',
      vaccination_events_a8: 'id, user_id, person_id, [user_id+person_id], course_id, [user_id+person_id+course_id], kind, effective_kind, planned_on, administered_on, corrects_event_id, updated_at, deleted_at, synced',
    });
    // A9: immutable procedures and sensitivities; additive after A8 v56.
    this.version(57).stores({
      procedure_events_a9:'id, user_id, person_id, [user_id+person_id], professional_id, location_id, consultation_id, rehab_session_id, corrects_event_id, planned_on, performed_on, updated_at, synced',
      sensitivity_events_a9:'id, user_id, person_id, [user_id+person_id], professional_id, related_type, related_id, [user_id+person_id+related_type+related_id], corrects_event_id, reported_on, updated_at, synced',
    });
    // A7/M5: optional surgical intentions and explicit, immutable links. No parallel clinical writer.
    this.version(58).stores({
      surgical_intents_a7m5:'id, user_id, person_id, [user_id+person_id], source_consultation_id, source_professional_id, linked_surgery_id, corrects_intent_id, status, updated_at, synced',
      surgery_evidence_links_a7m5:'id, user_id, person_id, [user_id+person_id], surgery_id, [user_id+person_id+surgery_id], target_type, target_id, corrects_link_id, stage, updated_at, synced',
    }).upgrade(async tx=>{
      // Existing A7 events predate typed topics. Never reclassify clinical facts.
      await tx.table('surgery_journey_events_a7').toCollection().modify((row:Record<string,unknown>)=>{
        if(row.topic===undefined)row.topic=null;
      });
    });
    this.version(59).stores({...VITAL_STORES, vital_drafts:DRAFT_STORE, vital_sync_ack:VITAL_ACK_STORE});
    // Local-only proof of a recovered/verified device; never part of a cloud push.
    this.version(60).stores({macro02_device_enrollment:'account_id'});
    // Macro03 R20: additive recipe stores; no capability activation.
    this.version(61).stores(VITAL_RECIPE_STORES);
    this.version(62).stores({
      syncQueue: "id, chave, table, operation, created_at, retry_count, failed, [payload.user_id+payload.person_id+payload.id], [payload.user_id+payload.person_id+payload.medicamento_id]",
    });
    // Additive local evidence only. No upgrade writes, remote table or replay.
    this.version(63).stores({macro02_legacy_recovery_archive:"id, account_id, person_id, &operation_id, state"});

  }
}

// ============================================================
// INSTÂNCIA ÚNICA
// ============================================================

export const db = new VaultDB();

// ============================================================
// MEDICAMENTO ↔ TRATAMENTO
// ============================================================

export async function syncMedicamentoTratamentos(
  medicamentoId: string,
  tratamentoIds: string[]
): Promise<void> {
  const existing =
    await db.medicamentos.get(
      medicamentoId
    );

  if (!existing) {
    throw new Error(
      'Medicamento não encontrado'
    );
  }

  await db.medicamentos.update(
    medicamentoId,
    {
      tratamento_ids:
        tratamentoIds,

      synced:
        false,
    }
  );
}

// ============================================================
// PERSONS
// ============================================================

export async function safeAddPerson(
  person: Omit<
    Person,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full: Person = {
    ...person,

    id,

    synced:
      false,

    created_at:
      timestamp,

    updated_at:
      timestamp,
  };

  await db.persons.add(
    full
  );

  return id;
}

export async function safeUpdatePerson(
  id: string,
  changes: Partial<Person>
): Promise<void> {
  const existing =
    await db.persons.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Pessoa não encontrada'
    );
  }

  await db.persons.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeletePerson(
  id: string
): Promise<void> {
  await db.persons.delete(
    id
  );
}

// ============================================================
// DOCUMENTS
// ============================================================

/** Legacy entry point, canonical document + outbox writer; no standalone Dexie insert. */
export async function safeAddDocument(
  doc: Omit<
    Document,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >,
  similarityApproval?: SimilarDocumentApproval,
  galleryUpload?:GalleryUploadRef
): Promise<string> {
  const {user_id,...input}=doc;
  // Load on invocation, avoiding a static cycle from the database module.
  const {documentsRepository}=await import("@/lib/repositories/documents");
  return documentsRepository.create({...input,...(galleryUpload?{id:galleryUpload.id}:{})},{expectedUserId:user_id,requireSimilarityReview:true,similarityApproval,galleryUpload});
}

export async function safeUpdateDocument(id:string,changes:Partial<Document>):Promise<void>{
  const current=await db.documents.get(id);
  if(!current?.person_id||!current.user_id)throw Error("Confira a pessoa e a conta deste documento.");
  if((changes.user_id!==undefined&&changes.user_id!==current.user_id)||(changes.person_id!==undefined&&changes.person_id!==current.person_id)||(changes.id!==undefined&&changes.id!==id))throw Error("Confira o documento selecionado.");
  const {documentsRepository}=await import("@/lib/repositories/documents");
  const patch=Object.fromEntries(Object.entries(changes).filter(([key,value])=>value!==undefined&&!["id","user_id","person_id","created_at","updated_at","synced"].includes(key)));
  await documentsRepository.update(id,current.person_id,patch,{id,revision:current.updated_at});
}

export async function safeDeleteDocument(id:string):Promise<void>{
  const current=await db.documents.get(id);
  if(!current?.person_id||!current.user_id)throw Error("Confira a pessoa e a conta deste documento.");
  const {documentsRepository}=await import("@/lib/repositories/documents");
  await documentsRepository.delete(id,current.person_id);
}

export async function toggleFavorite(id:string):Promise<void>{
  const current=await db.documents.get(id);
  if(!current)return;
  if(!current.person_id||!current.user_id)throw Error("Confira a pessoa e a conta deste documento.");
  const {documentsRepository}=await import("@/lib/repositories/documents");
  await documentsRepository.favorite(id,current.person_id);
}

// ============================================================
// MEDICAMENTOS
// ============================================================

export async function safeAddMedicamento(
  med: Omit<
    Medicamento,
    'id' | 'created_at' | 'updated_at' | 'synced'
  > &
    Partial<
      Pick<
        Medicamento,
        'id' | 'created_at' | 'updated_at' | 'synced'
      >
    >
): Promise<string> {
  const timestamp =
    nowIso();

  /*
   * Se o repository já criou o ID do medicamento,
   * esse ID precisa ser preservado.
   *
   * O mesmo UUID será usado no Dexie e na syncQueue,
   * evitando divergência local ↔ Supabase.
   */
  const id =
    med.id ||
    generateId();

  const full:
    Medicamento = {
    ...med,

    id,

    created_at:
      med.created_at ||
      timestamp,

    updated_at:
      med.updated_at ||
      timestamp,

    synced:
      false,
  };

  await db.medicamentos.add(
    full
  );

  return id;
}

export async function safeUpdateMedicamento(
  id: string,
  changes: UpdateMedicamentoInput,
  confirmedCount?: {expected:StockCountSnapshot;userId:string;personId:string}
): Promise<void> {
  const existing =
    await db.medicamentos.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Medicamento não encontrado'
    );
  }

  /*
   * UpdateMedicamentoInput representa corretamente a semântica
   * da atualização de Medicamento:
   *
   * undefined = não alterar
   * null      = limpar explicitamente
   *
   * A entidade Medicamento continua usando undefined como
   * representação canônica de ausência para leitura.
   *
   * O cast fica isolado nesta fronteira de persistência porque
   * UpdateSpec<Medicamento> é derivado da entidade canônica e,
   * por isso, não conhece os nulls aceitos especificamente pelo
   * contrato de atualização.
   */
  let cycle=cycleAfterOrdinaryUpdate(existing,changes);
  if(confirmedCount){
    if(existing.user_id!==confirmedCount.userId||existing.person_id!==confirmedCount.personId)throw Error('Escopo do estoque inválido.');
    assertCountSnapshot(existing,confirmedCount.expected);
    if(typeof changes.estoque_quantidade!=='number'||Object.keys(changes).some(k=>!['estoque_quantidade','estoque_data_referencia','updated_at','synced'].includes(k)))throw Error('Contagem deve alterar exclusivamente o saldo registrado.');
    cycle=cycleAfterConfirmedCount(existing,changes.estoque_quantidade,()=>crypto.randomUUID());
  }
  const updateSpec = {
    ...changes,
    estoque_ciclo_id: cycle,

    synced:
      false,
  } as unknown as UpdateSpec<Medicamento>;

  await db.medicamentos.update(
    id,
    updateSpec
  );
}

export async function safeDeleteMedicamento(
  medicamentoId: string
): Promise<void> {
  await db.medicamentos.delete(
    medicamentoId
  );
}

// ============================================================
// RENOVAÇÕES
// ============================================================

export async function safeAddRenovacao(
  ren: Omit<
    Renovacao,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full: Renovacao = {
    ...ren,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.renovacoes.add(
    full
  );

  return id;
}

export async function safeUpdateRenovacao(
  id: string,
  changes: Partial<Renovacao>
): Promise<void> {
  const existing =
    await db.renovacoes.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Renovação não encontrada'
    );
  }

  await db.renovacoes.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteRenovacao(
  id: string
): Promise<void> {
  await db.renovacoes.delete(
    id
  );
}

// ============================================================
// RETIRADAS
// ============================================================
export async function safeAddRetirada(data: Omit<Retirada,'id'|'created_at'|'updated_at'|'synced'> & Partial<Pick<Retirada,'id'|'created_at'|'updated_at'|'synced'>>): Promise<string> { const t=nowIso(); const id=data.id||generateId(); await db.retiradas.add({...data,id,created_at:data.created_at||t,updated_at:data.updated_at||t,synced:false}); return id; }
export async function safeUpdateRetirada(id:string,changes:Partial<Retirada>):Promise<void>{ if(!await db.retiradas.get(id)) throw new Error('Retirada não encontrada'); await db.retiradas.update(id,{...changes,synced:false}); }
export async function safeDeleteRetirada(id:string):Promise<void>{ await db.retiradas.delete(id); }

// ============================================================
// DOSE LOGS
// ============================================================

export async function safeSetDoseLog(
  data: Omit<
    DoseLog,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const personId =
    data.person_id?.trim();

  if (!personId) {
    throw new Error(
      'Pessoa ativa não identificada.'
    );
  }

  const medicamentoId =
    data.medicamento_id?.trim();

  if (!medicamentoId) {
    throw new Error(
      'Medicamento não identificado.'
    );
  }

  const horario =
    data.horario?.trim();

  if (!horario) {
    throw new Error(
      'Horário da dose não identificado.'
    );
  }

  const targetDate =
    data.data ||
    getLocalTodayISO();

  if (data.unidade_dose != null || data.unidade_dose_rotulo != null || data.fonte_unidade != null || data.estoque_movimento != null || data.farmaco_snapshot != null) {
    throw new Error('Evidência histórica exige o escritor transacional compatível.');
  }
  if (data.tomado_em != null || data.ignorado_em != null) throw new Error('Fatos de dose exigem o escritor transacional compatível.');
  if (data.dose_kind === 'sos' || data.dose_kind === 'extra') {
    throw new Error('Use o fluxo canônico de tomada avulsa.');
  }

  return db.transaction('rw', [db.medicamentos, db.doseLogs], async () => {
    const medicamento = await db.medicamentos.get(medicamentoId);
    if (!medicamento || medicamento.person_id !== personId || medicamento.user_id !== data.user_id) {
      throw new Error('Medicamento não pertence à conta e pessoa informadas.');
    }
    const rows = await db.doseLogs.where('medicamento_id').equals(medicamentoId)
      .filter(log => log.person_id === personId && log.data === targetDate).toArray();
    const existing = resolveWritableSlot(rows, {user_id:data.user_id,person_id:personId,medicamento_id:medicamentoId,data:targetDate,horario});

    if (existing) {
      if (existing.tomado_em != null || existing.ignorado_em != null || existing.unidade_dose != null || existing.unidade_dose_rotulo != null || existing.fonte_unidade != null || existing.estoque_movimento != null || existing.farmaco_snapshot != null) {
        throw new Error('Dose com evidência histórica protegida; use o escritor compatível.');
      }
      await db.doseLogs.update(
        existing.id!,
        {
          quantidade:
            data.quantidade,

          tomado_em:
            data.tomado_em,

          ignorado_em:
            data.ignorado_em,
          motivo:
            data.motivo,

          updated_at:
            timestamp,

          synced:
            false,
        }
      );

      return existing.id!;
    }

    const id =
      generateId();

    const full: DoseLog = {
      ...data,

      id,

      person_id:
        personId,

      medicamento_id:
        medicamentoId,

      data:
        targetDate,

      horario,

      created_at:
        timestamp,

      updated_at:
        timestamp,

      synced:
        false,
    };

    await db.doseLogs.add(
      full
    );

    return id;
  });
}

// ============================================================
// VAULTS
// ============================================================

export async function safeAddVault(
  vault: Omit<
    Vault,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full: Vault = {
    ...vault,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.vaults.add(
    full
  );

  return id;
}

export async function safeAddVaultMember(
  member: Omit<
    VaultMember,
    'id' | 'invited_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    VaultMember = {
    ...member,

    id,

    invited_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.vaultMembers.add(
    full
  );

  return id;
}

export async function safeUpdateVaultMember(
  id: string,
  changes: Partial<VaultMember>
): Promise<void> {
  const existing =
    await db.vaultMembers.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Membro do vault não encontrado'
    );
  }

  await db.vaultMembers.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function shareDocumentWithVault(
  documentId: string,
  vaultId: string
): Promise<void> {
  const document =
    await db.documents.get(
      documentId
    );

  if (!document) {
    throw new Error(
      'Documento não encontrado'
    );
  }

  await db.documents.update(
    documentId,
    {
      vault_id:
        vaultId,

      synced:
        false,
    }
  );
}

export async function getVaultDocuments(
  vaultId: string
): Promise<Document[]> {
  return db.documents
    .where(
      'vault_id'
    )
    .equals(
      vaultId
    )
    .toArray();
}

export async function getVaultMembers(
  vaultId: string
): Promise<VaultMember[]> {
  return db.vaultMembers
    .where(
      'vault_id'
    )
    .equals(
      vaultId
    )
    .toArray();
}

// ============================================================
// MÉDICOS
// ============================================================

export async function safeAddMedico(
  data: Omit<
    Medico,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    Medico = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.medicos.add(
    full
  );

  return id;
}

export async function safeUpdateMedico(
  id: string,
  changes: Partial<Medico>
): Promise<void> {
  const existing =
    await db.medicos.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Médico não encontrado'
    );
  }

  await db.medicos.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteMedico(
  id: string
): Promise<void> {
  await db.medicos.delete(
    id
  );
}

// ============================================================
// FARMÁCIAS
// ============================================================

export async function safeAddFarmacia(
  data: Omit<
    Farmacia,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    Farmacia = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.farmacias.add(
    full
  );

  return id;
}

export async function safeUpdateFarmacia(
  id: string,
  changes: Partial<Farmacia>
): Promise<void> {
  const existing =
    await db.farmacias.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Farmácia não encontrada'
    );
  }

  await db.farmacias.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteFarmacia(
  id: string
): Promise<void> {
  await db.farmacias.delete(
    id
  );
}

// ============================================================
// HOSPITAIS
// ============================================================

export async function safeAddHospital(
  data: Omit<
    Hospital,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    Hospital = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.hospitais.add(
    full
  );

  return id;
}

export async function safeUpdateHospital(
  id: string,
  changes: Partial<Hospital>
): Promise<void> {
  const existing =
    await db.hospitais.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Hospital não encontrado'
    );
  }

  await db.hospitais.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteHospital(
  id: string
): Promise<void> {
  await db.hospitais.delete(
    id
  );
}

// ============================================================
// LOCAIS DE SAÚDE
// ============================================================

export async function safeAddLocal(
  data: Omit<
    LocalSaude,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    LocalSaude = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.locais.add(
    full
  );

  return id;
}

export async function safeUpdateLocal(
  id: string,
  changes: Partial<LocalSaude>
): Promise<void> {
  const existing =
    await db.locais.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Local não encontrado'
    );
  }

  await db.locais.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteLocal(
  id: string
): Promise<void> {
  await db.locais.delete(
    id
  );
}

// ============================================================
// EXAMES
// ============================================================

export async function safeAddExame(
  data: Omit<
    Exame,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    Exame = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.exames.add(
    full
  );

  return id;
}

export async function safeUpdateExame(
  id: string,
  changes: Partial<Exame>
): Promise<void> {
  const existing =
    await db.exames.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Exame não encontrado'
    );
  }

  await db.exames.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteExame(
  id: string
): Promise<void> {
  await db.exames.delete(
    id
  );
}

// ============================================================
// CONSULTAS
// ============================================================

export async function safeAddConsulta(
  data: Omit<
    Consulta,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    Consulta = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.consultas.add(
    full
  );

  return id;
}

export async function safeUpdateConsulta(
  id: string,
  changes: Partial<Consulta>
): Promise<void> {
  const existing =
    await db.consultas.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Consulta não encontrada'
    );
  }

  await db.consultas.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteConsulta(
  id: string
): Promise<void> {
  await db.consultas.delete(
    id
  );
}

// ============================================================
// CIRURGIAS
// ============================================================

export async function safeAddCirurgia(
  data: Omit<
    Cirurgia,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    Cirurgia = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.cirurgias.add(
    full
  );

  return id;
}

export async function safeUpdateCirurgia(
  id: string,
  changes: Partial<Cirurgia>
): Promise<void> {
  const existing =
    await db.cirurgias.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Cirurgia não encontrada'
    );
  }

  await db.cirurgias.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteCirurgia(
  id: string
): Promise<void> {
  await db.cirurgias.delete(
    id
  );
}

// ============================================================
// CREDENTIALS
// ============================================================

export async function safeAddCredential(
  cred: Omit<
    Credential,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    Credential = {
    ...cred,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.credentials.add(
    full
  );

  return id;
}

export async function safeUpdateCredential(
  id: string,
  changes: Partial<Credential>
): Promise<void> {
  const existing =
    await db.credentials.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Credencial não encontrada'
    );
  }

  await db.credentials.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteCredential(
  id: string
): Promise<void> {
  await db.credentials.delete(
    id
  );
}

// ============================================================
// CARTÕES (bankCards)
// ============================================================

export async function safeAddBankCard(
  card: Omit<
    BankCard,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    BankCard = {
    ...card,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.bankCards.add(
    full
  );

  return id;
}

export async function safeUpdateBankCard(
  id: string,
  changes: Partial<BankCard>
): Promise<void> {
  const existing =
    await db.bankCards.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Cartão não encontrado'
    );
  }

  await db.bankCards.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteBankCard(
  id: string
): Promise<void> {
  await db.bankCards.delete(
    id
  );
}

// ============================================================
// INSTITUIÇÕES
// ============================================================

export async function safeAddInstituicao(
  data: Omit<
    InstituicaoEnsino,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    InstituicaoEnsino = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.instituicoes.add(
    full
  );

  return id;
}

export async function safeUpdateInstituicao(
  id: string,
  changes: Partial<InstituicaoEnsino>
): Promise<void> {
  const existing =
    await db.instituicoes.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Instituição de ensino não encontrada'
    );
  }

  await db.instituicoes.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteInstituicao(
  id: string
): Promise<void> {
  await db.instituicoes.delete(
    id
  );
}

// ============================================================
// TRATAMENTOS
// ============================================================

export async function safeAddTratamento(
  data: Omit<
    Tratamento,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    Tratamento = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.tratamentos.add(
    full
  );

  return id;
}

export async function safeUpdateTratamento(
  id: string,
  changes: Partial<Tratamento>
): Promise<void> {
  const existing =
    await db.tratamentos.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Tratamento não encontrado'
    );
  }

  await db.tratamentos.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteTratamento(
  id: string
): Promise<void> {
  const existing =
    await db.tratamentos.get(
      id
    );

  if (!existing) {
    return;
  }

  const medicamentos =
    await db.medicamentos.toArray();

  for (
    const medicamento of
    medicamentos
  ) {
    if (
      medicamento.tratamento_ids?.includes(
        id
      )
    ) {
      const tratamentoIds =
        medicamento.tratamento_ids.filter(
          (
            tratamentoId
          ) =>
            tratamentoId !==
            id
        );

      await db.medicamentos.update(
        medicamento.id!,
        {
          tratamento_ids:
            tratamentoIds,

          synced:
            false,
        }
      );
    }
  }

  const exames =
    await db.exames.toArray();

  for (
    const exame of
    exames
  ) {
    if (
      exame.tratamento_ids?.includes(
        id
      )
    ) {
      const tratamentoIds =
        exame.tratamento_ids.filter(
          (
            tratamentoId
          ) =>
            tratamentoId !==
            id
        );

      await db.exames.update(
        exame.id!,
        {
          tratamento_ids:
            tratamentoIds,

          synced:
            false,
        }
      );
    }
  }

  await db.medicamento_tratamentos
    .filter(
      (
        vinculo
      ) =>
        vinculo.tratamento_id ===
        id
    )
    .delete();

  await db.exame_tratamentos
    .filter(
      (
        vinculo
      ) =>
        vinculo.tratamento_id ===
        id
    )
    .delete();

  await db.tratamentos.delete(
    id
  );
}

// ============================================================
// CIDs
// ============================================================

export async function safeAddCid(
  data: Omit<
    Cid,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    Cid = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.cids.add(
    full
  );

  return id;
}

export async function safeUpdateCid(
  id: string,
  changes: Partial<Cid>
): Promise<void> {
  const existing =
    await db.cids.get(
      id
    );

  if (!existing) {
    throw new Error(
      'CID não encontrado'
    );
  }

  await db.cids.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteCid(
  id: string
): Promise<void> {
  const existing =
    await db.cids.get(
      id
    );

  if (!existing) {
    return;
  }

  const tratamentos =
    await db.tratamentos.toArray();

  for (
    const tratamento of
    tratamentos
  ) {
    if (
      tratamento.cid_ids?.includes(
        id
      )
    ) {
      const cidIds =
        tratamento.cid_ids.filter(
          (
            cidId
          ) =>
            cidId !==
            id
        );

      await db.tratamentos.update(
        tratamento.id!,
        {
          cid_ids:
            cidIds,

          synced:
            false,
        }
      );
    }
  }

  await db.cids.delete(
    id
  );
}

// ============================================================
// ANEXOS CLÍNICOS
// ============================================================

export async function safeAddAnexoClinico(
  data: Omit<AnexoClinico, 'id' | 'created_at' | 'updated_at' | 'synced'>,
  similarityApproval?:SimilarDocumentApproval,
  galleryUpload?:GalleryUploadRef
): Promise<string> {
  const {requireLocalFirstUserId}=await import("@/lib/supabase/local-auth");
  const {clinicalGalleryFileKind,assertClinicalGalleryApproval}=await import("@/lib/health-documents/similar-document-review");
  const {enfileirarOperacao,solicitarProcessamentoSync}=await import("@/lib/sync/enfileirarOperacao");
  const userId=await requireLocalFirstUserId();
  const personId=typeof data.person_id==="string"?data.person_id:"";
  const title=typeof data.nome==="string"?data.nome.trim():"";
  if(data.user_id!==userId||!personId)throw Error("Anexo fora da conta ou pessoa ativa.");
  if(!title||typeof data.tipo!=="string"||!data.tipo.trim()||typeof data.url!=="string"||!data.url.trim())throw Error("Confira o título e o arquivo do anexo.");
  const kind=clinicalGalleryFileKind(data.url);
  if(!kind)throw Error("Formato de arquivo não reconhecido.");
  const journal=galleryUpload?await import("@/lib/health-documents/gallery-upload-journal"):null;
  const timestamp=nowIso(),id=galleryUpload?.id??generateId();
  const full:AnexoClinico={...data,id,user_id:userId,person_id:personId,nome:title,created_at:timestamp,updated_at:timestamp,synced:false};
  await db.transaction("rw",[db.persons,db.anexos_clinicos,db.documents,db.syncQueue,...(galleryUpload?[db.table("vital_drafts")]:[])],async()=>{
    const person=await db.persons.get(personId);
    if(person?.user_id!==userId)throw Error("Anexo fora da conta ou pessoa ativa.");
    const [documents,legacy]=await Promise.all([
      db.documents.where("person_id").equals(personId).filter(row=>row.user_id===userId).toArray(),
      db.anexos_clinicos.where("person_id").equals(personId).filter(row=>row.user_id===userId).toArray(),
    ]);
    assertClinicalGalleryApproval(similarityApproval,{userId,personId},{category_id:"saude",type:"outro",title,metadata:{},clinicalGalleryFileKind:kind},documents,legacy);
    if(galleryUpload&&await db.syncQueue.where("chave").equals("anexos_clinicos:"+id).first())throw Error("Confira o envio existente antes de salvar.");
    await db.anexos_clinicos.add(full);
    await enfileirarOperacao("anexos_clinicos","add",full,{dispatchSync:false});
    if(galleryUpload&&journal)await journal.consumeGalleryUpload(galleryUpload,{userId,personId},"saude",id,full.url);
  });
  solicitarProcessamentoSync();
  return id;
}

export async function safeUpdateAnexoClinico(
  id: string,
  changes: Partial<AnexoClinico>
): Promise<void> {
  const existing =
    await db.anexos_clinicos.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Anexo clínico não encontrado'
    );
  }

  await db.anexos_clinicos.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteAnexoClinico(
  id: string
): Promise<void> {
  await db.anexos_clinicos.delete(
    id
  );
}

// ============================================================
// SETTINGS
// ============================================================

export async function safeAddSettings(
  data: Omit<
    AppSettings,
    'id' | 'updated_at' | 'created_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    AppSettings = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.settings.add(
    full
  );

  return id;
}

export async function safeUpdateSettings(
  id: string,
  changes: Partial<AppSettings>
): Promise<void> {
  const timestamp =
    nowIso();

  const existing =
    await db.settings.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Configuração não encontrada'
    );
  }

  await db.settings.update(
    id,
    {
      ...changes,

      updated_at:
        timestamp,

      synced:
        false,
    }
  );
}

export async function getDefaultPersonId(
  userId: string
): Promise<string | null> {
  if (!userId) {
    return null;
  }

  const settings =
    await db.settings
      .where(
        'user_id'
      )
      .equals(
        userId
      )
      .first();

  return (
    settings?.default_person_id ||
    null
  );
}

export async function updateDefaultPersonId(
  userId: string,
  personId: string
): Promise<void> {
  if (!userId) {
    throw new Error(
      'User ID é obrigatório'
    );
  }

  const settings =
    await db.settings
      .where(
        'user_id'
      )
      .equals(
        userId
      )
      .first();

  if (!settings) {
    await safeAddSettings({
      user_id:
        userId,

      default_person_id:
        personId,
    });

    return;
  }

  await safeUpdateSettings(
    settings.id!,
    {
      default_person_id:
        personId,
    }
  );
}

export async function getSettings(
  userId: string
): Promise<AppSettings | null> {
  if (!userId) {
    return null;
  }

  return (
    (await db.settings
      .where(
        'user_id'
      )
      .equals(
        userId
      )
      .first()) ??
    null
  );
}

// ============================================================
// VERSÍCULOS
// ============================================================

export async function safeAddVersiculo(
  data: Omit<
    Versiculo,
    'id' | 'created_at' | 'updated_at'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    Versiculo = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,
  };

  await db.versiculos.add(
    full
  );

  return id;
}

export async function safeUpdateVersiculo(
  id: string,
  changes: Partial<Versiculo>
): Promise<void> {
  const timestamp =
    nowIso();

  const existing =
    await db.versiculos.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Versículo não encontrado'
    );
  }

  await db.versiculos.update(
    id,
    {
      ...changes,

      updated_at:
        timestamp,
    }
  );
}

export async function safeDeleteVersiculo(
  id: string
): Promise<void> {
  await db.versiculos.delete(
    id
  );
}

// ============================================================
// REGISTROS DE SAÚDE
// ============================================================

export async function safeAddRegistroSaude(
  data: Omit<
    RegistroSaude,
    'id' | 'created_at' | 'updated_at' | 'synced'
  >
): Promise<string> {
  const timestamp =
    nowIso();

  const id =
    generateId();

  const full:
    RegistroSaude = {
    ...data,

    id,

    created_at:
      timestamp,

    updated_at:
      timestamp,

    synced:
      false,
  };

  await db.registros_saude.add(
    full
  );

  return id;
}

export async function safeUpdateRegistroSaude(
  id: string,
  changes: Partial<RegistroSaude>
): Promise<void> {
  const existing =
    await db.registros_saude.get(
      id
    );

  if (!existing) {
    throw new Error(
      'Registro de saúde não encontrado'
    );
  }

  await db.registros_saude.update(
    id,
    {
      ...changes,

      synced:
        false,
    }
  );
}

export async function safeDeleteRegistroSaude(
  id: string
): Promise<void> {
  await db.registros_saude.delete(
    id
  );
}
