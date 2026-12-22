-- 20270212012600_t2_akt_rekvizit_v1 - IMZOLANGAN AKT REKVIZITLARI (PTO talablari WP-03: F-04, F-05, F-06, H-04; F-16 uchun tuzatish raqami erkin matn).
--
-- MUAMMO: tasdiqlangan akt muzlatilgan. Imzolangan qog'ozdagi akt raqami, imzo sanasi, qog'oz jami (ИТОГО / ВСЕГО) va skan havolasi
-- aktga keyin kiritilmaydi; sana umuman yo'q; qog'oz jami bo'lmasa tizim hisobi bilan solishtirib bo'lmaydi.
--
-- BU MIGRATSIYA (yangi jadval + 2 yangi funksiya; mavjud jadval/ustun/trigger/funksiya O'ZGARMAYDI):
--   1) t2_akt_rekvizit - har aktga BITTA qator: FAQAT metama'lumot (raqam, imzo sanasi, qog'oz ИТОГО va ВСЕГО har biri o'z darajasi bilan,
--      skan havolasi) va HAR QIYMATNING MANBASI. Aktning summasi, qatorlari, holati va raqami (aktdagi ustun) HECH QACHON o'zgarmaydi:
--      bu jadval aktdan alohida, yozuvchi funksiya aktga yozmaydi. Versiya (optimistik qulf), t2_audit_log (oldin/keyin), idempotent operation_id.
--   2) t2_akt_rekvizit_yoz_v1(actor, kompaniya, akt, kutilgan_versiya, maydonlar jsonb, sabab, operation_id) - YOZISH.
--      Faqat TASDIQLANGAN akt. Kalitlar berilgan maydonlargina o'zgaradi; aniq null - maydonni tozalash. Qiymat berilsa MANBASI majburiy
--      (sana kiritilganda manba so'raladi). Mavjud qiymatni almashtirish/tozalash uchun SABAB majburiy (sanani orqaga qo'yish ham). Kelajak sana rad.
--      Qog'oz jami summasi darajasi (ustamasiz | ustamali | qqs_bilan) bilan beriladi. Pul ustida hisob-kitob YO'Q: faqat saqlash.
--      Rad kodlari (jsonb, ok=false): OPERATION_ID_REQUIRED | PARAMS | MAYDON_NOMALUM | AKT_TOPILMADI | AKT_TASDIQLANMAGAN | MANBA_YOQ |
--        DARAJA_YOQ | DARAJA_NOTOGRI | SANA_NOTOGRI | SANA_KELAJAK | QIYMAT_NOTOGRI | SABAB_YOQ | VERSIYA_ZIDDIYAT
--   3) t2_akt_rekvizit_ol_v1(kompaniya, actor, akt) - FAQAT O'QISH: rekvizit + manbalar + tizim jami (mavjud _t2_summa_paket_v1) + import
--      podvalidagi qog'oz jami; har qatorda tizim va qog'oz o'rtasidagi farq. Hech narsa tuzatilmaydi.
-- MUZLATILGAN AKT METAMA'LUMOTINI TAHRIRLASH EGASI QARORINI TALAB QILADI: prodga faqat L0 qo'llaydi. Hech qanday real ma'lumot yozilmaydi.
begin;

create table if not exists public.t2_akt_rekvizit (
  akt_id bigint primary key references public.t2_akt(id) on delete cascade,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint,
  raqam text, raqam_manba text,
  imzo_sana date, sana_manba text,
  qogoz_itogo numeric(20,2), qogoz_itogo_daraja text check (qogoz_itogo_daraja in ('ustamasiz', 'ustamali', 'qqs_bilan')), qogoz_itogo_manba text,
  qogoz_vsego numeric(20,2), qogoz_vsego_daraja text check (qogoz_vsego_daraja in ('ustamasiz', 'ustamali', 'qqs_bilan')), qogoz_vsego_manba text,
  skan_ref text, skan_manba text,
  versiya integer not null default 1,
  yangiladi_actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now()
);
create index if not exists t2_akt_rekvizit_kompaniya_idx on public.t2_akt_rekvizit (kompaniya_id);
alter table public.t2_akt_rekvizit enable row level security;
revoke all on table public.t2_akt_rekvizit from anon, authenticated;
comment on table public.t2_akt_rekvizit is
  'Imzolangan akt rekvizitlari (faqat metama''lumot + har qiymat manbasi). Aktning summasi/qatori/holati bilan bog''liq emas, ularga yozilmaydi. versiya: texnik';

