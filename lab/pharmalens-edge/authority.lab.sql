-- Disposable PG17/PostgREST fixture only. Deliberately outside supabase/migrations.
BEGIN;
DO $guard$ BEGIN
  IF current_database() <> 'vault_edge_synthetic_lab'
     OR current_setting('vault.edge_synthetic_lab',true) IS DISTINCT FROM 'on' THEN
    RAISE EXCEPTION 'Edge SQL requires the isolated synthetic database';
  END IF;
END $guard$;
CREATE SCHEMA vault_edge_lab;
REVOKE ALL ON SCHEMA vault_edge_lab FROM PUBLIC, anon, authenticated;
CREATE TABLE vault_edge_lab.settings (
  singleton boolean PRIMARY KEY DEFAULT true CHECK (singleton),
  write_enabled boolean NOT NULL DEFAULT false,
  read_enabled boolean NOT NULL DEFAULT false,
  quarantined boolean NOT NULL DEFAULT false,
  restore_dataset uuid,
  restore_generation bigint NOT NULL DEFAULT 0,
  restore_head text,
  restore_digest text,
  provider text NOT NULL CHECK(provider IN ('r2','supabase')),
  proof_digest bytea NOT NULL CHECK(octet_length(proof_digest)=32),
  account_bytes bigint NOT NULL CHECK(account_bytes > 0),
  global_bytes bigint NOT NULL CHECK(global_bytes >= account_bytes),
  retained_limit bigint NOT NULL CHECK(retained_limit >= 524288),
  account_calls integer NOT NULL CHECK(account_calls > 0),
  global_calls integer NOT NULL CHECK(global_calls >= account_calls),
  cleanup_calls integer NOT NULL CHECK(cleanup_calls > 0),
  sweeper_digest bytea CHECK(octet_length(sweeper_digest)=32)
);
CREATE TABLE vault_edge_lab.usage (
  scope text NOT NULL, period date NOT NULL, bytes bigint NOT NULL DEFAULT 0,
  calls integer NOT NULL DEFAULT 0, PRIMARY KEY(scope,period)
);
CREATE TABLE vault_edge_lab.attachments (
  owner uuid NOT NULL, person uuid NOT NULL, id uuid NOT NULL,
  provider text NOT NULL CHECK(provider IN ('r2','supabase')),
  object_id uuid NOT NULL DEFAULT gen_random_uuid() UNIQUE,
  size integer NOT NULL CHECK(size BETWEEN 1 AND 262144),
  sha256 text NOT NULL CHECK(sha256 ~ '^[0-9a-f]{64}$'),
  state text NOT NULL CHECK(state IN ('reserved','active','deleted')),
  expires_at timestamptz NOT NULL,
  cleanup_checked_at timestamptz,
  cleanup_lease uuid,
  cleanup_lease_until timestamptz,
  PRIMARY KEY(owner,id)
);
CREATE TABLE vault_edge_lab.deletion_fence (
  owner uuid NOT NULL, id uuid NOT NULL, PRIMARY KEY(owner,id)
);
CREATE TABLE vault_edge_lab.revoked_sessions (id uuid PRIMARY KEY);
ALTER TABLE vault_edge_lab.revoked_sessions ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_edge_lab.deletion_fence ENABLE ROW LEVEL SECURITY;
-- Cleanup projection for the isolated database owner, never the application.
CREATE VIEW vault_edge_lab.cleanup_candidates AS
SELECT owner, id, provider, object_id, state, cleanup_checked_at
FROM vault_edge_lab.attachments
WHERE state='deleted' OR state='active'
   OR (state='reserved' AND expires_at<=clock_timestamp());
ALTER TABLE vault_edge_lab.attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_edge_lab.settings ENABLE ROW LEVEL SECURITY;
ALTER TABLE vault_edge_lab.usage ENABLE ROW LEVEL SECURITY;
REVOKE ALL ON ALL TABLES IN SCHEMA vault_edge_lab FROM PUBLIC, anon, authenticated;
COMMENT ON TABLE vault_edge_lab.attachments IS
  'Deleted records remain durable tombstones. cleanup_checked_at is an observation, never permission to discard the tombstone.';
