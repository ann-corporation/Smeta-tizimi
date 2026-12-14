-- Qabul 20270212004905 (egasi 2026-12-14 ruxsati). Faqat o'qish; BEGIN..ROLLBACK. psql -v ON_ERROR_STOP=1 -f ...
begin;
do $$
declare r text; p text[];
begin
  p := public.t2_role_permissions_v2('pto');
  if p && array['financial.read', 'financial.write', 'accounting.read', 'accounting.write'] then raise exception 'ROL_MOLIYA: pto da financial/accounting qolgan'; end if;
  if not (array['f2.approve', 'smeta.write', 'narx.read', 'narx.write', 'document.write'] <@ p) then raise exception 'ROL_MOLIYA: pto ning boshqa huquqlari o''zgargan'; end if;
  if 'narx.read' = any (public.t2_role_permissions_v2('kuzatuvchi')) then raise exception 'ROL_MOLIYA: kuzatuvchi da narx.read qolgan'; end if;
  if not (array['company.read', 'project.read', 'object.read', 'document.read', 'f2.read', 'smeta.read', 'fakt.read'] <@ public.t2_role_permissions_v2('kuzatuvchi')) then raise exception 'ROL_MOLIYA: kuzatuvchi boshqa huquqlari o''zgargan'; end if;
  if not ('financial.read' = any (public.t2_role_permissions_v2('rahbar'))) or not ('accounting.read' = any (public.t2_role_permissions_v2('rahbar'))) then raise exception 'ROL_MOLIYA: rahbar financial.read yo''qolgan'; end if;
  if not (array['financial.read', 'financial.write', 'accounting.read', 'accounting.write'] <@ public.t2_role_permissions_v2('bugalter')) then raise exception 'ROL_MOLIYA: bugalter moliya huquqi yo''qolgan'; end if;
  if not (public.t2_permission_catalog_v2() <@ public.t2_role_permissions_v2('boss')) then raise exception 'ROL_MOLIYA: boss butun katalog emas'; end if;
  -- prodda mavjud a'zolar: faol pto/kuzatuvchi va ularning qo'shimcha ruxsatlari (hisobot)
  raise notice 'faol pto/kuzatuvchi a''zolar: %, qo''shimcha ruxsat qatorlari (shu rollar): %',
    (select count(*) from public.t2_azolik where holat = 'faol' and rol in ('pto', 'kuzatuvchi')),
    (select count(*) from public.t2_azolik_ruxsat_qoshimcha q join public.t2_azolik z on z.id = q.azolik_id where z.holat = 'faol' and z.rol in ('pto', 'kuzatuvchi'));
  raise notice 'OK  ROL_MOLIYA: pto financial/accounting yo''q, kuzatuvchi narx.read yo''q, rahbar/bugalter/boss saqlangan';
end $$;
rollback;
