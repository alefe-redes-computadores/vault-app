-- V51: read-only chronology recovery from the already committed canonical ledger.
-- The exact operation-ID R7 endpoint is not modified. No stock or fact is written.
BEGIN;
CREATE FUNCTION vault_macro02_private.read_stock_count_v51(p_epoch uuid,p_person uuid,p_medication uuid,p_basis uuid) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path='' AS $$
DECLARE uid uuid:=vault_macro02_private.actor_uid(); result jsonb;
BEGIN
 PERFORM vault_macro02_private.lock_active_epoch_r5(uid,p_epoch);
 IF p_person IS NULL OR p_medication IS NULL OR p_basis IS NULL THEN RAISE EXCEPTION 'M02_V51_COUNT_SCOPE'; END IF;
 IF NOT EXISTS(SELECT 1 FROM public.medicamentos m WHERE m.id=p_medication AND m.user_id=uid AND m.person_id=p_person AND m.estoque_ciclo_id=p_basis AND m.macro02_stock_managed IS TRUE)
 THEN RAISE EXCEPTION 'M02_V51_COUNT_SCOPE'; END IF;
 SELECT coalesce(jsonb_agg(jsonb_build_object('operation_id',l.operation_id,'status','committed','request',l.request,'ack',l.ack)),'[]'::jsonb)
 INTO result FROM vault_macro02_private.dose_commits l
 WHERE l.user_id=uid AND l.epoch=p_epoch AND l.person_id=p_person AND l.medication_id=p_medication
   AND l.request->>'version'='2' AND l.request->>'mode' IN ('count','acquisition')
   AND l.request->'stockAfter'->>'basis'=p_basis::text
   AND l.request->'stockBefore'->>'basis' IS DISTINCT FROM p_basis::text
   AND l.request->'stockAfter'->>'user_id'=uid::text
   AND l.request->'stockAfter'->>'person_id'=p_person::text
   AND l.request->'stockAfter'->>'medicationId'=p_medication::text;
 -- A collision is not authority to select one proof. The client verifies the
 -- exact atomic request and ACK and rechecks the current cycle in its writer.
 IF jsonb_array_length(result)>1 THEN RAISE EXCEPTION 'M02_V51_COUNT_COLLISION'; END IF;
 RETURN jsonb_build_object('account_id',uid,'person_id',p_person,'medication_id',p_medication,'basis',p_basis,'fence_id','m02-stock-count-v51:'||uid::text||':'||p_epoch::text,'complete',true,'rows',result);
END $$;
REVOKE ALL ON FUNCTION vault_macro02_private.read_stock_count_v51(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role,vault_macro02_worker;
GRANT CREATE ON SCHEMA vault_macro02_private TO vault_macro02_worker;
ALTER FUNCTION vault_macro02_private.read_stock_count_v51(uuid,uuid,uuid,uuid) OWNER TO vault_macro02_worker;
REVOKE CREATE ON SCHEMA vault_macro02_private FROM vault_macro02_worker;
SET LOCAL ROLE vault_macro02_worker;
GRANT EXECUTE ON FUNCTION vault_macro02_private.read_stock_count_v51(uuid,uuid,uuid,uuid) TO authenticated;
RESET ROLE;
CREATE FUNCTION public.vault_macro02_read_stock_count_v51(p_epoch uuid,p_person uuid,p_medication uuid,p_basis uuid) RETURNS jsonb LANGUAGE sql SECURITY INVOKER SET search_path='' AS $$ SELECT vault_macro02_private.read_stock_count_v51(p_epoch,p_person,p_medication,p_basis) $$;
REVOKE ALL ON FUNCTION public.vault_macro02_read_stock_count_v51(uuid,uuid,uuid,uuid) FROM PUBLIC,anon,authenticated,service_role,vault_macro02_worker;
GRANT EXECUTE ON FUNCTION public.vault_macro02_read_stock_count_v51(uuid,uuid,uuid,uuid) TO authenticated;
DO $$ DECLARE f regprocedure; BEGIN
 IF current_user<>'postgres' OR has_schema_privilege('vault_macro02_worker','vault_macro02_private','CREATE') THEN RAISE EXCEPTION 'M02_V51_ACL'; END IF;
 FOREACH f IN ARRAY ARRAY['public.vault_macro02_read_stock_count_v51(uuid,uuid,uuid,uuid)'::regprocedure,'vault_macro02_private.read_stock_count_v51(uuid,uuid,uuid,uuid)'::regprocedure] LOOP
  IF NOT has_function_privilege('authenticated',f,'EXECUTE') OR has_function_privilege('anon',f,'EXECUTE') OR has_function_privilege('service_role',f,'EXECUTE') THEN RAISE EXCEPTION 'M02_V51_ACL'; END IF;
 END LOOP;
 IF (SELECT proowner FROM pg_proc WHERE oid='vault_macro02_private.read_stock_count_v51(uuid,uuid,uuid,uuid)'::regprocedure)<>'vault_macro02_worker'::regrole THEN RAISE EXCEPTION 'M02_V51_OWNER'; END IF;
END $$;
COMMIT;
