import sys
from pathlib import Path
s=Path(sys.argv[1]).read_text()
i=s.index("CREATE ROLE vault_f2_meal_worker_lab")
a,b=s[:i],s[i:]
a=a.replace('vault_nutrition_f2_review.valid_external(', 'vault_nutrition_f2_review.valid_external_v1(').replace('vault_nutrition_f2_review.external_transition(', 'vault_nutrition_f2_review.external_transition_v1(')
grant="GRANT USAGE ON SCHEMA public,vault_nutrition_f2_review TO vault_f2_meal_worker_lab;"
assert b.count(grant)==1
b=b.replace(grant,grant+"""
GRANT EXECUTE ON FUNCTION vault_nutrition_f2_review.valid_external_v1(uuid,uuid,jsonb),vault_nutrition_f2_review.external_transition_v1(jsonb,jsonb),vault_nutrition_f2_review.pair_json(jsonb),vault_nutrition_f2_review.pair_evidence(jsonb),vault_nutrition_f2_review.pair_digest(jsonb),vault_nutrition_f2_review.valid_pairs(uuid,uuid,jsonb) TO vault_f2_meal_worker_lab;
GRANT EXECUTE ON FUNCTION vault_nutrition_f2_review.valid_archive_pair(uuid,uuid,jsonb,text) TO vault_f2_meal_worker_lab;
""")
anchor=' -- A historical legacy item'
assert b.count(anchor)==1
b=b.replace(anchor," IF vault_nutrition_f2_review.valid_pairs(uid,p_person,p_row) IS DISTINCT FROM true THEN RAISE EXCEPTION 'F2 exact pair conflict' USING ERRCODE='23514';END IF;\n"+anchor)
def exact(old,new):
 global b
 assert b.count(old)==1,old
 b=b.replace(old,new)
exact("OR incoming.nutrition_f2 IS NULL OR (CASE WHEN vault_nutrition_f2_review.has_external(p_row) THEN vault_nutrition_f2_review.valid_external(uid,p_person,p_row) ELSE vault_nutrition_f2_review.recompute(uid,p_person,incoming.items,incoming.nutrition_f2) END) IS DISTINCT FROM true THEN","OR (incoming.nutrition_f2 IS NULL AND NOT (incoming.deleted_at IS NOT NULL AND p_expected IS NOT NULL AND position(' | Revisão de par v2:' in coalesce(p_audit->>'reason',''))>0)) OR (incoming.nutrition_f2 IS NOT NULL AND (CASE WHEN vault_nutrition_f2_review.has_external(p_row) THEN vault_nutrition_f2_review.valid_external(uid,p_person,p_row) ELSE vault_nutrition_f2_review.recompute(uid,p_person,incoming.items,incoming.nutrition_f2) END) IS DISTINCT FROM true) THEN")
exact("new_data:=to_jsonb(incoming)-ARRAY['id','user_id','person_id','created_at','updated_at','deleted_at','revision'];","new_data:=to_jsonb(incoming)-ARRAY['id','user_id','person_id','created_at','updated_at','deleted_at','revision'];IF incoming.nutrition_f2 IS NULL THEN new_data:=new_data-'nutrition_f2';END IF;")
exact("  IF incoming.deleted_at IS NOT NULL THEN IF incoming.deleted_at<>incoming.updated_at OR current_row.nutrition_f2 IS NULL OR old_data IS DISTINCT FROM new_data THEN","  IF position(' | Revisão de par v2:' in aud.reason)>0 AND (incoming.deleted_at IS NULL OR vault_nutrition_f2_review.valid_archive_pair(uid,p_person,to_jsonb(current_row),aud.reason) IS DISTINCT FROM true) THEN RAISE EXCEPTION 'F2 paired archive conflict' USING ERRCODE='23514';END IF;\n  IF incoming.deleted_at IS NOT NULL THEN IF incoming.deleted_at<>incoming.updated_at OR (current_row.nutrition_f2 IS NULL AND position(' | Revisão de par v2:' in aud.reason)=0) OR old_data IS DISTINCT FROM new_data THEN")
Path(sys.argv[2]).write_text(a+Path(sys.argv[3]).read_text()+b)
