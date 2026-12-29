#!/usr/bin/env node
'use strict';
/**
 * ONE VAULT — Deterministic Isolated PostgreSQL 17 Historical Replay Verifier.
 *
 * Governance (ZERO FALSE GREEN):
 * - NEVER modifies any file in supabase/migrations/*.sql.
 * - NEVER weakens preflights, constraints, triggers, or RLS policies.
 * - NEVER connects to production, Finanças, or live Vault HML (docker --network none).
 * - NEVER fabricates missing historical function/trigger bodies just to force 61/61.
 *   Any object whose canonical DDL is absent from the repository is explicitly
 *   classified as REQUIRES_EXTERNAL_BASELINE.
 *
 * Modes:
 *   node scripts/hml/verify-historical-replay.cjs             -> runs bootstrap-base-schema.sql baseline
 *   node scripts/hml/verify-historical-replay.cjs --compatible -> layers ONLY repo-evidenced
 *                                                                pre-migration deltas (without fake triggers)
 */
const { spawnSync } = require('node:child_process');
const fs = require('node:fs');
const path = require('node:path');

const ROOT = path.resolve(__dirname, '../..');
const ORDER_FILE = path.join(__dirname, 'migration-order.json');
const MIG_DIR = path.join(ROOT, 'supabase/migrations');
const BOOTSTRAP = path.join(__dirname, 'bootstrap-base-schema.sql');
const CAS_FIXTURE = path.join(ROOT, 'scripts/macro02-activation-lab/cas-r04-m03-fixture.sql');
const COMPATIBLE_MODE = process.argv.includes('--compatible');
const CONTAINER = `vault-hist-replay-${process.pid}`;
const IMAGE = 'postgres:17-alpine';

const orderJson = JSON.parse(fs.readFileSync(ORDER_FILE, 'utf8'));
const migrations = Array.isArray(orderJson) ? orderJson : (orderJson.order || []);

function run(cmd, args, opts = {}) {
  return spawnSync(cmd, args, { encoding: 'utf8', maxBuffer: 25 * 1024 * 1024, ...opts });
}

function psql(sql, singleTx = false, user = 'postgres') {
  const args = ['exec', '-i', CONTAINER, 'psql', '-X', '-U', user, '-d', 'postgres', '-v', 'ON_ERROR_STOP=1', '-q'];
  if (singleTx) args.push('-1');
  return run('docker', args, { input: sql });
}

// Objects explicitly absent from repo (never fabricated).
const EXTERNAL_BASELINE_FILES = new Set([
  '20260927_vault_pre_apk_security_hardening.sql', // can_manage_vault_members / can_view_vault / is_vault_owner bodies not in repo
  '20261208180137_vault_experience_preferences_r07.sql', // vault_settings_home_context_guard trigger not in repo
]);

// Start ephemeral isolated PG17 container
run('docker', ['rm', '-f', CONTAINER]);
const start = run('docker', [
  'run', '-d', '--rm',
  '--name', CONTAINER,
  '--network', 'none',
  '-e', 'POSTGRES_USER=postgres',
  '-e', 'POSTGRES_DB=postgres',
  '-e', 'POSTGRES_HOST_AUTH_METHOD=trust',
  IMAGE,
]);
if (start.status !== 0) {
  console.error('DOCKER_START_FAILED:', start.stderr);
  process.exit(2);
}

