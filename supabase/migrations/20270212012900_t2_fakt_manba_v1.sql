-- 20270212012900 - FAKT MANBASI va PRORAB TASDIG'I (WP-15: D-01, D-02, D-04 tayanchi, D-05, A-15).
-- Muammo: fakt qatori qayerdan kelgani (o'lchov / kelishilgan / jurnaldan / import) yozilmaydi; rahbar o'lchanmagan ulushni ko'rmaydi;
-- ishning bajarilgan kuni va tizimga kiritilgan vaqti aralashadi; ijro hujjati prorab tasdig'isiz chiqadi.
-- Yechim: har fakt qatori (t2_akt_qator: akt_id + qator_id) uchun BITTA ingichka yozuv (jadval t2_fakt_manba). Mavjud fakt yo'li (t2_fakt_yoz_v2)
-- O'ZGARMAYDI: avval fakt yoziladi, keyin shu yozuv qo'shiladi. Yozuvi yo'q fakt qatori = manbasi NOMA'LUM (0 emas, o'lchangan deb ham sanalmaydi).
-- Pul YO'Q: faqat hajm qatorlari soni. Foto biriktirish mavjud t2_foto_dalil (manba_turi='fakt') orqali; bu yerda parallel foto jadvali yo'q.
-- Ish kuni (ish_sana) va kiritilgan vaqt (kiritilgan = server vaqti) alohida saqlanadi.
-- Prorab tasdig'i: fakt.write huquqi bor foydalanuvchi qatorni tasdiqlaydi (kim, qachon, sabab). Tasdiq faktni o'zgartirmaydi.
-- Frontend bu migratsiyasiz ham ishlaydi (bo'lim sababi bilan yashiriladi, ijro eksporti avvalgidek).
-- DB hajmi: ~150 bayt/qator; oyiga ~5 000 fakt qatori = <1 MB. Faqat additiv.
-- versiya: texnik

create table if not exists public.t2_fakt_manba (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  obyekt_id bigint not null references public.t2_obyekt(id),
  akt_id bigint not null references public.t2_akt(id),
  qator_id bigint not null references public.t2_qator(id),
  manba text not null check (manba in ('olchov', 'kelishilgan', 'jurnal', 'import', 'nomalum')),
  kelishdi_kim text check (kelishdi_kim is null or length(btrim(kelishdi_kim)) between 2 and 200),
  ish_sana date,
  kiritilgan timestamptz not null default now(),
  actor_id bigint not null,
  tasdiq_actor_id bigint,
  tasdiq_vaqt timestamptz,
  tasdiq_sabab text check (tasdiq_sabab is null or length(tasdiq_sabab) <= 500),
  operation_id uuid,
  check (manba <> 'kelishilgan' or kelishdi_kim is not null),
  check ((tasdiq_actor_id is null) = (tasdiq_vaqt is null))
);
create unique index if not exists t2_fakt_manba_qator_uq on public.t2_fakt_manba (akt_id, qator_id);
create index if not exists t2_fakt_manba_obyekt_idx on public.t2_fakt_manba (obyekt_id, qator_id);
alter table public.t2_fakt_manba enable row level security;
revoke all on table public.t2_fakt_manba from anon, authenticated;

-- Yozish: fakt hujjatidagi qatorlarga manba belgilanadi. Bor yozuv O'ZGARTIRILMAYDI (qayta yuborish idempotent: 'mavjud' soni ortadi).
create or replace function public.t2_fakt_manba_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_akt_id bigint, p_qator_idlar bigint[],
  p_manba text, p_kelishdi_kim text, p_ish_sana date, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_kim text := nullif(btrim(coalesce(p_kelishdi_kim, '')), ''); v_n int; v_jami int;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_manba is null or p_manba not in ('olchov', 'kelishilgan', 'jurnal', 'import') then
    return jsonb_build_object('ok', false, 'code', 'MANBA_NOTOGRI', 'error', 'Manba: olchov, kelishilgan, jurnal yoki import');
  end if;
  if p_manba = 'kelishilgan' and (v_kim is null or length(v_kim) < 2) then
    return jsonb_build_object('ok', false, 'code', 'KELISHDI_KIM_KERAK', 'error', 'Kelishilgan hajm uchun kim bilan kelishilgani yoziladi');
  end if;
  if v_kim is not null and length(v_kim) > 200 then return jsonb_build_object('ok', false, 'code', 'KELISHDI_KIM_UZUN'); end if;
  if p_qator_idlar is null or coalesce(array_length(p_qator_idlar, 1), 0) = 0 or array_length(p_qator_idlar, 1) > 500 then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_KERAK');
  end if;
  if p_ish_sana is not null and p_ish_sana > (now() at time zone 'Asia/Tashkent')::date + 1 then
    return jsonb_build_object('ok', false, 'code', 'SANA_NOTOGRI', 'error', 'Ish kuni kelajakda bo''lishi mumkin emas');
  end if;
  if not exists (select 1 from public.t2_akt a join public.t2_obyekt o on o.id = a.obyekt_id
                  where a.id = p_akt_id and a.obyekt_id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id and a.tur = 'fakt' and a.holat <> 'bekor') then
    return jsonb_build_object('ok', false, 'code', 'AKT_TOPILMADI', 'error', 'Fakt hujjati topilmadi');
  end if;
  select count(*) into v_jami from (select distinct x from unnest(p_qator_idlar) x) d;
  select count(*) into v_n from public.t2_akt_qator aq where aq.akt_id = p_akt_id and aq.qator_id = any(p_qator_idlar);
  if v_n < v_jami then return jsonb_build_object('ok', false, 'code', 'QATOR_AKTDA_YOQ', 'error', 'Qator shu fakt hujjatida emas'); end if;
  insert into public.t2_fakt_manba (kompaniya_id, obyekt_id, akt_id, qator_id, manba, kelishdi_kim, ish_sana, actor_id, operation_id)
  select p_kompaniya_id, p_obyekt_id, p_akt_id, q, p_manba, case when p_manba = 'kelishilgan' then v_kim else null end, p_ish_sana, p_actor_id, p_operation_id
    from (select distinct x as q from unnest(p_qator_idlar) x) d
  on conflict (akt_id, qator_id) do nothing;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'yozildi', v_n, 'mavjud', v_jami - v_n);
end $$;

-- O'lchanmagan ulush: fakt qatorlari SONI bo'yicha (birliklar har xil - hajmlar qo'shilmaydi). Yozuvsiz qator = nomalum.
create or replace function public.t2_fakt_manba_ulush_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare r record;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.read');
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  select count(*) as jami,
         count(*) filter (where m.manba = 'olchov') as olchov,
         count(*) filter (where m.manba = 'kelishilgan') as kelishilgan,
         count(*) filter (where m.manba = 'jurnal') as jurnal,
         count(*) filter (where m.manba = 'import') as importt,
         count(*) filter (where m.manba is null or m.manba = 'nomalum') as nomalum,
         count(*) filter (where m.tasdiq_vaqt is null) as tasdiqsiz
    into r
    from public.t2_akt_qator aq
    join public.t2_akt a on a.id = aq.akt_id
    left join public.t2_fakt_manba m on m.akt_id = aq.akt_id and m.qator_id = aq.qator_id
   where a.obyekt_id = p_obyekt_id and a.tur = 'fakt' and a.holat <> 'bekor' and aq.hajm is not null and aq.hajm <> 0;
  return jsonb_build_object('ok', true, 'birlik', 'qator', 'jami', r.jami,
    'olchov', r.olchov, 'kelishilgan', r.kelishilgan, 'jurnal', r.jurnal, 'import', r.importt, 'nomalum', r.nomalum,
    'olchanmagan', r.jami - r.olchov,
    'olchanmagan_foiz', case when r.jami = 0 then null else round(100.0 * (r.jami - r.olchov) / r.jami, 1) end,
    'tasdiqsiz', r.tasdiqsiz);
end $$;

-- Ro'yxat: har fakt qatori uchun manba, ikki sana (ish kuni / kiritilgan vaqt), tasdiq. qator_idlar berilmasa - oxirgi 60 qator.
create or replace function public.t2_fakt_manba_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_qator_idlar bigint[], p_limit integer default 60)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim int := least(greatest(coalesce(p_limit, 60), 1), 500); v_qatorlar jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.read');
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  if p_qator_idlar is not null and coalesce(array_length(p_qator_idlar, 1), 0) > 2000 then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_KO_P');
  end if;
  select coalesce(jsonb_agg(x order by x.akt_id desc, x.qator_id), '[]'::jsonb) into v_qatorlar from (
    select aq.id as akt_qator_id, aq.akt_id, aq.qator_id, q.kod, q.nom, q.birlik, aq.hajm,
           coalesce(m.ish_sana::text, nullif(to_jsonb(a)->>'sana', '')) as ish_sana,
           coalesce(m.kiritilgan::text, nullif(coalesce(to_jsonb(a)->>'created_at', to_jsonb(a)->>'yaratildi'), '')) as kiritilgan,
           coalesce(m.manba, 'nomalum') as manba, m.kelishdi_kim, m.tasdiq_vaqt, m.tasdiq_actor_id, (m.id is not null) as yozuv_bor
      from public.t2_akt_qator aq
      join public.t2_akt a on a.id = aq.akt_id
      join public.t2_qator q on q.id = aq.qator_id -- versiya: tarix (fakt eski smeta versiyasidagi qatorga yozilgan bo'lishi mumkin)
      left join public.t2_fakt_manba m on m.akt_id = aq.akt_id and m.qator_id = aq.qator_id
     where a.obyekt_id = p_obyekt_id and a.tur = 'fakt' and a.holat <> 'bekor' and aq.hajm is not null and aq.hajm <> 0
       and (p_qator_idlar is null or aq.qator_id = any(p_qator_idlar))
     order by aq.akt_id desc, aq.qator_id
     limit v_lim
  ) x;
  return jsonb_build_object('ok', true, 'qatorlar', v_qatorlar);
end $$;

-- Prorab tasdig'i: ko'rsatilgan smeta qatorlarining fakt qatorlarini tasdiqlaydi (kim, qachon, sabab). Yozuvi yo'q qatorga 'nomalum' manbali yozuv ochiladi
-- (manba o'ylab topilmaydi). Faktni o'zgartirmaydi. Qayta chaqirish xavfsiz (tasdiqlangan qatorga tegilmaydi).
create or replace function public.t2_fakt_manba_tasdiq_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_qator_idlar bigint[], p_sabab text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n int; v_sabab text := left(nullif(btrim(coalesce(p_sabab, '')), ''), 500);
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'fakt.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_qator_idlar is null or coalesce(array_length(p_qator_idlar, 1), 0) = 0 or array_length(p_qator_idlar, 1) > 2000 then
    return jsonb_build_object('ok', false, 'code', 'QATORLAR_KERAK');
  end if;
  if not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
  end if;
  insert into public.t2_fakt_manba (kompaniya_id, obyekt_id, akt_id, qator_id, manba, actor_id, operation_id)
  select p_kompaniya_id, p_obyekt_id, aq.akt_id, aq.qator_id, 'nomalum', p_actor_id, p_operation_id
    from public.t2_akt_qator aq join public.t2_akt a on a.id = aq.akt_id
   where a.obyekt_id = p_obyekt_id and a.tur = 'fakt' and a.holat <> 'bekor' and aq.hajm is not null and aq.hajm <> 0 and aq.qator_id = any(p_qator_idlar)
  on conflict (akt_id, qator_id) do nothing;
  update public.t2_fakt_manba m set tasdiq_actor_id = p_actor_id, tasdiq_vaqt = now(), tasdiq_sabab = v_sabab
   where m.obyekt_id = p_obyekt_id and m.kompaniya_id = p_kompaniya_id and m.qator_id = any(p_qator_idlar) and m.tasdiq_vaqt is null;
  get diagnostics v_n = row_count;
  return jsonb_build_object('ok', true, 'tasdiqlandi', v_n);
end $$;

revoke all on function public.t2_fakt_manba_yoz_v1(bigint, bigint, bigint, bigint, bigint[], text, text, date, uuid) from public, anon, authenticated;
revoke all on function public.t2_fakt_manba_ulush_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_fakt_manba_royxat_v1(bigint, bigint, bigint, bigint[], integer) from public, anon, authenticated;
revoke all on function public.t2_fakt_manba_tasdiq_v1(bigint, bigint, bigint, bigint[], text, uuid) from public, anon, authenticated;
grant execute on function public.t2_fakt_manba_yoz_v1(bigint, bigint, bigint, bigint, bigint[], text, text, date, uuid) to service_role;
grant execute on function public.t2_fakt_manba_ulush_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_fakt_manba_royxat_v1(bigint, bigint, bigint, bigint[], integer) to service_role;
grant execute on function public.t2_fakt_manba_tasdiq_v1(bigint, bigint, bigint, bigint[], text, uuid) to service_role;

comment on function public.t2_fakt_manba_royxat_v1(bigint, bigint, bigint, bigint[], integer) is
  'Fakt qatorlari: manba, ish kuni va kiritilgan vaqt, tasdiq. versiya: tarix';