create or replace function public.t2_akt_rekvizit_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_akt_id bigint, p_expected_version integer, p_maydonlar jsonb, p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_prev jsonb; v_res jsonb; v_akt record; v_old public.t2_akt_rekvizit%rowtype; v_bor boolean; v_m jsonb := p_maydonlar;
  v_sabab text := left(nullif(btrim(coalesce(p_sabab, '')), ''), 500);
  v_kalit text; v_ruxsat text[] := array['raqam', 'raqam_manba', 'imzo_sana', 'sana_manba', 'qogoz_itogo', 'qogoz_itogo_daraja', 'qogoz_itogo_manba',
    'qogoz_vsego', 'qogoz_vsego_daraja', 'qogoz_vsego_manba', 'skan_ref', 'skan_manba'];
  n_raqam text; n_raqam_m text; n_sana date; n_sana_m text; n_it numeric; n_it_d text; n_it_m text; n_vs numeric; n_vs_d text; n_vs_m text; n_skan text; n_skan_m text;
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date; v_ozgardi text[] := '{}'::text[]; v_qiymat_almashdi boolean := false;
  v_oldin jsonb; v_keyin jsonb; v_versiya integer;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if p_akt_id is null or v_m is null or jsonb_typeof(v_m) <> 'object' or v_m = '{}'::jsonb then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  for v_kalit in select jsonb_object_keys(v_m) loop
    if not (v_kalit = any (v_ruxsat)) then return jsonb_build_object('ok', false, 'code', 'MAYDON_NOMALUM', 'maydon', v_kalit); end if;
  end loop;

  select a.id, a.holat, a.obyekt_id into v_akt from public.t2_akt a where a.id = p_akt_id and a.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'AKT_TOPILMADI'); end if;
  if v_akt.holat is distinct from 'tasdiqlangan' then return jsonb_build_object('ok', false, 'code', 'AKT_TASDIQLANMAGAN'); end if;

  perform pg_advisory_xact_lock(hashtextextended('akt_rekvizit:' || p_akt_id, 0));
  select * into v_old from public.t2_akt_rekvizit where akt_id = p_akt_id for update;
  v_bor := found;
  if (v_bor and p_expected_version is distinct from v_old.versiya) or (not v_bor and coalesce(p_expected_version, 0) <> 0) then
    return jsonb_build_object('ok', false, 'code', 'VERSIYA_ZIDDIYAT', 'versiya', case when v_bor then v_old.versiya else 0 end, 'kutilgan', p_expected_version);
  end if;

  -- yangi qiymatlar: berilmagan kalit eskisini saqlaydi; aniq null tozalaydi
  begin
    n_raqam := case when v_m ? 'raqam' then left(nullif(btrim(v_m->>'raqam'), ''), 60) else v_old.raqam end;
    n_sana := case when v_m ? 'imzo_sana' then (v_m->>'imzo_sana')::date else v_old.imzo_sana end;
    n_it := case when v_m ? 'qogoz_itogo' then (v_m->>'qogoz_itogo')::numeric else v_old.qogoz_itogo end;
    n_vs := case when v_m ? 'qogoz_vsego' then (v_m->>'qogoz_vsego')::numeric else v_old.qogoz_vsego end;
  exception when others then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI');
  end;
  n_skan := case when v_m ? 'skan_ref' then left(nullif(btrim(v_m->>'skan_ref'), ''), 500) else v_old.skan_ref end;
  n_raqam_m := case when v_m ? 'raqam_manba' then left(nullif(btrim(v_m->>'raqam_manba'), ''), 200) else v_old.raqam_manba end;
  n_sana_m := case when v_m ? 'sana_manba' then left(nullif(btrim(v_m->>'sana_manba'), ''), 200) else v_old.sana_manba end;
  n_it_m := case when v_m ? 'qogoz_itogo_manba' then left(nullif(btrim(v_m->>'qogoz_itogo_manba'), ''), 200) else v_old.qogoz_itogo_manba end;
  n_vs_m := case when v_m ? 'qogoz_vsego_manba' then left(nullif(btrim(v_m->>'qogoz_vsego_manba'), ''), 200) else v_old.qogoz_vsego_manba end;
  n_skan_m := case when v_m ? 'skan_manba' then left(nullif(btrim(v_m->>'skan_manba'), ''), 200) else v_old.skan_manba end;
  n_it_d := case when v_m ? 'qogoz_itogo_daraja' then nullif(btrim(v_m->>'qogoz_itogo_daraja'), '') else v_old.qogoz_itogo_daraja end;
  n_vs_d := case when v_m ? 'qogoz_vsego_daraja' then nullif(btrim(v_m->>'qogoz_vsego_daraja'), '') else v_old.qogoz_vsego_daraja end;

  -- qiymat tozalansa uning manbasi/darajasi ham tozalanadi
  if n_raqam is null then n_raqam_m := null; end if;
  if n_sana is null then n_sana_m := null; end if;
  if n_it is null then n_it_m := null; n_it_d := null; end if;
  if n_vs is null then n_vs_m := null; n_vs_d := null; end if;
  if n_skan is null then n_skan_m := null; end if;

  if n_raqam is not null and n_raqam_m is null then return jsonb_build_object('ok', false, 'code', 'MANBA_YOQ', 'maydon', 'raqam'); end if;
  if n_sana is not null and n_sana_m is null then return jsonb_build_object('ok', false, 'code', 'MANBA_YOQ', 'maydon', 'imzo_sana'); end if;
  if n_it is not null and n_it_m is null then return jsonb_build_object('ok', false, 'code', 'MANBA_YOQ', 'maydon', 'qogoz_itogo'); end if;
  if n_vs is not null and n_vs_m is null then return jsonb_build_object('ok', false, 'code', 'MANBA_YOQ', 'maydon', 'qogoz_vsego'); end if;
  if n_skan is not null and n_skan_m is null then return jsonb_build_object('ok', false, 'code', 'MANBA_YOQ', 'maydon', 'skan_ref'); end if;
  if n_it is not null and n_it_d is null then return jsonb_build_object('ok', false, 'code', 'DARAJA_YOQ', 'maydon', 'qogoz_itogo'); end if;
  if n_vs is not null and n_vs_d is null then return jsonb_build_object('ok', false, 'code', 'DARAJA_YOQ', 'maydon', 'qogoz_vsego'); end if;
  if coalesce(n_it_d not in ('ustamasiz', 'ustamali', 'qqs_bilan'), false) then return jsonb_build_object('ok', false, 'code', 'DARAJA_NOTOGRI', 'maydon', 'qogoz_itogo'); end if;
  if coalesce(n_vs_d not in ('ustamasiz', 'ustamali', 'qqs_bilan'), false) then return jsonb_build_object('ok', false, 'code', 'DARAJA_NOTOGRI', 'maydon', 'qogoz_vsego'); end if;
  if n_sana is not null and n_sana < date '2000-01-01' then return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI'); end if;
  if n_sana is not null and n_sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_KELAJAK'); end if;
  -- qog'ozdagi jami ikki xona aniqlikda yoziladi; yaxlitlab jim saqlanmaydi
  if (n_it is not null and (n_it <> round(n_it, 2) or abs(n_it) >= 1e15)) or (n_vs is not null and (n_vs <> round(n_vs, 2) or abs(n_vs) >= 1e15)) then
    return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI');
  end if;

  if n_raqam is distinct from v_old.raqam then v_ozgardi := array_append(v_ozgardi, 'raqam'::text); end if;
  if n_sana is distinct from v_old.imzo_sana then v_ozgardi := array_append(v_ozgardi, 'imzo_sana'::text); end if;
  if n_it is distinct from v_old.qogoz_itogo or n_it_d is distinct from v_old.qogoz_itogo_daraja then v_ozgardi := array_append(v_ozgardi, 'qogoz_itogo'::text); end if;
  if n_vs is distinct from v_old.qogoz_vsego or n_vs_d is distinct from v_old.qogoz_vsego_daraja then v_ozgardi := array_append(v_ozgardi, 'qogoz_vsego'::text); end if;
  if n_skan is distinct from v_old.skan_ref then v_ozgardi := array_append(v_ozgardi, 'skan_ref'::text); end if;
  -- mavjud qiymat almashsa/tozalansa (sanani orqaga qo'yish ham) - asos (sabab) majburiy
  v_qiymat_almashdi := (v_old.raqam is not null and n_raqam is distinct from v_old.raqam)
    or (v_old.imzo_sana is not null and n_sana is distinct from v_old.imzo_sana)
    or (v_old.qogoz_itogo is not null and (n_it is distinct from v_old.qogoz_itogo or n_it_d is distinct from v_old.qogoz_itogo_daraja))
    or (v_old.qogoz_vsego is not null and (n_vs is distinct from v_old.qogoz_vsego or n_vs_d is distinct from v_old.qogoz_vsego_daraja))
    or (v_old.skan_ref is not null and n_skan is distinct from v_old.skan_ref);
  if v_qiymat_almashdi and v_sabab is null then return jsonb_build_object('ok', false, 'code', 'SABAB_YOQ'); end if;

  v_oldin := case when v_bor then to_jsonb(v_old) - 'yaratildi' - 'yangilandi' else null end;
  if not v_bor then
    insert into public.t2_akt_rekvizit (akt_id, kompaniya_id, obyekt_id, raqam, raqam_manba, imzo_sana, sana_manba, qogoz_itogo, qogoz_itogo_daraja, qogoz_itogo_manba,
      qogoz_vsego, qogoz_vsego_daraja, qogoz_vsego_manba, skan_ref, skan_manba, versiya, yangiladi_actor_id)
    values (p_akt_id, p_kompaniya_id, v_akt.obyekt_id, n_raqam, n_raqam_m, n_sana, n_sana_m, n_it, n_it_d, n_it_m, n_vs, n_vs_d, n_vs_m, n_skan, n_skan_m, 1, p_actor_id);
    v_versiya := 1;
  elsif coalesce(array_length(v_ozgardi, 1), 0) = 0
        and (n_raqam_m, n_sana_m, n_it_m, n_vs_m, n_skan_m) is not distinct from (v_old.raqam_manba, v_old.sana_manba, v_old.qogoz_itogo_manba, v_old.qogoz_vsego_manba, v_old.skan_manba) then
    v_res := jsonb_build_object('ok', true, 'akt_id', p_akt_id, 'versiya', v_old.versiya, 'ozgardi', '[]'::jsonb);   -- hech narsa o'zgarmadi: versiya va audit yo'q
    insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'akt_rekvizit_yoz_v1', v_res);
    return v_res;
  else
    update public.t2_akt_rekvizit set raqam = n_raqam, raqam_manba = n_raqam_m, imzo_sana = n_sana, sana_manba = n_sana_m,
           qogoz_itogo = n_it, qogoz_itogo_daraja = n_it_d, qogoz_itogo_manba = n_it_m, qogoz_vsego = n_vs, qogoz_vsego_daraja = n_vs_d, qogoz_vsego_manba = n_vs_m,
           skan_ref = n_skan, skan_manba = n_skan_m, versiya = versiya + 1, yangiladi_actor_id = p_actor_id, yangilandi = now()
     where akt_id = p_akt_id;
    v_versiya := v_old.versiya + 1;
  end if;

  select to_jsonb(r) - 'yaratildi' - 'yangilandi' into v_keyin from public.t2_akt_rekvizit r where r.akt_id = p_akt_id;
  insert into public.t2_audit_log (kompaniya_id, obyekt_id, kim, amal_turi, modul, tafsilot, oldin, keyin)
  values (p_kompaniya_id, v_akt.obyekt_id, 'actor:' || p_actor_id, 'akt rekvizit', 'akt_rekvizit',
          left('Akt #' || p_akt_id || ' rekvizit: ' || array_to_string(v_ozgardi, ', ') || coalesce(' · sabab: ' || v_sabab, ''), 400),
          v_oldin, v_keyin || jsonb_build_object('sabab', v_sabab));
  v_res := jsonb_build_object('ok', true, 'akt_id', p_akt_id, 'versiya', v_versiya, 'ozgardi', to_jsonb(v_ozgardi));
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'akt_rekvizit_yoz_v1', v_res);
  return v_res;
