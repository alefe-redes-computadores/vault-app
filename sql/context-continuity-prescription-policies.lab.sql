-- HOLD: additive extension to the existing M3 P2 policy authority. Do not apply in production before Guardian approval.
begin;
alter table public.notification_policies_p2 drop constraint if exists notification_policies_p2_event_kind_check;
alter table public.notification_policies_p2 add constraint notification_policies_p2_event_kind_check check(event_kind in ('consulta','cirurgia','exame','retirada','compra','retorno','checkin','receita'));
alter table public.notification_policies_p2 drop constraint if exists notification_policies_p2_offsets;
alter table public.notification_policies_p2 add constraint notification_policies_p2_offsets check(offsets is null or (cardinality(offsets)<=4 and array_position(offsets,null) is null and offsets <@ array[21600,10080,2880,1440,180,60,30,15,0]::integer[]));
commit;
