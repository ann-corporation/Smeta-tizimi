-- Q2-S7-TOLOV-ZANJIR-20261205 — Quruvchi S7 «to'lov zanjiri» platforma qatlami (FAQAT O'QISH RPC + nullable ustunlar).
-- QO'LLANMAYDI — egasi tasdiqlaydi (DB 498/500 MB).
--
-- Egasi qarorlari (2026-12-05, boss sessiyasi) qo'llandi:
--   R1. Retention HAR AKT bo'yicha; qaytarish SANASI = yakuniy qabul sanasi + kafolat muddati (t2_shartnoma.kafolat_oy).
--       Yakuniy qabul sanasi: t2_shartnoma.yakuniy_qabul_sana, bo'lmasa akt obyektining t2_obyekt.yakuniy_qabul_sana
--       (yakuniy qabul dalolatnomasidan; Nazorat #904 ulaydi, hozir hech kim to'ldirmaydi). NULL -> sana_sabab YAKUNIY_QABUL_SANA_YOQ.
--   R2. Retention bazasi shartnoma parametri: retention_baza in ('f3_qqs','f2_ustamali'). NULL = yo'nalish standarti:
--       buyurtmachi shartnomasi -> 'f3_qqs' (to'lanadigan F-3, QQS bilan), sub shartnomasi -> 'f2_ustamali' (sub akt jami_qqs_siz).
--       Sub uchun 'f3_qqs' tanlansa -> NULL (sub F3/ESF yo'q, #858).
--       + retention_foiz. Oy bilan muddat (retention_muddat) olib tashlandi.
--   R3. Avans zachoti ANIQ, har akt: akt summasi x t2_shartnoma.avans_zachet_foiz (NULL = noma'lum), avans qoldig'i bilan cheklanadi.
--       Hisobiy (jamidan) variant yo'q.
--   R4. NULL = noma'lum hamma joyda.
--
-- Nima qo'shiladi:
--   1. t2_shartnoma: retention_foiz, retention_baza, kafolat_oy (Q2-c bilan umumiy nom), avans_zachet_foiz, yakuniy_qabul_sana;
--      t2_obyekt: yakuniy_qabul_sana.
--   2. t2_tolov.akt_id -> t2_akt, t2_tolov.sub_akt_id -> t2_sub_akt (nullable FK; ikkalasi birga emas; tenant trigger).
--   3. t2_tolov_zanjir_v1    — buyurtmachi -> GC (F2 akt -> F3 -> to'lov) va GC -> sub (sub akt -> to'lov); har aktda retention + zachet.
--   4. t2_retention_holat_v1 — shartnoma va akt bo'yicha retention.
--   5. t2_avans_zachet_v1    — shartnoma va akt bo'yicha avans zachoti.
--   Hammasi service_role only. Yozuvchi RPC YO'Q (ustunlarni to'ldirish — alohida PR).
--
-- Mavjud (qayta ishlatildi, qayta hisoblanmadi):
--   * t2_qarz_svod_v1         — shartnoma summasi, F3 sotuv, to'langan, qarz, f2_nakrutkasiz (debitor/kreditor).
--   * t2_sub_akt_royxat_v1    — GC ga kelgan sub aktlar va jami_qqs_siz (narxsiz -> NULL).
--   * _t2_f2_ustamali         — F2 akt(lar) ustamasiz/ustamali (yadro _t2_summa_paket_v1 orqali).
--   * t2_forma3_akt           — F2 akt <-> F3 (sotuv) bog'i.
--   * t2_actor_kompaniya_azo_tekshir + t2_require_permission_v2('financial.read').
--   Chegarada (bu PR da emas): sub ESF -> #858; sub -> ishchi to'lov -> #862.
--
-- Pul qoidasi: to'lov va F3 sotuv QQS BILAN (kalitda `_qqs_bilan`); F2 akt ustamasiz/ustamali va sub akt QQS SIZ.
--   Darajalar aralashtirilmaydi: avans (QQS bilan) faqat F3 akt summasi (QQS bilan) bilan zachet qilinadi.
--   Akt F3 summasi: aktning yagona faol sotuv F3 si FAQAT shu aktni qamrasa — sotuv_summa; aks holda NULL (ulush formulasi yozilmadi).
-- Hajm: 8 ustun (NULL / fast default, metadata-only), 2 qisman indeks (bo'sh), 0 jadval. versiya: t2_qator o'qilmaydi.
begin;

-- 1. Shartnoma parametrlari (t2_shartnoma)
alter table public.t2_shartnoma add column if not exists retention_foiz numeric;
alter table public.t2_shartnoma add column if not exists retention_baza text;
alter table public.t2_shartnoma add column if not exists kafolat_oy integer;
alter table public.t2_shartnoma add column if not exists avans_zachet_foiz numeric;
alter table public.t2_shartnoma add column if not exists yakuniy_qabul_sana date;
alter table public.t2_obyekt add column if not exists yakuniy_qabul_sana date;
do $$ begin
  if not exists (select 1 from pg_constraint where conname = 't2_shartnoma_retention_foiz_chk' and conrelid = 'public.t2_shartnoma'::regclass) then
    alter table public.t2_shartnoma add constraint t2_shartnoma_retention_foiz_chk
      check (retention_foiz is null or (retention_foiz >= 0 and retention_foiz <= 100));
  end if;
  if not exists (select 1 from pg_constraint where conname = 't2_shartnoma_retention_baza_chk' and conrelid = 'public.t2_shartnoma'::regclass) then
    alter table public.t2_shartnoma add constraint t2_shartnoma_retention_baza_chk check (retention_baza is null or retention_baza in ('f3_qqs', 'f2_ustamali'));
  end if;
  if not exists (select 1 from pg_constraint where conname = 't2_shartnoma_kafolat_oy_chk' and conrelid = 'public.t2_shartnoma'::regclass) then
    alter table public.t2_shartnoma add constraint t2_shartnoma_kafolat_oy_chk check (kafolat_oy is null or (kafolat_oy >= 0 and kafolat_oy <= 240));
  end if;
  if not exists (select 1 from pg_constraint where conname = 't2_shartnoma_avans_zachet_foiz_chk' and conrelid = 'public.t2_shartnoma'::regclass) then
    alter table public.t2_shartnoma add constraint t2_shartnoma_avans_zachet_foiz_chk
      check (avans_zachet_foiz is null or (avans_zachet_foiz >= 0 and avans_zachet_foiz <= 100));
  end if;
end $$;
comment on column public.t2_shartnoma.retention_foiz is 'Ushlab qolish (retention) foizi 0..100, har aktdan. NULL = noma''lum, 0 = ushlanmaydi.';
comment on column public.t2_shartnoma.retention_baza is 'Retention bazasi: f3_qqs (to''lanadigan F-3, QQS bilan) yoki f2_ustamali (F2 ustamali / sub akt, QQS siz). NULL = standart: buyurtmachi shartnomasi f3_qqs, sub shartnomasi f2_ustamali.';
comment on column public.t2_shartnoma.yakuniy_qabul_sana is 'Yakuniy qabul dalolatnomasi sanasi (shartnoma bo''yicha). NULL = noma''lum; bo''lmasa obyekt sanasi olinadi. Retention qaytarish = shu sana + kafolat_oy.';
comment on column public.t2_obyekt.yakuniy_qabul_sana is 'Obyektning yakuniy qabul dalolatnomasi sanasi. NULL = noma''lum.';
comment on column public.t2_shartnoma.kafolat_oy is 'Kafolat muddati, oy. Retention qaytarish sanasi = yakuniy qabul sanasi + kafolat_oy. NULL = noma''lum.';
comment on column public.t2_shartnoma.avans_zachet_foiz is 'Har akt summasidan avans zachoti foizi 0..100 (avans qoldig''i bilan cheklanadi). NULL = noma''lum.';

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

-- 5. Ichki: debitor shartnomalarning tasdiqlangan F2 aktlari -> F3 -> aktga bog'langan to'lov.
--    [{shartnoma_id, ids, aktlar:[{akt_id, ..., f3_qqs, f3_sabab, tolangan_aktga_qqs_bilan}]}]
create or replace function public._t2_tolov_zanjir_aktlar_v1(p_kompaniya_id bigint, p_svod jsonb, p_obyekt_id bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object('shartnoma_id', (q->>'shartnoma_id')::bigint,
                                               'ids', to_jsonb(ak.ids), 'aktlar', coalesce(ak.aktlar, '[]'::jsonb))), '[]'::jsonb)
    from jsonb_array_elements(coalesce(p_svod, '[]'::jsonb)) q
    cross join lateral (
      select jsonb_agg(jsonb_build_object(
               'akt_id', a.id, 'raqam', a.raqam, 'oy', a.oy, 'sana', a.sana, 'obyekt_id', a.obyekt_id,
               'f2_ustamasiz', a.hujjat_jami,
               'forma3', (select jsonb_agg(jsonb_build_object('id', f.id, 'raqam', f.raqam, 'manba', f.manba, 'holat', f.holat,
                                                              'sotuv_qqs_bilan', f.sotuv_summa, 'sotuv_sana', f.sotuv_sana, 'esf_holat', f.esf_holat,
                                                              'akt_soni', (select count(*) from public.t2_forma3_akt x where x.forma3_id = f.id))
                                           order by f.id)
                            from public.t2_forma3_akt fa join public.t2_forma3 f on f.id = fa.forma3_id
                           where fa.akt_id = a.id and f.holat <> 'bekor' and f.kompaniya_id = p_kompaniya_id),
               'f3_qqs', case when f3.soni = 1 and f3.akt_soni = 1 then f3.summa end,
               'f3_sabab', case when f3.soni = 0 then 'F3_YOQ' when f3.soni > 1 then 'F3_BIR_NECHTA'
                                when f3.akt_soni > 1 then 'F3_BIR_NECHTA_AKT' when f3.summa is null then 'F3_SUMMA_YOQ' end,
               'tolov_soni', tl.soni, 'tolangan_aktga_qqs_bilan', tl.summa) order by a.oy, a.id) as aktlar,
             array_agg(a.id order by a.oy, a.id) as ids
        from public.t2_akt a
        cross join lateral (
          select count(*) as soni, max(f.sotuv_summa) as summa,
                 max((select count(*) from public.t2_forma3_akt x where x.forma3_id = f.id)) as akt_soni
            from public.t2_forma3_akt fa join public.t2_forma3 f on f.id = fa.forma3_id
           where fa.akt_id = a.id and f.manba = 'sotuv' and f.holat <> 'bekor' and f.kompaniya_id = p_kompaniya_id) f3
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
   where q->>'yonalish' = 'debitor'
$$;

-- 6. Ichki: har akt bo'yicha retention va avans zachoti (R1-R4). Shartnoma -> aktlar (oy, id tartibida).
create or replace function public._t2_akt_hisob_v1(p_kompaniya_id bigint, p_svod jsonb, p_aktlar jsonb, p_sub jsonb)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  q jsonb; e jsonb; s public.t2_shartnoma; v_out jsonb := '[]'::jsonb; v_akt jsonb;
  v_av_soni bigint; v_av numeric; v_qoldiq numeric; v_yakuniy date; v_qaytarish date; v_sana_sabab text;
  v_baza numeric; v_baza_sabab text; v_daraja text; v_ret numeric; v_ret_holat text;
  v_zb numeric; v_z numeric; v_z_sabab text; v_debitor boolean; v_sh bigint;
  v_ret_jami numeric; v_ret_nomalum int; v_z_jami numeric; v_z_nomalum int; v_rb text; v_q_max date; v_q_nomalum int;
begin
  for q in select x from jsonb_array_elements(coalesce(p_svod, '[]'::jsonb)) x loop
    v_sh := (q->>'shartnoma_id')::bigint;
    select * into s from public.t2_shartnoma where id = v_sh and kompaniya_id = p_kompaniya_id;
    if not found then continue; end if;
    v_debitor := q->>'yonalish' = 'debitor';
    select count(*), sum(t.summa) into v_av_soni, v_av
      from public.t2_tolov t where t.shartnoma_id = v_sh and t.kompaniya_id = p_kompaniya_id and t.holat <> 'bekor' and t.tur = 'avans';
    v_qoldiq := v_av;
    v_rb := coalesce(s.retention_baza, case when v_debitor then 'f3_qqs' else 'f2_ustamali' end);
    v_akt := '[]'::jsonb; v_ret_jami := 0; v_ret_nomalum := 0; v_z_jami := 0; v_z_nomalum := 0; v_q_max := null; v_q_nomalum := 0;

    for e in
      select x from jsonb_array_elements(case when v_debitor
               then coalesce((select y->'aktlar' from jsonb_array_elements(coalesce(p_aktlar, '[]'::jsonb)) y where (y->>'shartnoma_id')::bigint = v_sh limit 1), '[]'::jsonb)
               else coalesce((select jsonb_agg(z) from jsonb_array_elements(coalesce(p_sub, '[]'::jsonb)) z
                               where (z->>'shartnoma_id')::bigint = v_sh and z->>'holat' = 'qabul'), '[]'::jsonb) end) x
       order by (x->>'oy')::date, coalesce((x->>'akt_id')::bigint, (x->>'id')::bigint)
    loop
      -- Qaytarish sanasi (R1): shartnoma yakuniy qabul sanasi, bo'lmasa akt obyektiniki, + kafolat_oy
      v_yakuniy := coalesce(s.yakuniy_qabul_sana, (select o.yakuniy_qabul_sana from public.t2_obyekt o where o.id = (e->>'obyekt_id')::bigint));
      v_qaytarish := case when v_yakuniy is not null and s.kafolat_oy is not null then (v_yakuniy + make_interval(months => s.kafolat_oy))::date end;
      v_sana_sabab := case when v_yakuniy is null then 'YAKUNIY_QABUL_SANA_YOQ' when s.kafolat_oy is null then 'KAFOLAT_OY_NOMALUM' end;
      if v_qaytarish is null then v_q_nomalum := v_q_nomalum + 1; else v_q_max := greatest(v_q_max, v_qaytarish); end if;
      -- Retention bazasi (R2)
      v_baza := null; v_baza_sabab := null;
      if v_debitor then
        v_daraja := v_rb;
        if v_rb = 'f3_qqs' then
          v_baza := (e->>'f3_qqs')::numeric; v_baza_sabab := e->>'f3_sabab';
        else
          select (u->>'ustamali')::numeric into v_baza
            from public._t2_f2_ustamali(p_kompaniya_id, v_sh, array[(e->>'akt_id')::bigint]) u;
          if v_baza is null then v_baza_sabab := 'USTAMALI_NOMALUM'; end if;
        end if;
        v_zb := (e->>'f3_qqs')::numeric;
      else
        v_daraja := case when v_rb = 'f2_ustamali' then 'sub_akt_qqs_siz' else 'f3_qqs' end;
        if v_rb = 'f2_ustamali' then
          v_baza := (e->>'jami_qqs_siz')::numeric; if v_baza is null then v_baza_sabab := 'SUB_AKT_NARXSIZ'; end if;
        else
          v_baza_sabab := 'SUB_F3_YOQ';
        end if;
        v_zb := null;
      end if;
      v_ret := case when s.retention_foiz is not null and v_baza is not null then v_baza * s.retention_foiz / 100 end;
      v_ret_holat := case when s.retention_foiz is null then 'nomalum'
                          when s.retention_foiz = 0 then 'yoq'
                          when v_baza is null then 'baza_nomalum'
                          when v_qaytarish is null or v_qaytarish > current_date then 'ushlanmoqda'
                          else 'qaytarish_vaqti' end;
      if v_ret is null then v_ret_nomalum := v_ret_nomalum + 1; else v_ret_jami := v_ret_jami + v_ret; end if;

      -- Avans zachoti (R3): akt summasi x avans_zachet_foiz, avans qoldig'i bilan cheklanadi. Darajalar: QQS bilan <-> QQS bilan.
      v_z := null; v_z_sabab := null;
      if v_av_soni = 0 then
        v_z_sabab := 'AVANS_YOQ';
      elsif not v_debitor then
        v_z_sabab := 'KREDITOR_DARAJA_MOS_EMAS'; v_qoldiq := null;
      elsif s.avans_zachet_foiz is null then
        v_z_sabab := 'ZACHET_FOIZ_NOMALUM'; v_qoldiq := null;
      elsif v_zb is null then
        v_z_sabab := coalesce('AKT_SUMMA_NOMALUM:' || (e->>'f3_sabab'), 'AKT_SUMMA_NOMALUM'); v_qoldiq := null;
      elsif v_qoldiq is null then
        v_z_sabab := 'AVANS_QOLDIQ_NOMALUM';
      else
        v_z := least(v_zb * s.avans_zachet_foiz / 100, v_qoldiq);
        v_qoldiq := v_qoldiq - v_z;
      end if;
      if v_av_soni > 0 then
        if v_z is null then v_z_nomalum := v_z_nomalum + 1; else v_z_jami := v_z_jami + v_z; end if;
      end if;

      v_akt := v_akt || jsonb_build_array(jsonb_build_object(
        'akt_id', case when v_debitor then (e->>'akt_id')::bigint end,
        'sub_akt_id', case when v_debitor then null else (e->>'id')::bigint end,
        'oy', e->'oy',
        'retention', jsonb_build_object('baza', v_baza, 'baza_daraja', v_daraja, 'baza_sabab', v_baza_sabab,
                                        'foiz', s.retention_foiz, 'summa', v_ret, 'holat', v_ret_holat,
                                        'yakuniy_qabul_sana', v_yakuniy, 'kafolat_oy', s.kafolat_oy,
                                        'qaytarish_sanasi', v_qaytarish, 'qaytarish_sanasi_matn', coalesce(v_qaytarish::text, 'noma''lum'),
                                        'sana_sabab', v_sana_sabab),
        'avans_zachet', jsonb_build_object('baza_qqs_bilan', v_zb, 'foiz', s.avans_zachet_foiz, 'summa_qqs_bilan', v_z,
                                           'qoldiq_keyin_qqs_bilan', case when v_av_soni > 0 then v_qoldiq end, 'sabab', v_z_sabab)));
    end loop;

    v_out := v_out || jsonb_build_array(jsonb_build_object(
      'shartnoma_id', v_sh, 'raqam', s.raqam, 'yonalish', q->>'yonalish',
      'parametr', jsonb_build_object('retention_foiz', s.retention_foiz, 'retention_baza', s.retention_baza, 'retention_baza_amal', v_rb,
                                     'kafolat_oy', s.kafolat_oy, 'avans_zachet_foiz', s.avans_zachet_foiz,
                                     'yakuniy_qabul_sana', s.yakuniy_qabul_sana),
      'retention_jami', case when v_ret_nomalum = 0 and jsonb_array_length(v_akt) > 0 then v_ret_jami end,
      'retention_nomalum_akt', v_ret_nomalum,
      -- shartnoma darajasi: hamma akt sanasi ma'lum bo'lsa eng kechi, aks holda NULL
      'qaytarish_sanasi', case when v_q_nomalum = 0 then v_q_max end,
      'qaytarish_sanasi_matn', coalesce((case when v_q_nomalum = 0 then v_q_max end)::text, 'noma''lum'),
      'sana_sabab', case when jsonb_array_length(v_akt) = 0 then 'AKT_YOQ' when v_q_nomalum > 0 then 'BAZI_AKT_SANASI_NOMALUM' end,
      'avans_soni', v_av_soni, 'avans_qqs_bilan', v_av,
      'zachet_jami_qqs_bilan', case when v_av_soni > 0 and v_z_nomalum = 0 then v_z_jami end,
      'zachet_nomalum_akt', case when v_av_soni > 0 then v_z_nomalum end,
      'avans_qoldiq_qqs_bilan', case when v_av_soni > 0 then v_qoldiq end,
      'aktlar', v_akt));
  end loop;
  return v_out;
end $$;

-- 7. Ommaviy: retention holati (shartnoma + akt)
create or replace function public.t2_retention_holat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_shartnoma_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_svod jsonb; v_h jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  if p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_SCOPE_MISMATCH');
  end if;
  v_svod := public._t2_tolov_zanjir_svod_v1(p_kompaniya_id, p_actor_id, null, p_shartnoma_id);
  v_h := public._t2_akt_hisob_v1(p_kompaniya_id, v_svod, public._t2_tolov_zanjir_aktlar_v1(p_kompaniya_id, v_svod, null),
                                 public._t2_tolov_zanjir_sub_aktlar_v1(p_kompaniya_id, p_actor_id, null, p_shartnoma_id));
  return jsonb_build_object('ok', true, 'generated_at', now(), 'qatorlar',
    (select coalesce(jsonb_agg(jsonb_build_object('shartnoma_id', h->'shartnoma_id', 'raqam', h->'raqam', 'yonalish', h->'yonalish',
                                                  'parametr', h->'parametr', 'retention_jami', h->'retention_jami',
                                                  'retention_nomalum_akt', h->'retention_nomalum_akt',
                                                  'qaytarish_sanasi', h->'qaytarish_sanasi', 'qaytarish_sanasi_matn', h->'qaytarish_sanasi_matn', 'sana_sabab', h->'sana_sabab',
                                                  'aktlar', (select coalesce(jsonb_agg(a - 'avans_zachet'), '[]'::jsonb) from jsonb_array_elements(h->'aktlar') a))), '[]'::jsonb)
       from jsonb_array_elements(v_h) h));
end $$;

-- 8. Ommaviy: avans zachoti (shartnoma + akt), faqat avansi bor shartnomalar
create or replace function public.t2_avans_zachet_v1(p_kompaniya_id bigint, p_actor_id bigint, p_shartnoma_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_svod jsonb; v_h jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  if p_shartnoma_id is not null and not exists (select 1 from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_SCOPE_MISMATCH');
  end if;
  v_svod := public._t2_tolov_zanjir_svod_v1(p_kompaniya_id, p_actor_id, null, p_shartnoma_id);
  v_h := public._t2_akt_hisob_v1(p_kompaniya_id, v_svod, public._t2_tolov_zanjir_aktlar_v1(p_kompaniya_id, v_svod, null),
                                 public._t2_tolov_zanjir_sub_aktlar_v1(p_kompaniya_id, p_actor_id, null, p_shartnoma_id));
  return jsonb_build_object('ok', true, 'generated_at', now(), 'qatorlar',
    (select coalesce(jsonb_agg(jsonb_build_object('shartnoma_id', h->'shartnoma_id', 'raqam', h->'raqam', 'yonalish', h->'yonalish',
                                                  'avans_zachet_foiz', h->'parametr'->'avans_zachet_foiz',
                                                  'avans_soni', h->'avans_soni', 'avans_qqs_bilan', h->'avans_qqs_bilan',
                                                  'zachet_jami_qqs_bilan', h->'zachet_jami_qqs_bilan', 'zachet_nomalum_akt', h->'zachet_nomalum_akt',
                                                  'avans_qoldiq_qqs_bilan', h->'avans_qoldiq_qqs_bilan',
                                                  'aktlar', (select coalesce(jsonb_agg(a - 'retention'), '[]'::jsonb) from jsonb_array_elements(h->'aktlar') a))), '[]'::jsonb)
       from jsonb_array_elements(v_h) h where (h->>'avans_soni')::bigint > 0));
end $$;

-- 9. Ommaviy: to'lov zanjiri (buyurtmachi -> GC -> sub)
create or replace function public.t2_tolov_zanjir_v1(p_kompaniya_id bigint, p_actor_id bigint, p_obyekt_id bigint default null, p_shartnoma_id bigint default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_svod jsonb; v_sub jsonb; v_ak jsonb; v_h jsonb; v_yuqori jsonb; v_quyi jsonb; v_shsiz jsonb;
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
  v_ak := public._t2_tolov_zanjir_aktlar_v1(p_kompaniya_id, v_svod, p_obyekt_id);
  v_h := public._t2_akt_hisob_v1(p_kompaniya_id, v_svod, v_ak, v_sub);

  -- Yuqori zanjir: buyurtmachi -> GC (asosiy shartnoma). Har akt: F3, aktga bog'langan to'lov, retention, avans zachoti.
  select coalesce(jsonb_agg(q || jsonb_build_object(
           'aktlar', (select coalesce(jsonb_agg(a || coalesce((select x - 'akt_id' - 'sub_akt_id' - 'oy' from jsonb_array_elements(h.j->'aktlar') x
                                                                where (x->>'akt_id')::bigint = (a->>'akt_id')::bigint), '{}'::jsonb)
                                                 order by (a->>'oy')::date, (a->>'akt_id')::bigint), '[]'::jsonb)
                        from jsonb_array_elements(coalesce(ak.j->'aktlar', '[]'::jsonb)) a),
           'ustama', case when ak.j is null or jsonb_typeof(ak.j->'ids') <> 'array' then null else
                       (select jsonb_build_object('ustamasiz', u->'pryamye', 'ustamali', u->'ustamali',
                                                  'kategoriyasiz', u->'katsiz', 'narxsiz_qator', u->'narxsiz_qator')
                          from public._t2_f2_ustamali(p_kompaniya_id, (q->>'shartnoma_id')::bigint,
                                                      array(select jsonb_array_elements_text(ak.j->'ids')::bigint)) u) end,
           'aktga_bogsiz_tolov_soni', bs.soni,
           'aktga_bogsiz_tolov_qqs_bilan', bs.summa,
           'hisob', h.j - 'aktlar')
           order by q->>'raqam', (q->>'shartnoma_id')::bigint), '[]'::jsonb)
    into v_yuqori
    from jsonb_array_elements(v_svod) q
    left join lateral (select y as j from jsonb_array_elements(v_ak) y where y->>'shartnoma_id' = q->>'shartnoma_id' limit 1) ak on true
    left join lateral (select y as j from jsonb_array_elements(v_h) y where y->>'shartnoma_id' = q->>'shartnoma_id' limit 1) h on true
    cross join lateral (
      select count(*) as soni, sum(case when t.tur = 'qaytarim' then -t.summa else t.summa end) as summa
        from public.t2_tolov t
       where t.shartnoma_id = (q->>'shartnoma_id')::bigint and t.kompaniya_id = p_kompaniya_id and t.holat <> 'bekor' and t.akt_id is null) bs
   where q->>'yonalish' = 'debitor';

  -- Quyi zanjir: GC -> sub (kreditor shartnoma). Sub akt -> aktga bog'langan to'lov, retention.
  select coalesce(jsonb_agg(q || jsonb_build_object(
           'sub_aktlar', (select coalesce(jsonb_agg(e || coalesce((select x - 'akt_id' - 'sub_akt_id' - 'oy' from jsonb_array_elements(h.j->'aktlar') x
                                                                  where (x->>'sub_akt_id')::bigint = (e->>'id')::bigint), '{}'::jsonb)
                                                    order by (e->>'id')::bigint desc), '[]'::jsonb)
                            from jsonb_array_elements(v_sub) e where e->>'shartnoma_id' = q->>'shartnoma_id'),
           'aktga_bogsiz_tolov_soni', bs.soni,
           'aktga_bogsiz_tolov_qqs_bilan', bs.summa,
           'hisob', h.j - 'aktlar')
           order by q->>'raqam', (q->>'shartnoma_id')::bigint), '[]'::jsonb)
    into v_quyi
    from jsonb_array_elements(v_svod) q
    left join lateral (select y as j from jsonb_array_elements(v_h) y where y->>'shartnoma_id' = q->>'shartnoma_id' limit 1) h on true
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
      jsonb_build_object('kalit', 'yakuniy_qabul_sana', 'pr', 904, 'izoh', 'ustun bor (shartnoma/obyekt); yakuniy qabul dalolatnomasidan to''ldirish - Nazorat #904'),
      jsonb_build_object('kalit', 'sub_esf', 'pr', 858, 'izoh', 'sub -> GC ESF holati (#858 bilan)'),
      jsonb_build_object('kalit', 'sub_ishchi_tolov', 'pr', 862, 'izoh', 'sub -> ishchi to''lovi (#862)')),
    'qoida', jsonb_build_object(
      'qqs_bilan', 'to''lov, F3 sotuv, shartnoma summasi, qarz, avans va zachet (kalitda _qqs_bilan)',
      'qqs_siz', 'F2 akt ustamasiz/ustamali, sub akt jami_qqs_siz',
      'null', 'NULL = noma''lum yoki yozuv yo''q; 0 emas'));
end $$;

comment on function public.t2_tolov_zanjir_v1(bigint, bigint, bigint, bigint) is 'versiya: tarix - t2_qator o''qilmaydi (F2 akt sarlavhasi, F3, to''lov). S7 to''lov zanjiri, faqat o''qish.';
comment on function public.t2_retention_holat_v1(bigint, bigint, bigint) is 'versiya: tarix - t2_qator o''qilmaydi. Retention (har akt), faqat o''qish.';
comment on function public.t2_avans_zachet_v1(bigint, bigint, bigint) is 'versiya: tarix - t2_qator o''qilmaydi. Avans zachoti (har akt), faqat o''qish.';
comment on function public._t2_tolov_zanjir_aktlar_v1(bigint, jsonb, bigint) is 'versiya: tarix - t2_qator o''qilmaydi (F2 akt sarlavhasi).';
comment on function public._t2_akt_hisob_v1(bigint, jsonb, jsonb, jsonb) is 'versiya: tarix - t2_qator o''qilmaydi. Har akt retention + avans zachoti.';

-- 10. Ruxsatlar: faqat service_role (shlyuz)
revoke all on function public._t2_tolov_akt_bog_trg() from public, anon, authenticated;
revoke all on function public._t2_tolov_zanjir_svod_v1(bigint, bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_tolov_zanjir_sub_aktlar_v1(bigint, bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_tolov_zanjir_aktlar_v1(bigint, jsonb, bigint) from public, anon, authenticated;
revoke all on function public._t2_akt_hisob_v1(bigint, jsonb, jsonb, jsonb) from public, anon, authenticated;
revoke all on function public.t2_retention_holat_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_avans_zachet_v1(bigint, bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_tolov_zanjir_v1(bigint, bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_retention_holat_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_avans_zachet_v1(bigint, bigint, bigint) to service_role;
grant execute on function public.t2_tolov_zanjir_v1(bigint, bigint, bigint, bigint) to service_role;

commit;