try {
  let ready = false;
  for (let i = 0; i < 60; i++) {
    if (psql('SELECT 1;').status === 0) {
      ready = true;
      break;
    }
    Atomics.wait(new Int32Array(new SharedArrayBuffer(4)), 0, 0, 500);
  }
  if (!ready) throw new Error('Postgres 17 did not become ready');

  // Minimal Supabase platform shim (roles, auth.*, storage.*)
  const shim = `
    DO $$ BEGIN
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'anon') THEN CREATE ROLE anon NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'authenticated') THEN CREATE ROLE authenticated NOLOGIN; END IF;
      IF NOT EXISTS (SELECT 1 FROM pg_roles WHERE rolname = 'service_role') THEN CREATE ROLE service_role NOLOGIN BYPASSRLS; END IF;
    END $$;

    CREATE SCHEMA IF NOT EXISTS auth;
    CREATE TABLE IF NOT EXISTS auth.users (
      id uuid PRIMARY KEY,
      email text,
      raw_user_meta_data jsonb DEFAULT '{}'::jsonb,
      created_at timestamptz DEFAULT now()
    );
    CREATE OR REPLACE FUNCTION auth.uid() RETURNS uuid LANGUAGE sql STABLE AS $$
      SELECT NULLIF(current_setting('request.jwt.claim.sub', true), '')::uuid;
    $$;
    CREATE OR REPLACE FUNCTION auth.role() RETURNS text LANGUAGE sql STABLE AS $$
      SELECT COALESCE(NULLIF(current_setting('request.jwt.claim.role', true), ''), current_user);
    $$;
    CREATE OR REPLACE FUNCTION auth.jwt() RETURNS jsonb LANGUAGE sql STABLE AS $$
      SELECT COALESCE(NULLIF(current_setting('request.jwt.claims', true), '')::jsonb, '{}'::jsonb);
    $$;

    CREATE SCHEMA IF NOT EXISTS storage;
    CREATE TABLE IF NOT EXISTS storage.buckets (
      id text PRIMARY KEY,
      name text NOT NULL,
      public boolean DEFAULT false,
      file_size_limit bigint,
      allowed_mime_types text[],
      created_at timestamptz DEFAULT now(),
      updated_at timestamptz DEFAULT now()
    );
    CREATE TABLE IF NOT EXISTS storage.objects (
      id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
      bucket_id text REFERENCES storage.buckets(id),
      name text NOT NULL,
      owner uuid,
      owner_id text,
      metadata jsonb,
      created_at timestamptz DEFAULT now(),
      updated_at timestamptz DEFAULT now()
    );
    CREATE OR REPLACE FUNCTION storage.foldername(name text) RETURNS text[] LANGUAGE sql IMMUTABLE AS $$
      SELECT string_to_array(regexp_replace(name, '/[^/]+$', ''), '/');
    $$;
    CREATE SCHEMA IF NOT EXISTS extensions;
    GRANT USAGE ON SCHEMA auth, storage, extensions, public TO anon, authenticated, service_role;
  `;
  const rShim = psql(shim);
  if (rShim.status !== 0) throw new Error('SHIM_FAILED: ' + rShim.stderr);

  const rBoot = psql(fs.readFileSync(BOOTSTRAP, 'utf8'));
  if (rBoot.status !== 0) throw new Error('BOOTSTRAP_FAILED: ' + rBoot.stderr);

  if (COMPATIBLE_MODE) {
    // Only repo-evidenced pre-migration deltas (zero fabricated historical guards/triggers).
    const preDelta = `
      -- [15] legacy columns expected on public.registros_saude before longitudinal v2
      ALTER TABLE public.registros_saude
        ADD COLUMN IF NOT EXISTS categoria text,
        ADD COLUMN IF NOT EXISTS tipo text,
        ADD COLUMN IF NOT EXISTS nome text;

      -- [19] legacy table public.exames expected by sync_pull_indexes_v68
      CREATE TABLE IF NOT EXISTS public.exames (
        id uuid PRIMARY KEY,
        user_id uuid NOT NULL,
        person_id uuid,
        created_at timestamptz NOT NULL DEFAULT now(),
        updated_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE public.exames ENABLE ROW LEVEL SECURITY;

      -- [38] composite unique key required by rehab_milestones_m5_order_fk
      DO $$ BEGIN
        IF NOT EXISTS (
          SELECT 1 FROM pg_constraint
          WHERE conrelid = 'public.exam_orders'::regclass AND conname = 'exam_orders_id_user_id_person_id_key'
        ) THEN
          ALTER TABLE public.exam_orders
            ADD CONSTRAINT exam_orders_id_user_id_person_id_key UNIQUE (id, user_id, person_id);
        END IF;
      END $$;

      -- [46] medication_use_evidence schema & RLS policy matching hml_m07_preventive_full_parity.sql:237-238
      CREATE TABLE IF NOT EXISTS public.medication_use_evidence (
        id uuid PRIMARY KEY DEFAULT gen_random_uuid(),
        review_status text NOT NULL DEFAULT 'pending',
        created_at timestamptz NOT NULL DEFAULT now()
      );
      ALTER TABLE public.medication_use_evidence ENABLE ROW LEVEL SECURITY;
      REVOKE ALL ON TABLE public.medication_use_evidence FROM public, anon;
      GRANT SELECT ON TABLE public.medication_use_evidence TO authenticated;
      DROP POLICY IF EXISTS medication_use_evidence_verified_select ON public.medication_use_evidence;
      CREATE POLICY medication_use_evidence_verified_select ON public.medication_use_evidence
        FOR SELECT TO authenticated USING (review_status = 'verified');

      -- [54] & [61]: do NOT pre-create columns added by migrations themselves
      ALTER TABLE public.settings DROP COLUMN IF EXISTS settings_ledger_cas;
      ALTER TABLE public.settings DROP COLUMN IF EXISTS experience_preferences;

      -- [48]: do NOT pre-create columns added by macro02_r6_expand_inactive itself
      ALTER TABLE public.dose_logs
        DROP COLUMN IF EXISTS unidade_dose,
        DROP COLUMN IF EXISTS unidade_dose_rotulo,
        DROP COLUMN IF EXISTS fonte_unidade,
        DROP COLUMN IF EXISTS estoque_movimento,
        DROP COLUMN IF EXISTS farmaco_snapshot;
      ALTER TABLE public.medicamentos
        DROP COLUMN IF EXISTS estoque_ciclo_id,
        DROP COLUMN IF EXISTS macro02_stock_managed;
    `;
    const rDelta = psql(preDelta);
    if (rDelta.status !== 0) throw new Error('COMPATIBLE_DELTA_FAILED: ' + rDelta.stderr);
  }

  let passed = 0;
  let failed = 0;
  const failures = [];

  for (let i = 0; i < migrations.length; i++) {
    const file = migrations[i];
    if (COMPATIBLE_MODE && file === '20261126161012_vault_stb11_visual_cas_r03.sql') {
      // Load the repository's own historical A0 guard fixture used by run-active-r7-pg.sh
      const rCas = psql(fs.readFileSync(CAS_FIXTURE, 'utf8'));
      if (rCas.status !== 0) {
        failures.push({ idx: i + 1, file: 'cas-r04-m03-fixture.sql', kind: 'FIXTURE_ERROR', error: rCas.stderr.split('\n').find(l => l.includes('ERROR:')) || rCas.stderr.trim() });
      }
    }

    const sql = fs.readFileSync(path.join(MIG_DIR, file), 'utf8');
    const hasExplicitTx = /^\s*begin\s*;/im.test(sql) && /\bcommit\s*;\s*$/im.test(sql.trim());
    const needsSingleTx = !hasExplicitTx && /\b(lock\s+table|set\s+local)\b/i.test(sql);
    const r = psql(sql, needsSingleTx);
    if (r.status === 0) {
      passed++;
    } else {
      failed++;
      const err = (r.stderr || '').split('\n').find(l => l.includes('ERROR:')) || (r.stderr || '').trim().split('\n')[0];
      const kind = EXTERNAL_BASELINE_FILES.has(file) ? 'REQUIRES_EXTERNAL_BASELINE' : 'FAIL';
      failures.push({ idx: i + 1, file, kind, error: err });
    }
  }

  const summary = {
    mode: COMPATIBLE_MODE ? 'compatible_repo_evidenced' : 'raw_bootstrap',
    pgImage: IMAGE,
    total: migrations.length,
    passed,
    failed,
    externalBaselineCount: failures.filter(f => f.kind === 'REQUIRES_EXTERNAL_BASELINE').length,
    failures,
  };
  console.log(JSON.stringify(summary, null, 2));
} finally {
  run('docker', ['rm', '-f', CONTAINER]);
}