end $$;

create or replace function public.t2_akt_rekvizit_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_akt_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_akt record; v_r public.t2_akt_rekvizit%rowtype; v_pv record; v_pk jsonb; v_qatorlar jsonb := '[]'::jsonb; v_bor boolean;
  v_tizim jsonb := jsonb_build_object('ustamasiz', null, 'ustamali', null, 'qqs_bilan', null);
begin
  if p_kompaniya_id is null or p_actor_id is null or p_akt_id is null then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  select a.id, a.raqam, a.oy, a.holat, a.obyekt_id into v_akt from public.t2_akt a where a.id = p_akt_id and a.kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'AKT_TOPILMADI'); end if;
  select * into v_r from public.t2_akt_rekvizit where akt_id = p_akt_id and kompaniya_id = p_kompaniya_id;
  v_bor := found;
  -- tizim jami: mavjud paket funksiyasi (hisob qayta yozilmaydi); obyektsiz akt yoki paket yo'q - noma'lum (0 emas)
  if v_akt.obyekt_id is not null then
    select x.paket into v_pk from public._t2_summa_paket_v1(array[v_akt.obyekt_id], 'aktlar', array[p_akt_id]) x limit 1;
    if v_pk is not null then
      v_tizim := jsonb_build_object('ustamasiz', v_pk->'ustamasiz', 'ustamali', v_pk->'ustamali', 'qqs_bilan', v_pk->'qqs_bilan');
    end if;
  end if;
  select p.manba, p.masshtab, p.hujjat_itogo4, p.hujjat_vsego into v_pv from public.t2_akt_podval p where p.akt_id = p_akt_id and p.blok = '' and p.manba = 'import';

  -- qog'oz jami qatorlari: qo'lda kiritilgan (imzolangan qog'oz) va import podvalidagi hujjat jami; har qatorda manba, daraja, tizim jami va farq
  if v_bor and v_r.qogoz_itogo is not null then
    v_qatorlar := v_qatorlar || jsonb_build_array(jsonb_build_object('belgi', 'itogo', 'daraja', v_r.qogoz_itogo_daraja, 'qogoz', v_r.qogoz_itogo, 'manba', v_r.qogoz_itogo_manba,
      'manba_tur', 'qolda', 'tizim', v_tizim->v_r.qogoz_itogo_daraja,
      'farq', case when jsonb_typeof(v_tizim->v_r.qogoz_itogo_daraja) = 'number' then (v_tizim->>v_r.qogoz_itogo_daraja)::numeric - v_r.qogoz_itogo end));
  end if;
  if v_bor and v_r.qogoz_vsego is not null then
    v_qatorlar := v_qatorlar || jsonb_build_array(jsonb_build_object('belgi', 'vsego', 'daraja', v_r.qogoz_vsego_daraja, 'qogoz', v_r.qogoz_vsego, 'manba', v_r.qogoz_vsego_manba,
      'manba_tur', 'qolda', 'tizim', v_tizim->v_r.qogoz_vsego_daraja,
      'farq', case when jsonb_typeof(v_tizim->v_r.qogoz_vsego_daraja) = 'number' then (v_tizim->>v_r.qogoz_vsego_daraja)::numeric - v_r.qogoz_vsego end));
  end if;
  if v_pv.manba = 'import' and coalesce(v_pv.masshtab, 1) = 1 then
    if v_pv.hujjat_itogo4 is not null then
      v_qatorlar := v_qatorlar || jsonb_build_array(jsonb_build_object('belgi', 'itogo', 'daraja', 'ustamali', 'qogoz', v_pv.hujjat_itogo4, 'manba', 'import', 'manba_tur', 'import',
        'tizim', v_tizim->'ustamali', 'farq', case when jsonb_typeof(v_tizim->'ustamali') = 'number' then (v_tizim->>'ustamali')::numeric - v_pv.hujjat_itogo4 end));
    end if;
    if v_pv.hujjat_vsego is not null then
      v_qatorlar := v_qatorlar || jsonb_build_array(jsonb_build_object('belgi', 'vsego', 'daraja', 'qqs_bilan', 'qogoz', v_pv.hujjat_vsego, 'manba', 'import', 'manba_tur', 'import',
        'tizim', v_tizim->'qqs_bilan', 'farq', case when jsonb_typeof(v_tizim->'qqs_bilan') = 'number' then (v_tizim->>'qqs_bilan')::numeric - v_pv.hujjat_vsego end));
    end if;
  end if;

  return jsonb_build_object('ok', true, 'akt_id', p_akt_id, 'akt_raqam', v_akt.raqam, 'akt_holat', v_akt.holat, 'oy', v_akt.oy,
    'rekvizit', case when v_bor then jsonb_build_object('raqam', v_r.raqam, 'raqam_manba', v_r.raqam_manba, 'imzo_sana', v_r.imzo_sana, 'sana_manba', v_r.sana_manba,
        'qogoz_itogo', v_r.qogoz_itogo, 'qogoz_itogo_daraja', v_r.qogoz_itogo_daraja, 'qogoz_itogo_manba', v_r.qogoz_itogo_manba,
        'qogoz_vsego', v_r.qogoz_vsego, 'qogoz_vsego_daraja', v_r.qogoz_vsego_daraja, 'qogoz_vsego_manba', v_r.qogoz_vsego_manba,
        'skan_ref', v_r.skan_ref, 'skan_manba', v_r.skan_manba, 'yangilandi', v_r.yangilandi) end,
    'versiya', case when v_bor then v_r.versiya else 0 end, 'tizim', v_tizim, 'qogoz', v_qatorlar);
end $$;

comment on function public.t2_akt_rekvizit_yoz_v1(bigint, bigint, bigint, integer, jsonb, text, uuid) is
  'Tasdiqlangan aktga FAQAT metama''lumot yozadi (raqam, imzo sanasi, qog''oz jami + daraja, skan, har biri manbasi bilan). Akt summasi/qatori/holati o''zgarmaydi. financial.write; idempotent operation_id; versiya; audit. versiya: texnik';
comment on function public.t2_akt_rekvizit_ol_v1(bigint, bigint, bigint) is
  'Akt rekvizitlari + manbalar + tizim jami bilan qog''oz jami farqi (faqat o''qish; f2.read). versiya: texnik';

revoke all on function public.t2_akt_rekvizit_yoz_v1(bigint, bigint, bigint, integer, jsonb, text, uuid),
  public.t2_akt_rekvizit_ol_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_akt_rekvizit_yoz_v1(bigint, bigint, bigint, integer, jsonb, text, uuid),
  public.t2_akt_rekvizit_ol_v1(bigint, bigint, bigint) to service_role;

commit;
