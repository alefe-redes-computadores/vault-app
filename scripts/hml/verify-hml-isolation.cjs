#!/usr/bin/env node
'use strict';
/**
 * Fail-closed guard executed before any HML build, seed, reset, or migration.
 * Never prints secrets, never makes network requests, never allows production refs.
 */
const assert = require('node:assert/strict');
const { execFileSync } = require('node:child_process');

function decodeJwtRole(token) {
  if (typeof token !== 'string') return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const payload = JSON.parse(Buffer.from(parts[1], 'base64url').toString('utf8'));
    return typeof payload?.role === 'string' ? payload.role : null;
  } catch {
    return null;
  }
}

function validateHmlEnv(env, options = {}) {
  const errors = [];
  if (env.VAULT_HML_MODE !== '1') {
    errors.push('VAULT_HML_MODE deve ser exatamente "1".');
  }

  const rawUrl = (env.NEXT_PUBLIC_SUPABASE_URL || '').trim();
  let parsedUrl = null;
  try {
    parsedUrl = new URL(rawUrl);
  } catch {
    errors.push('NEXT_PUBLIC_SUPABASE_URL ausente ou inválida.');
  }

  if (parsedUrl) {
    const isLocal = parsedUrl.hostname === 'localhost' || parsedUrl.hostname === '127.0.0.1';
    if (parsedUrl.protocol !== 'https:' && !(isLocal && parsedUrl.protocol === 'http:')) {
      errors.push('NEXT_PUBLIC_SUPABASE_URL deve usar HTTPS (ou HTTP apenas em localhost/127.0.0.1).');
    }
    if (/REPLACE_WITH_/i.test(rawUrl)) {
      errors.push('NEXT_PUBLIC_SUPABASE_URL ainda contém placeholder.');
    }
    const denylist = (env.VAULT_PROD_SUPABASE_REF_DENYLIST || '')
      .split(',')
      .map((s) => s.trim().toLowerCase())
      .filter(Boolean);
    const hostLower = parsedUrl.hostname.toLowerCase();
    for (const ref of denylist) {
      if (hostLower.includes(ref)) {
        errors.push(`BLOQUEADO: host HML coincide com ref de produção na denylist (${ref}).`);
      }
    }
    if (!isLocal && env.VAULT_REQUIRE_DENYLIST === '1' && denylist.length === 0) {
      errors.push('VAULT_PROD_SUPABASE_REF_DENYLIST obrigatória para HML remoto.');
    }
  }

  const anonKey = (env.NEXT_PUBLIC_SUPABASE_ANON_KEY || '').trim();
  if (!anonKey || /REPLACE_WITH_/i.test(anonKey)) {
    errors.push('NEXT_PUBLIC_SUPABASE_ANON_KEY ausente ou com placeholder.');
  }
  if (decodeJwtRole(anonKey) === 'service_role') {
    errors.push('BLOQUEADO: chave service_role detectada em NEXT_PUBLIC_SUPABASE_ANON_KEY.');
  }

  if (env.NEXT_PUBLIC_VAULT_EMBEDDED_COMMIT && options.expectedHead) {
    if (env.NEXT_PUBLIC_VAULT_EMBEDDED_COMMIT !== options.expectedHead) {
      errors.push(
        `NEXT_PUBLIC_VAULT_EMBEDDED_COMMIT (${env.NEXT_PUBLIC_VAULT_EMBEDDED_COMMIT}) diverge do HEAD (${options.expectedHead}).`
      );
    }
  }

  if (env.CAPACITOR_BUILD === '1' && env.NEXT_PUBLIC_VAULT_NATIVE_RUNTIME === 'web') {
    errors.push('Combinação inválida: CAPACITOR_BUILD=1 com NEXT_PUBLIC_VAULT_NATIVE_RUNTIME=web.');
  }

  return { ok: errors.length === 0, errors };
}

function runSelfTest() {
  const baseEnv = {
    VAULT_HML_MODE: '1',
    VAULT_REQUIRE_DENYLIST: '1',
    VAULT_PROD_SUPABASE_REF_DENYLIST: 'prodref123',
    NEXT_PUBLIC_SUPABASE_URL: 'https://hmlref456.supabase.co',
    NEXT_PUBLIC_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoiYW5vbiJ9.sig',
    NEXT_PUBLIC_VAULT_EMBEDDED_COMMIT: 'ff8af18dbcda355e1df3d882f5f618ab1fdf63e6',
    CAPACITOR_BUILD: '0',
    NEXT_PUBLIC_VAULT_NATIVE_RUNTIME: 'web',
  };

  assert.equal(validateHmlEnv(baseEnv, { expectedHead: baseEnv.NEXT_PUBLIC_VAULT_EMBEDDED_COMMIT }).ok, true);
  assert.equal(validateHmlEnv({ ...baseEnv, VAULT_HML_MODE: '0' }).ok, false);
  assert.equal(validateHmlEnv({ ...baseEnv, NEXT_PUBLIC_SUPABASE_URL: 'https://prodref123.supabase.co' }).ok, false);
  assert.equal(validateHmlEnv({ ...baseEnv, VAULT_PROD_SUPABASE_REF_DENYLIST: '' }).ok, false);
  assert.equal(
    validateHmlEnv({
      ...baseEnv,
      NEXT_PUBLIC_SUPABASE_ANON_KEY: 'eyJhbGciOiJIUzI1NiJ9.eyJyb2xlIjoic2VydmljZV9yb2xlIn0.sig',
    }).ok,
    false
  );
  assert.equal(
    validateHmlEnv(baseEnv, { expectedHead: '0000000000000000000000000000000000000000' }).ok,
    false
  );
  assert.equal(
    validateHmlEnv({
      ...baseEnv,
      NEXT_PUBLIC_SUPABASE_URL: 'http://127.0.0.1:54321',
      VAULT_PROD_SUPABASE_REF_DENYLIST: '',
    }).ok,
    true
  );
  console.log('HML_ISOLATION_GUARD_SELFTEST=7/7 PASS');
}

if (require.main === module) {
  if (process.argv.includes('--selftest')) {
    runSelfTest();
    process.exit(0);
  }
  const expectedHead = execFileSync('git', ['rev-parse', 'HEAD'], { encoding: 'utf8' }).trim();
  const res = validateHmlEnv({ ...process.env, VAULT_REQUIRE_DENYLIST: process.env.VAULT_REQUIRE_DENYLIST ?? '1' }, { expectedHead });
  if (!res.ok) {
    console.error('HML_ISOLATION_GUARD=FAIL');
    for (const err of res.errors) console.error(' - ' + err);
    process.exit(1);
  }
  console.log('HML_ISOLATION_GUARD=PASS head=' + expectedHead);
}

module.exports = { validateHmlEnv, decodeJwtRole };