CREATE FUNCTION public.vault_edge_lab_authority(p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
  subject uuid := auth.uid();
  session_key text := nullif(current_setting('request.jwt.claims',true),'')::jsonb->>'session_id';
  operation text := p_input->>'op';
  attachment uuid := (p_input->>'id')::uuid;
  selected_person uuid;
  item vault_edge_lab.attachments%ROWTYPE;
  policy vault_edge_lab.settings%ROWTYPE;
  global_usage vault_edge_lab.usage%ROWTYPE;
  account_usage vault_edge_lab.usage%ROWTYPE;
  meter text;
  fenced boolean;
  headers jsonb := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  period_start date := date_trunc('month',clock_timestamp() AT TIME ZONE 'UTC')::date;
  requested integer;
BEGIN
  -- Settings rows are also the transaction lock for policy changes, the quota
  -- ledger and provider assignment. Only use this serialized contract for the pilot.
  SELECT * INTO policy FROM vault_edge_lab.settings WHERE singleton FOR UPDATE;
  IF subject IS NULL OR attachment IS NULL OR policy.singleton IS NULL
     OR sha256(convert_to(coalesce(headers->>'x-vault-edge-proof',''),'UTF8')) <> policy.proof_digest THEN
    RETURN '{"ok":false,"status":403}'::jsonb;
  END IF;
  IF policy.quarantined THEN RETURN '{"ok":false,"status":503}'::jsonb; END IF;
  IF coalesce(session_key,'') !~ '^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$' THEN
    RETURN '{"ok":false,"status":403}'::jsonb;
  END IF;
  PERFORM 1 FROM auth.sessions WHERE id=session_key::uuid AND user_id=subject
    AND (not_after IS NULL OR not_after>clock_timestamp())
    AND NOT EXISTS (SELECT 1 FROM vault_edge_lab.revoked_sessions WHERE id=session_key::uuid)
    FOR SHARE;
  IF NOT FOUND THEN RETURN '{"ok":false,"status":403}'::jsonb; END IF;
  IF operation IS NULL OR operation NOT IN ('reserve','upload','upload_check','finalize','commit','download','download_check','erase','reconcile','cleanup_ack') THEN
    RETURN '{"ok":false,"status":400}'::jsonb;
  END IF;

  SELECT * INTO item FROM vault_edge_lab.attachments WHERE owner=subject AND id=attachment FOR UPDATE;
  selected_person := CASE WHEN operation='reserve' THEN (p_input->>'person')::uuid ELSE item.person END;
  PERFORM 1 FROM public.persons WHERE id=selected_person AND user_id=subject FOR SHARE;
  IF NOT FOUND THEN RETURN '{"ok":false,"status":404}'::jsonb; END IF;
  fenced := EXISTS (SELECT 1 FROM vault_edge_lab.deletion_fence WHERE owner=subject AND id=attachment);
  IF fenced AND operation NOT IN ('erase','reconcile','cleanup_ack') THEN
    RETURN '{"ok":false,"status":410}'::jsonb;
  END IF;

  IF operation IN ('reserve','upload','upload_check','finalize','commit') AND NOT policy.write_enabled THEN
    RETURN '{"ok":false,"status":503}'::jsonb;
  END IF;
  IF operation IN ('download','download_check') AND NOT policy.read_enabled THEN
    RETURN '{"ok":false,"status":503}'::jsonb;
  END IF;
  IF operation NOT IN ('erase','reconcile','cleanup_ack') THEN
    -- Bound new traffic globally and per account. Replays are charged calls,
    -- never charged a second reservation. Cleanup uses a separately gated lane.
    INSERT INTO vault_edge_lab.usage(scope,period) VALUES ('global',period_start),(subject::text,period_start)
      ON CONFLICT DO NOTHING;
    SELECT * INTO global_usage FROM vault_edge_lab.usage WHERE scope='global' AND period=period_start;
    SELECT * INTO account_usage FROM vault_edge_lab.usage WHERE scope=subject::text AND period=period_start;
    IF global_usage.calls>=policy.global_calls OR account_usage.calls>=policy.account_calls THEN
      RETURN '{"ok":false,"status":429}'::jsonb;
    END IF;
    UPDATE vault_edge_lab.usage SET calls=calls+1 WHERE scope IN ('global',subject::text) AND period=period_start;
  ELSIF operation IN ('reconcile','cleanup_ack') THEN
    meter := 'cleanup:' || subject::text;
    INSERT INTO vault_edge_lab.usage(scope,period) VALUES ('cleanup',period_start),(meter,period_start)
      ON CONFLICT DO NOTHING;
    SELECT * INTO global_usage FROM vault_edge_lab.usage WHERE scope='cleanup' AND period=period_start;
    SELECT * INTO account_usage FROM vault_edge_lab.usage WHERE scope=meter AND period=period_start;
    IF global_usage.calls>=policy.cleanup_calls OR account_usage.calls>=policy.account_calls THEN
      RETURN '{"ok":false,"status":429}'::jsonb;
    END IF;
    UPDATE vault_edge_lab.usage SET calls=calls+1 WHERE scope IN ('cleanup',meter) AND period=period_start;
  END IF;

  IF operation='reserve' THEN
    requested := (p_input->>'size')::integer;
    IF requested IS NULL OR requested NOT BETWEEN 1 AND 262144 OR p_input->>'mime' IS DISTINCT FROM 'image/png'
       OR coalesce(p_input->>'sha256','') !~ '^[0-9a-f]{64}$' THEN
      RETURN '{"ok":false,"status":400}'::jsonb;
    END IF;
    IF item.id IS NULL THEN
      IF global_usage.bytes+requested>policy.global_bytes OR account_usage.bytes+requested>policy.account_bytes
         -- Conservatively reserve both staging and final for the lifetime of each id.
         OR 2*(coalesce((SELECT sum(size) FROM vault_edge_lab.attachments),0)+requested)>policy.retained_limit THEN
        RETURN '{"ok":false,"status":429}'::jsonb;
      END IF;
      INSERT INTO vault_edge_lab.attachments(owner,person,id,provider,size,sha256,state,expires_at)
        VALUES(subject,selected_person,attachment,policy.provider,requested,p_input->>'sha256',
               'reserved',clock_timestamp()+interval '5 minutes') RETURNING * INTO item;
      UPDATE vault_edge_lab.usage SET bytes=bytes+requested WHERE scope IN ('global',subject::text) AND period=period_start;
    ELSIF (item.person,item.size,item.sha256) IS DISTINCT FROM (selected_person,requested,p_input->>'sha256') THEN
      RETURN '{"ok":false,"status":409}'::jsonb;
    END IF;
  END IF;
  IF item.id IS NULL THEN RETURN '{"ok":false,"status":404}'::jsonb; END IF;
  IF operation='erase' THEN
    INSERT INTO vault_edge_lab.deletion_fence(owner,id) VALUES(subject,attachment) ON CONFLICT DO NOTHING;
    UPDATE vault_edge_lab.attachments SET state='deleted',cleanup_checked_at=NULL WHERE owner=subject AND id=attachment;
    RETURN '{"ok":true,"state":"deleted"}'::jsonb;
  END IF;
  IF operation IN ('upload_check','download_check','commit','cleanup_ack')
     AND p_input->>'key' IS DISTINCT FROM item.object_id::text THEN
    RETURN '{"ok":false,"status":409}'::jsonb;
  END IF;
  IF operation IN ('reconcile','cleanup_ack') THEN
    IF fenced AND item.state<>'deleted' THEN
      UPDATE vault_edge_lab.attachments SET state='deleted' WHERE owner=subject AND id=attachment RETURNING * INTO item;
    END IF;
    IF item.state='reserved' THEN
      IF item.expires_at>clock_timestamp() OR operation<>'reconcile' THEN RETURN '{"ok":false,"status":409}'::jsonb; END IF;
      INSERT INTO vault_edge_lab.deletion_fence(owner,id) VALUES(subject,attachment) ON CONFLICT DO NOTHING;
      UPDATE vault_edge_lab.attachments SET state='deleted' WHERE owner=subject AND id=attachment RETURNING * INTO item;
    END IF;
    IF operation='cleanup_ack' THEN
      UPDATE vault_edge_lab.attachments SET cleanup_checked_at=clock_timestamp() WHERE owner=subject AND id=attachment;
    END IF;
  ELSIF item.state='deleted' THEN RETURN '{"ok":false,"status":410}'::jsonb;
  ELSIF operation IN ('download','download_check') AND item.state<>'active' THEN
    RETURN '{"ok":false,"status":404}'::jsonb;
  ELSIF operation IN ('upload','upload_check') AND item.state<>'reserved' THEN
    RETURN '{"ok":false,"status":409}'::jsonb;
  ELSIF item.state='reserved' AND item.expires_at<=clock_timestamp() THEN
    RETURN '{"ok":false,"status":410}'::jsonb;
  ELSIF operation='commit' AND item.state='reserved' THEN
    UPDATE vault_edge_lab.attachments SET state='active' WHERE owner=subject AND id=attachment RETURNING * INTO item;
  END IF;
  RETURN jsonb_build_object('ok',true,'state',item.state,'provider',item.provider,'key',item.object_id,
    'size',item.size,'sha256',item.sha256,'expiresAt',item.expires_at);
END
$fn$;
REVOKE ALL ON FUNCTION public.vault_edge_lab_authority(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vault_edge_lab_authority(jsonb) TO authenticated;
-- A server-only role has no attachment read/write API. It receives only
-- opaque object locators for authorized cleanup leases and acknowledgement.
CREATE FUNCTION public.vault_edge_lab_sweep(p_input jsonb) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path=pg_catalog AS $fn$
DECLARE
  policy vault_edge_lab.settings%ROWTYPE;
  item vault_edge_lab.attachments%ROWTYPE;
  action text := p_input->>'op';
  headers jsonb := coalesce(nullif(current_setting('request.headers',true),''),'{}')::jsonb;
  period_start date := date_trunc('month',clock_timestamp() AT TIME ZONE 'UTC')::date;
  now_at timestamptz := clock_timestamp();
BEGIN
  SELECT * INTO policy FROM vault_edge_lab.settings WHERE singleton FOR UPDATE;
  IF policy.sweeper_digest IS NULL OR
    sha256(convert_to(coalesce(headers->>'x-vault-edge-sweep-proof',''),'UTF8')) <> policy.sweeper_digest THEN
    RETURN '{"ok":false}'::jsonb;
  END IF;
  IF action='ack' THEN
    UPDATE vault_edge_lab.attachments
      SET cleanup_checked_at=now_at, cleanup_lease=NULL, cleanup_lease_until=NULL
      WHERE cleanup_lease=(p_input->>'lease')::uuid AND cleanup_lease_until>now_at
        AND state=p_input->>'state';
    RETURN jsonb_build_object('ok',FOUND);
  END IF;
  IF action IS DISTINCT FROM 'claim' THEN RETURN '{"ok":false}'::jsonb; END IF;
  SELECT a.* INTO item FROM vault_edge_lab.attachments a
    WHERE (a.cleanup_lease_until IS NULL OR a.cleanup_lease_until<=now_at)
      AND (a.cleanup_checked_at IS NULL OR a.cleanup_checked_at<=now_at-interval '1 day')
      AND (
        a.state='deleted' OR
        (a.state='active' AND a.expires_at<=now_at) OR
        (a.state='reserved' AND a.expires_at<=now_at) OR
        EXISTS (SELECT 1 FROM vault_edge_lab.deletion_fence f WHERE f.owner=a.owner AND f.id=a.id)
      )
      AND (NOT policy.quarantined OR (a.state='deleted' AND a.expires_at<now_at))
    ORDER BY a.cleanup_checked_at NULLS FIRST, a.expires_at, a.object_id LIMIT 1 FOR UPDATE SKIP LOCKED;
  IF NOT FOUND THEN RETURN '{"ok":true,"item":null}'::jsonb; END IF;
  INSERT INTO vault_edge_lab.usage(scope,period) VALUES ('cleanup',period_start) ON CONFLICT DO NOTHING;
  UPDATE vault_edge_lab.usage SET calls=calls+1
    WHERE scope='cleanup' AND period=period_start AND calls<policy.cleanup_calls;
  IF NOT FOUND THEN RETURN '{"ok":false}'::jsonb; END IF;
  IF item.state='reserved' OR EXISTS (
    SELECT 1 FROM vault_edge_lab.deletion_fence f WHERE f.owner=item.owner AND f.id=item.id
  ) THEN
    INSERT INTO vault_edge_lab.deletion_fence(owner,id) VALUES(item.owner,item.id) ON CONFLICT DO NOTHING;
    item.state := 'deleted';
  END IF;
  UPDATE vault_edge_lab.attachments SET state=item.state,
    cleanup_lease=gen_random_uuid(), cleanup_lease_until=now_at+interval '90 seconds'
    WHERE owner=item.owner AND id=item.id RETURNING * INTO item;
  RETURN jsonb_build_object('ok',true,'item',jsonb_build_object('state',item.state,
    'lease',item.cleanup_lease,'key',item.object_id,'provider',item.provider));
END
$fn$;
REVOKE ALL ON FUNCTION public.vault_edge_lab_sweep(jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.vault_edge_lab_sweep(jsonb) TO edge_lab_sweeper;
COMMIT;
