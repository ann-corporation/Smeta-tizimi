-- Q2-S7-TOLOV-ZANJIR-20261205 — Quruvchi S7 «to'lov zanjiri» platforma qatlami (FAQAT O'QISH RPC + 4 nullable ustun).
-- QO'LLANMAYDI — egasi tasdiqlaydi (DB 498/500 MB).
--
-- Nima qo'shiladi:
--   1. t2_shartnoma.retention_foiz numeric, retention_muddat integer (oy) — NULL = noma'lum (0 default YO'Q).
--   2. t2_tolov.akt_id -> t2_akt, t2_tolov.sub_akt_id -> t2_sub_akt (nullable FK; ikkalasi birga emas; tenant trigger).
--   3. t2_tolov_zanjir_v1      — buyurtmachi -> GC (F2 akt -> F3 sotuv -> to'lov) va GC -> sub (sub akt -> to'lov) zanjiri.
--   4. t2_retention_holat_v1   — shartnoma bo'yicha ushlab qolish (retention) holati.
--   5. t2_avans_zachet_v1      — avans va uning bajarilgan ish bilan zachoti (o'qish).
--   Hammasi service_role only (shlyuz). Yozuvchi RPC YO'Q — akt_id/sub_akt_id va retention ni to'ldirish alohida PR (egasi qarori).
--
-- Mavjud (qayta ishlatildi, qayta hisoblanmadi):
--   * t2_qarz_svod_v1         — shartnoma summasi, F3 sotuv, to'langan, qarz, f2_nakrutkasiz (debitor/kreditor yo'nalishi).
--   * t2_sub_akt_royxat_v1    — GC ga kelgan sub aktlar va jami_qqs_siz (narxsiz bo'lsa NULL).
--   * _t2_f2_ustamali         — F2 aktlar to'plami ustamasiz/ustamali (yadro _t2_summa_paket_v1 orqali).
--   * t2_forma3_akt           — F2 akt <-> F3 (sotuv) bog'i (yangi bog' jadvali yo'q).
--   * t2_actor_kompaniya_azo_tekshir + t2_require_permission_v2('financial.read').
--   Chegarada (bu PR da emas): sub ESF -> #858; sub -> ishchi to'lov -> #862.
--
-- Pul qoidasi: to'lov va F3 sotuv summalari QQS BILAN (jadvalda shunday saqlanadi) — kalit nomida `_qqs_bilan`;
--   F2 akt ustamasiz/ustamali va sub akt — QQS SIZ. Darajalar aralashtirilmaydi; QQS ajratish formulasi yozilmadi.
--   NULL = noma'lum: yozuv yo'q bo'lsa to'langan/F3 NULL (svoddagi coalesce 0 ustidan, #885 qoidasi bilan bir xil).
-- Hajm: 4 ustun (NULL, metadata-only), 2 qisman indeks (bo'sh, ~16 KB), 0 jadval. versiya: t2_qator o'qilmaydi.
begin;

-- 1. Retention ustunlari (t2_shartnoma)
alter table public.t2_shartnoma add column if not exists retention_foiz numeric;
alter table public.t2_shartnoma add column if not exists retention_muddat integer;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 't2_shartnoma_retention_foiz_chk' and conrelid = 'public.t2_shartnoma'::regclass) then
    alter table public.t2_shartnoma add constraint t2_shartnoma_retention_foiz_chk
      check (retention_foiz is null or (retention_foiz >= 0 and retention_foiz <= 100));
  end if;
  if not exists (select 1 from pg_constraint where conname = 't2_shartnoma_retention_muddat_chk' and conrelid = 'public.t2_shartnoma'::regclass) then
    alter table public.t2_shartnoma add constraint t2_shartnoma_retention_muddat_chk
      check (retention_muddat is null or (retention_muddat >= 0 and retention_muddat <= 120));
  end if;
end $$;
comment on column public.t2_shartnoma.retention_foiz is 'Ushlab qolish (retention, кафолат ушлаб қолиш) foizi 0..100. NULL = noma''lum (shartnomada aniqlanmagan), 0 = ushlanmaydi.';
comment on column public.t2_shartnoma.retention_muddat is 'Ushlab qolingan summani qaytarish muddati, OY (oxirgi akt/F3 sanasidan). NULL = noma''lum.';

-- 2. To'lovni aktga bog'lash (t2_tolov)
alter table public.t2_tolov add column if not exists akt_id bigint references public.t2_akt(id);
alter table public.t2_tolov add column if not exists sub_akt_id bigint references public.t2_sub_akt(id);
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 't2_tolov_akt_bitta_chk' and conrelid = 'public.t2_tolov'::regclass) then
    alter table public.t2_tolov add constraint t2_tolov_akt_bitta_chk check (num_nonnulls(akt_id, sub_akt_id) <= 1);
  end if;
end $$;
create index if not exists t2_tolov_akt_idx on public.t2_tolov (akt_id) where akt_id is not null;
create index if not exists t2_tolov_sub_akt_idx on public.t2_tolov (sub_akt_id) where sub_akt_id is not null;
comment on column public.t2_tolov.akt_id is 'Buyurtmachi to''lovi qaysi F2 aktga (t2_akt) tegishli. NULL = aktga bog''lanmagan (shartnoma darajasida).';
comment on column public.t2_tolov.sub_akt_id is 'GC ning subpudratchiga to''lovi qaysi sub aktga (t2_sub_akt) tegishli. NULL = bog''lanmagan.';

-- Tenant qo'riqchisi: akt shu kompaniyaniki va shu shartnomaniki; sub akt shu GC niki. Faqat o'qiydi.
create or replace function public._t2_tolov_akt_bog_trg() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_k bigint; v_sh bigint; v_holat text;
begin
  if new.akt_id is not null then
    select coalesce(a.kompaniya_id, o.kompaniya_id), a.shartnoma_id, a.holat into v_k, v_sh, v_holat
      from public.t2_akt a left join public.t2_obyekt o on o.id = a.obyekt_id where a.id = new.akt_id;
    if v_k is distinct from new.kompaniya_id then
      raise exception 'TOLOV_AKT_TENANT: akt % boshqa kompaniyaniki', new.akt_id using errcode = '23514';
    end if;
    if v_sh is not null and v_sh <> new.shartnoma_id then
      raise exception 'TOLOV_AKT_SHARTNOMA: akt % boshqa shartnomaga tegishli', new.akt_id using errcode = '23514';
    end if;
    if v_holat = 'bekor' then
      raise exception 'TOLOV_AKT_BEKOR: akt % bekor qilingan', new.akt_id using errcode = '23514';
    end if;
  end if;
  if new.sub_akt_id is not null then
    select s.kompaniya_id, s.holat into v_k, v_holat from public.t2_sub_akt s where s.id = new.sub_akt_id;
    if v_k is distinct from new.kompaniya_id then
      raise exception 'TOLOV_SUB_AKT_TENANT: sub akt % boshqa bosh pudratchiniki', new.sub_akt_id using errcode = '23514';
    end if;
    if v_holat = 'bekor' then
      raise exception 'TOLOV_SUB_AKT_BEKOR: sub akt % bekor qilingan', new.sub_akt_id using errcode = '23514';
    end if;
  end if;
  return new;
end $$;
drop trigger if exists trg_t2_tolov_akt_bog on public.t2_tolov;
create trigger trg_t2_tolov_akt_bog before insert or update of akt_id, sub_akt_id, kompaniya_id, shartnoma_id on public.t2_tolov
  for each row when (new.akt_id is not null or new.sub_akt_id is not null) execute function public._t2_tolov_akt_bog_trg();

-- 3. Ichki: svod (t2_qarz_svod_v1) -> filtr + NULL qoidasi (yozuv yo'q -> NULL).
create or replace function public._t2_tolov_zanjir_svod_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_shartnoma_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  v := public.t2_qarz_svod_v1(p_kompaniya_id, p_actor_id);
  select coalesce(jsonb_agg((q || jsonb_build_object(
           'tolov_soni', c.tolov_soni, 'f3_soni', c.f3_soni,
           'tolangan_qqs_bilan', case when c.tolov_soni = 0 then null else q->'tolangan' end,
           'f3_sotuv_qqs_bilan', case when q->>'yonalish' <> 'debitor' or c.f3_soni = 0 then null else q->'f3_sotuv' end,
           'qarz_qqs_bilan', q->'qarz',
           'shartnoma_summa_qqs_bilan', q->'shartnoma_summa',
           'f2_ustamasiz', q->'f2_nakrutkasiz'))
           - array['tolangan', 'f3_sotuv', 'qarz', 'shartnoma_summa', 'f2_nakrutkasiz']
           order by q->>'yonalish', q->>'raqam', (q->>'shartnoma_id')::bigint), '[]'::jsonb)
    into v
    from jsonb_array_elements(coalesce(v->'qatorlar', '[]'::jsonb)) q
    cross join lateral (
      select (select count(*) from public.t2_tolov t
               where t.shartnoma_id = (q->>'shartnoma_id')::bigint and t.kompaniya_id = p_kompaniya_id and t.holat <> 'bekor') as tolov_soni,
             (select count(*) from public.t2_forma3 f
               where f.shartnoma_id = (q->>'shartnoma_id')::bigint and f.kompaniya_id = p_kompaniya_id
                 and f.manba = 'sotuv' and f.holat <> 'bekor' and f.sotuv_summa is not null) as f3_soni) c
   where (p_shartnoma_id is null or (q->>'shartnoma_id')::bigint = p_shartnoma_id)
     and (p_obyekt_id is null or exists (select 1 from jsonb_array_elements(coalesce(q->'obyektlar', '[]'::jsonb)) o
                                          where (o->>'id')::bigint = p_obyekt_id));
  return v;
end $$;
comment on function public._t2_tolov_zanjir_svod_v1(bigint, bigint, bigint, bigint) is 'versiya: texnik - t2_qator o''qilmaydi; t2_qarz_svod_v1 natijasi ustida filtr.';

-- 4. Ichki: GC ga kelgan sub aktlar (t2_sub_akt_royxat_v1) + shartnoma + aktga bog'langan to'lov.
create or replace function public._t2_tolov_zanjir_sub_aktlar_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint, p_shartnoma_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v jsonb;
begin
  v := public.t2_sub_akt_royxat_v1(p_actor_id, p_kompaniya_id, 'kelgan');
  select coalesce(jsonb_agg(e || jsonb_build_object('shartnoma_id', j.sh, 'tolov_soni', tl.soni, 'tolangan_aktga_qqs_bilan', tl.summa)
           order by (e->>'id')::bigint desc), '[]'::jsonb)
    into v
    from jsonb_array_elements(coalesce(v->'aktlar', '[]'::jsonb)) e
    cross join lateral (
      select case when count(distinct t.shartnoma_id) = 1 and bool_and(t.shartnoma_id is not null) then max(t.shartnoma_id) end as sh
        from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id
       where l.sub_akt_id = (e->>'id')::bigint) j
    cross join lateral (
      select count(*) as soni, sum(case when x.tur = 'qaytarim' then -x.summa else x.summa end) as summa
        from public.t2_tolov x
       where x.sub_akt_id = (e->>'id')::bigint and x.kompaniya_id = p_kompaniya_id and x.holat <> 'bekor') tl
   where (p_obyekt_id is null or (e->>'obyekt_id')::bigint = p_obyekt_id)
     and (p_shartnoma_id is null or j.sh = p_shartnoma_id);
  return v;
end $$;
comment on function public._t2_tolov_zanjir_sub_aktlar_v1(bigint, bigint, bigint, bigint) is 'versiya: tarix - qator o''qimaydi (sub akt qatorlari t2_sub_akt_qator).';

-- 5. Ichki: retention hisobi. Baza: debitor -> F3 sotuv (QQS bilan); kreditor -> qabul qilingan sub aktlar (QQS siz).
create or replace function public._t2_retention_hisob_v1(p_kompaniya_id bigint, p_svod jsonb, p_sub jsonb)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(r.j order by r.yonalish, r.raqam, r.id), '[]'::jsonb)
    from (
      select s.id, s.raqam, q->>'yonalish' as yonalish, jsonb_build_object(
        'shartnoma_id', s.id, 'raqam', s.raqam, 'yonalish', q->>'yonalish',
        'retention_foiz', s.retention_foiz, 'retention_muddat_oy', s.retention_muddat,
        'baza', b.baza, 'baza_daraja', b.daraja,
        'ushlangan_hisob', case when s.retention_foiz is not null and b.baza is not null then b.baza * s.retention_foiz / 100 end,
        'oxirgi_sana', b.oxirgi,
        'qaytarish_sanasi', case when s.retention_muddat is not null and b.oxirgi is not null
                                 then (b.oxirgi + make_interval(months => s.retention_muddat))::date end,
        'holat', case when s.retention_foiz is null then 'nomalum'
                      when s.retention_foiz = 0 then 'yoq'
                      when b.baza is null then 'baza_nomalum'
                      when s.retention_muddat is null or b.oxirgi is null then 'ushlanmoqda'
                      when (b.oxirgi + make_interval(months => s.retention_muddat))::date <= current_date then 'qaytarish_vaqti'
                      else 'ushlanmoqda' end) as j
        from jsonb_array_elements(coalesce(p_svod, '[]'::jsonb)) q
        join public.t2_shartnoma s on s.id = (q->>'shartnoma_id')::bigint and s.kompaniya_id = p_kompaniya_id
        cross join lateral (
          select case when q->>'yonalish' = 'debitor' then (q->>'f3_sotuv_qqs_bilan')::numeric else k.jami end as baza,
                 case when q->>'yonalish' = 'debitor' then 'f3_sotuv_qqs_bilan' else 'sub_akt_qabul_qqs_siz' end as daraja,
                 case when q->>'yonalish' = 'debitor'
                      then (select max(f.sotuv_sana) from public.t2_forma3 f
                             where f.shartnoma_id = s.id and f.kompaniya_id = p_kompaniya_id and f.manba = 'sotuv' and f.holat <> 'bekor')
                      else k.oxirgi end as oxirgi
            from (select case when count(*) > 0 and count(*) filter (where e->'jami_qqs_siz' is null or jsonb_typeof(e->'jami_qqs_siz') <> 'number') = 0
                              then sum((e->>'jami_qqs_siz')::numeric) end as jami,
                         max((e->>'oy')::date) as oxirgi
                    from jsonb_array_elements(coalesce(p_sub, '[]'::jsonb)) e
                   where (e->>'shartnoma_id')::bigint = s.id and e->>'holat' = 'qabul') k) b
    ) r
$$;

-- 6. Ichki: avans zachoti. Debitor: zachet = min(avans, max(F3 sotuv - avanssiz to'lovlar, 0)) — hammasi QQS bilan.
--    Kreditor: baza (sub akt QQS siz) va to'lov (QQS bilan) bir darajada emas -> zachet_hisob NULL (sabab bilan).
create or replace function public._t2_avans_zachet_hisob_v1(p_kompaniya_id bigint, p_svod jsonb)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(r.j || jsonb_build_object('ochiq_avans_qqs_bilan', (r.j->>'avans_qqs_bilan')::numeric - (r.j->>'zachet_hisob_qqs_bilan')::numeric)
                            order by r.yonalish, r.raqam, r.id), '[]'::jsonb)
    from (
      select (q->>'shartnoma_id')::bigint as id, q->>'raqam' as raqam, q->>'yonalish' as yonalish, jsonb_build_object(
        'shartnoma_id', (q->>'shartnoma_id')::bigint, 'raqam', q->>'raqam', 'yonalish', q->>'yonalish',
        'avans_soni', a.avans_soni, 'avans_qqs_bilan', a.avans, 'oxirgi_avans_sana', a.oxirgi,
        'avanssiz_tolov_qqs_bilan', a.avanssiz,
        'f3_sotuv_qqs_bilan', q->'f3_sotuv_qqs_bilan',
        'zachet_hisob_qqs_bilan', case when q->>'yonalish' = 'debitor' and jsonb_typeof(q->'f3_sotuv_qqs_bilan') = 'number'
            then least(a.avans, greatest((q->>'f3_sotuv_qqs_bilan')::numeric - coalesce(a.avanssiz, 0), 0)) end,
        'zachet_sabab', case when q->>'yonalish' <> 'debitor' then 'KREDITOR_DARAJA_MOS_EMAS'
                             when jsonb_typeof(q->'f3_sotuv_qqs_bilan') <> 'number' then 'F3_YOQ' end,
        'aktga_bogliq_avans', a.bogliq) as j
        from jsonb_array_elements(coalesce(p_svod, '[]'::jsonb)) q
        cross join lateral (
          select count(*) filter (where t.tur = 'avans') as avans_soni,
                 sum(t.summa) filter (where t.tur = 'avans') as avans,
                 max(t.sana) filter (where t.tur = 'avans') as oxirgi,
                 sum(case when t.tur = 'qaytarim' then -t.summa else t.summa end) filter (where t.tur <> 'avans') as avanssiz,
                 jsonb_agg(jsonb_build_object('tolov_id', t.id, 'sana', t.sana, 'summa_qqs_bilan', t.summa, 'akt_id', t.akt_id, 'sub_akt_id', t.sub_akt_id)
                           order by t.sana, t.id) filter (where t.tur = 'avans' and (t.akt_id is not null or t.sub_akt_id is not null)) as bogliq
            from public.t2_tolov t
           where t.shartnoma_id = (q->>'shartnoma_id')::bigint and t.kompaniya_id = p_kompaniya_id and t.holat <> 'bekor') a
       where a.avans_soni > 0
    ) r
$$;

-- 7. Ommaviy: retention holati
create or replace function public.t2_retention_holat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_shartnoma_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_svod jsonb; v_sub jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  if p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_SCOPE_MISMATCH');
  end if;
  v_svod := public._t2_tolov_zanjir_svod_v1(p_kompaniya_id, p_actor_id, null, p_shartnoma_id);
  v_sub := public._t2_tolov_zanjir_sub_aktlar_v1(p_kompaniya_id, p_actor_id, null, p_shartnoma_id);
  return jsonb_build_object('ok', true, 'generated_at', now(), 'qatorlar', public._t2_retention_hisob_v1(p_kompaniya_id, v_svod, v_sub));
end $$;

-- 8. Ommaviy: avans zachoti
create or replace function public.t2_avans_zachet_v1(p_kompaniya_id bigint, p_actor_id bigint, p_shartnoma_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_svod jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  if p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_SCOPE_MISMATCH');
  end if;
  v_svod := public._t2_tolov_zanjir_svod_v1(p_kompaniya_id, p_actor_id, null, p_shartnoma_id);
  return jsonb_build_object('ok', true, 'generated_at', now(), 'qatorlar', public._t2_avans_zachet_hisob_v1(p_kompaniya_id, v_svod));
end $$;

-- 9. Ommaviy: to'lov zanjiri (buyurtmachi -> GC -> sub)
create or replace function public.t2_tolov_zanjir_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null, p_shartnoma_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_svod jsonb; v_sub jsonb; v_ret jsonb; v_av jsonb; v_yuqori jsonb; v_quyi jsonb; v_shsiz jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt where id = p_obyekt_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'OBYEKT_SCOPE_MISMATCH');
  end if;
  if p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_SCOPE_MISMATCH');
  end if;

  v_svod := public._t2_tolov_zanjir_svod_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_shartnoma_id);
  v_sub := public._t2_tolov_zanjir_sub_aktlar_v1(p_kompaniya_id, p_actor_id, p_obyekt_id, p_shartnoma_id);
  v_ret := public._t2_retention_hisob_v1(p_kompaniya_id, v_svod, v_sub);
  v_av := public._t2_avans_zachet_hisob_v1(p_kompaniya_id, v_svod);

  -- Yuqori zanjir: buyurtmachi -> GC (asosiy shartnoma). Akt -> F3 (t2_forma3_akt) -> aktga bog'langan to'lov.
  select coalesce(jsonb_agg(q || jsonb_build_object(
           'aktlar', coalesce(ak.aktlar, '[]'::jsonb),
           'ustama', case when ak.ids is null then null else
                       (select jsonb_build_object('ustamasiz', u->'pryamye', 'ustamali', u->'ustamali',
                                                  'kategoriyasiz', u->'katsiz', 'narxsiz_qator', u->'narxsiz_qator')
                          from public._t2_f2_ustamali(p_kompaniya_id, (q->>'shartnoma_id')::bigint, ak.ids) u) end,
           'aktga_bogsiz_tolov_soni', bs.soni,
           'aktga_bogsiz_tolov_qqs_bilan', bs.summa,
           'retention', (select r from jsonb_array_elements(v_ret) r where r->>'shartnoma_id' = q->>'shartnoma_id'),
           'avans', (select r from jsonb_array_elements(v_av) r where r->>'shartnoma_id' = q->>'shartnoma_id'))
           order by q->>'raqam', (q->>'shartnoma_id')::bigint), '[]'::jsonb)
    into v_yuqori
    from jsonb_array_elements(v_svod) q
    cross join lateral (
      select jsonb_agg(jsonb_build_object(
               'akt_id', a.id, 'raqam', a.raqam, 'oy', a.oy, 'sana', a.sana, 'obyekt_id', a.obyekt_id,
               'f2_ustamasiz', a.hujjat_jami,
               'forma3', (select jsonb_agg(jsonb_build_object('id', f.id, 'raqam', f.raqam, 'manba', f.manba, 'holat', f.holat,
                                                              'sotuv_qqs_bilan', f.sotuv_summa, 'sotuv_sana', f.sotuv_sana, 'esf_holat', f.esf_holat)
                                           order by f.id)
                            from public.t2_forma3_akt fa join public.t2_forma3 f on f.id = fa.forma3_id
                           where fa.akt_id = a.id and f.holat <> 'bekor' and f.kompaniya_id = p_kompaniya_id),
               'tolov_soni', tl.soni, 'tolangan_aktga_qqs_bilan', tl.summa) order by a.oy, a.id) as aktlar,
             array_agg(a.id order by a.id) as ids
        from public.t2_akt a
        cross join lateral (
          select count(*) as soni, sum(case when t.tur = 'qaytarim' then -t.summa else t.summa end) as summa
            from public.t2_tolov t where t.akt_id = a.id and t.kompaniya_id = p_kompaniya_id and t.holat <> 'bekor') tl
       where a.tur = 'f2' and a.holat = 'tasdiqlangan'
         and (a.kompaniya_id = p_kompaniya_id or a.kompaniya_id is null)
         and (p_obyekt_id is null or a.obyekt_id = p_obyekt_id)
         -- shartnomani aniqlash t2_qarz_svod_v1 dagi bilan AYNAN bir xil (akt bir marta sanaladi)
         and coalesce(a.shartnoma_id, (select b.shartnoma_id from public.t2_shartnoma_bog b
                                        where b.obyekt_id = a.obyekt_id and b.holat = 'faol'
                                        order by b.shartnoma_id limit 1)) = (q->>'shartnoma_id')::bigint) ak
    cross join lateral (
      select count(*) as soni, sum(case when t.tur = 'qaytarim' then -t.summa else t.summa end) as summa
        from public.t2_tolov t
       where t.shartnoma_id = (q->>'shartnoma_id')::bigint and t.kompaniya_id = p_kompaniya_id and t.holat <> 'bekor' and t.akt_id is null) bs
   where q->>'yonalish' = 'debitor';

  -- Quyi zanjir: GC -> sub (kreditor shartnoma). Sub akt -> aktga bog'langan to'lov.
  select coalesce(jsonb_agg(q || jsonb_build_object(
           'sub_aktlar', (select coalesce(jsonb_agg(e order by (e->>'id')::bigint desc), '[]'::jsonb)
                            from jsonb_array_elements(v_sub) e where e->>'shartnoma_id' = q->>'shartnoma_id'),
           'aktga_bogsiz_tolov_soni', bs.soni,
           'aktga_bogsiz_tolov_qqs_bilan', bs.summa,
           'retention', (select r from jsonb_array_elements(v_ret) r where r->>'shartnoma_id' = q->>'shartnoma_id'),
           'avans', (select r from jsonb_array_elements(v_av) r where r->>'shartnoma_id' = q->>'shartnoma_id'))
           order by q->>'raqam', (q->>'shartnoma_id')::bigint), '[]'::jsonb)
    into v_quyi
    from jsonb_array_elements(v_svod) q
    cross join lateral (
      select count(*) as soni, sum(case when t.tur = 'qaytarim' then -t.summa else t.summa end) as summa
        from public.t2_tolov t
       where t.shartnoma_id = (q->>'shartnoma_id')::bigint and t.kompaniya_id = p_kompaniya_id and t.holat <> 'bekor' and t.sub_akt_id is null) bs
   where q->>'yonalish' = 'kreditor';

  select coalesce(jsonb_agg(e order by (e->>'id')::bigint desc), '[]'::jsonb) into v_shsiz
    from jsonb_array_elements(v_sub) e where e->'shartnoma_id' is null or jsonb_typeof(e->'shartnoma_id') = 'null';

  return jsonb_build_object(
    'ok', true, 'generated_at', now(),
    'filtr', jsonb_build_object('obyekt_id', p_obyekt_id, 'shartnoma_id', p_shartnoma_id),
    'yuqori', v_yuqori,
    'quyi', v_quyi,
    'shartnomasiz_sub_aktlar', v_shsiz,
    'sub_akt_chegara', 200,
    'platforma_kutilmoqda', jsonb_build_array(
      jsonb_build_object('kalit', 'sub_esf', 'pr', 858, 'izoh', 'sub -> GC ESF holati (#858 bilan)'),
      jsonb_build_object('kalit', 'sub_ishchi_tolov', 'pr', 862, 'izoh', 'sub -> ishchi to''lovi (#862)')),
    'qoida', jsonb_build_object(
      'qqs_bilan', 'to''lov, F3 sotuv, shartnoma summasi, qarz (kalitda _qqs_bilan)',
      'qqs_siz', 'F2 akt ustamasiz/ustamali, sub akt jami_qqs_siz',
      'null', 'NULL = noma''lum yoki yozuv yo''q; 0 emas'));
end $$;

comment on function public.t2_tolov_zanjir_v1(bigint, bigint, bigint, bigint) is 'versiya: tarix - t2_qator o''qilmaydi (F2 akt sarlavhasi, F3, to''lov). S7 to''lov zanjiri, faqat o''qish.';
comment on function public.t2_retention_holat_v1(bigint, bigint, bigint) is 'versiya: texnik - t2_qator o''qilmaydi. Retention holati, faqat o''qish.';
comment on function public.t2_avans_zachet_v1(bigint, bigint, bigint) is 'versiya: texnik - t2_qator o''qilmaydi. Avans zachoti, faqat o''qish.';

-- 10. Ruxsatlar: faqat service_role (shlyuz)
revoke all on function public._t2_tolov_akt_bog_trg() from public, anon, authenticated;
revoke all on function public._t2_tolov_zanjir_svod_v1(bigint, bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_tolov_zanjir_sub_aktlar_v1(bigint, bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_retention_hisob_v1(bigint, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public._t2_avans_zachet_hisob_v1(bigint, jsonb) from public, anon, authenticated;
revoke all on function public.t2_retention_holat_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_avans_zachet_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_tolov_zanjir_v1(bigint, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_retention_holat_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_avans_zachet_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_tolov_zanjir_v1(bigint, bigint, bigint, bigint) to service_role;

commit;
