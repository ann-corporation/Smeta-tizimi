-- 20270304140000_t2_sub_akt_tuzatish_v1 - subpudrat aktining FOIZINI TUZATISH AKTI (20270303190000 ustiga).
-- Qo'llanmagan: faqat fayl (egasi tasdiqlaydi). Hujjat: docs/SUBPUDRAT_ZANJIR.md 10-bo'lim.
-- Muammo: ushlanma yoki avans foizi xato yozilib akt qabul qilinsa, akt o'sha foizda muhrlanadi va uni tuzatadigan yo'l yo'q edi.
--   1. Qabul qilingan akt va uning muhrlari O'ZGARMAYDI. Unga bog'langan tuzatish akti faqat farqni va sababini olib yuradi.
--   2. Bir firma taklif qiladi, IKKINCHI firma tasdiqlaydi. Hech kim o'zinikini tasdiqlamaydi (ikkala firmada a'zo bo'lsa ham).
--   3. Summa: ushlanma yangi foizda; avans yangi foizda, lekin (a) shu akt qabul qilingan paytda bor bo'lgan avansdan va (b) hozirgi avans qoldig'idan oshmaydi.
--      Boshqa aktlarning ayirmasi o'zgarmaydi. Hajm, fakt, xarajat va qarz asosi (akt summasi) o'zgarmaydi: ular foizga bog'liq emas.
--   4. Hech qanday to'lov yozilmaydi va ko'chirilmaydi: «to'lanadi» yangilanadi, ortiqcha to'langan bo'lsa ko'rsatiladi.
--   5. Buxgalteriya jurnali: farq tuzatish qabul qilingan KUNI yoziladi (eski oy qayta ochilmaydi). Tuzatish akti yo'q shartnomalarda jurnal aynan avvalgidek.
-- Yamalgan (aniq langar, siljisa xato): _t2_sub_avans_zachet_v1, _t2_akt_hisob_v1, t2_sub_qamrov_hisob_kitob_v1, _t2_kutilmoqda_asos, _t2_bux_kerak_v4.
begin;
set local lock_timeout = '5s';

do $$ begin
  if to_regprocedure('public._t2_sub_avans_zachet_v1(bigint,bigint)') is null then raise exception 'SUB_TUZATISH: 20270303190000 kerak'; end if;
  if to_regprocedure('public._t2_bux_kerak_v4(bigint,boolean,jsonb)') is null then raise exception 'SUB_TUZATISH: 20270223120000 kerak'; end if;
end $$;

-- 1. Jadval
create table if not exists public.t2_sub_akt_tuzatish (
  id bigint generated always as identity primary key,
  sub_akt_id bigint not null references public.t2_sub_akt(id),
  qamrov_id bigint not null references public.t2_sub_qamrov(id),
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  sub_kompaniya_id bigint not null references public.t2_kompaniya(id),
  aloqa_id bigint not null references public.t2_tomon_aloqa(id),
  shartnoma_id bigint not null references public.t2_shartnoma(id),
  raqam integer not null,
  kim_tomon text not null check (kim_tomon in ('bp', 'sp')),
  holat text not null default 'yuborilgan' check (holat in ('yuborilgan', 'qabul', 'rad', 'bekor', 'eskirdi')),
  sabab text not null check (length(btrim(sabab)) between 3 and 1000),
  ushlanma_foiz numeric check (ushlanma_foiz between 0 and 100),
  avans_foiz numeric check (avans_foiz between 0 and 100),
  zachet_farq numeric not null,
  eski jsonb not null,
  yangi jsonb not null,
  taklif_actor bigint not null,
  yaratildi timestamptz not null default now(),
  qaror_actor bigint,
  qaror_vaqti timestamptz,
  qaror_izoh text check (qaror_izoh is null or length(qaror_izoh) <= 1000),
  operation_id uuid,
  check (num_nonnulls(ushlanma_foiz, avans_foiz) > 0),
  unique (sub_akt_id, raqam)
);
comment on table public.t2_sub_akt_tuzatish is 'Qabul qilingan subpudrat aktining foizini tuzatish akti: akt va muhrlari o''zgarmaydi, bu yerda faqat farq va sababi. Bir firma taklif qiladi, ikkinchisi tasdiqlaydi.';
comment on column public.t2_sub_akt_tuzatish.ushlanma_foiz is 'To''g''ri ushlanma foizi; NULL = ushlanma tuzatilmaydi.';
comment on column public.t2_sub_akt_tuzatish.avans_foiz is 'To''g''ri avans foizi; NULL = avans foizi tuzatilmaydi.';
comment on column public.t2_sub_akt_tuzatish.zachet_farq is 'Aktdan ayirilgan avansga qo''shiladigan farq (QQS bilan, manfiy bo''lishi mumkin).';
comment on column public.t2_sub_akt_tuzatish.eski is 'Taklif paytidagi hisob: foizlar, ushlanma, avans, to''lanadi. Tasdiqda qayta hisoblanib solishtiriladi.';
create unique index if not exists t2_sub_akt_tuzatish_ochiq_uq on public.t2_sub_akt_tuzatish (sub_akt_id) where holat = 'yuborilgan';
create unique index if not exists t2_sub_akt_tuzatish_operation_uq on public.t2_sub_akt_tuzatish (taklif_actor, operation_id) where operation_id is not null;
create index if not exists t2_sub_akt_tuzatish_shartnoma_idx on public.t2_sub_akt_tuzatish (kompaniya_id, shartnoma_id) where holat = 'qabul';
create index if not exists t2_sub_akt_tuzatish_kutish_idx on public.t2_sub_akt_tuzatish (sub_kompaniya_id, kompaniya_id) where holat = 'yuborilgan';
alter table public.t2_sub_akt_tuzatish enable row level security;
revoke all on table public.t2_sub_akt_tuzatish from public, anon, authenticated;

-- Tuzatish akti ham o'zgarmas: faqat ochiq taklifga qaror yoziladi, o'chirilmaydi.
create or replace function public._t2_sub_tuzatish_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if tg_op = 'DELETE' then raise exception 'SUB_TUZATISH_OZGARMAS: tuzatish akti o''chirilmaydi' using errcode = '23514'; end if;
  if old.holat <> 'yuborilgan' or new.holat = 'yuborilgan'
     or (to_jsonb(new) - array['holat', 'qaror_actor', 'qaror_vaqti', 'qaror_izoh']) is distinct from (to_jsonb(old) - array['holat', 'qaror_actor', 'qaror_vaqti', 'qaror_izoh']) then
    raise exception 'SUB_TUZATISH_OZGARMAS: qaror chiqqan tuzatish akti o''zgarmaydi' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists t2_sub_tuzatish_qorovul on public.t2_sub_akt_tuzatish;
create trigger t2_sub_tuzatish_qorovul before update or delete on public.t2_sub_akt_tuzatish for each row execute function public._t2_sub_tuzatish_qorovul();

-- Qabul qilingan tuzatishi bor akt qabuldan qaytarilmaydi: aks holda farq asossiz qolardi (hozir bunday yo'l yo'q, bu ehtiyot chorasi).
create or replace function public._t2_sub_tuzatish_akt_qorovul() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  if exists (select 1 from public.t2_sub_akt_tuzatish z where z.sub_akt_id = old.id and z.holat in ('qabul', 'yuborilgan')) then
    raise exception 'SUB_TUZATISH_BOR: bu aktga tuzatish akti bog''langan' using errcode = '23514';
  end if;
  return new;
end $$;
drop trigger if exists t2_sub_tuzatish_akt_qorovul on public.t2_sub_akt;
create trigger t2_sub_tuzatish_akt_qorovul before update of holat on public.t2_sub_akt for each row
  when (old.holat = 'qabul' and new.holat is distinct from old.holat) execute function public._t2_sub_tuzatish_akt_qorovul();

-- 2. Amaldagi tuzatish: oxirgi qabul qilingan foizlar va farqlar yig'indisi. Tuzatish yo'q bo'lsa NULL, NULL, 0.
create or replace function public._t2_sub_tuzatish_amal_v1(p_sub_akt_id bigint, out ushlanma_foiz numeric, out avans_foiz numeric, out zachet_farq numeric)
language sql stable security definer set search_path = public, pg_temp as $$
  select (array_agg(z.ushlanma_foiz order by z.raqam desc) filter (where z.ushlanma_foiz is not null))[1],
         (array_agg(z.avans_foiz order by z.raqam desc) filter (where z.avans_foiz is not null))[1],
         coalesce(sum(z.zachet_farq), 0)
    from public.t2_sub_akt_tuzatish z where z.sub_akt_id = p_sub_akt_id and z.holat = 'qabul'
$$;

create or replace function pg_temp.sub_yama(p_fn regprocedure, p_juft text[]) returns void language plpgsql as $y$
declare d text := replace(pg_get_functiondef(p_fn), chr(13), ''); i integer;
begin
  for i in 1 .. array_length(p_juft, 1) loop
    if position(p_juft[i][2] in d) > 0 and position(p_juft[i][1] in p_juft[i][2]) > 0 then continue; end if;
    if (length(d) - length(replace(d, p_juft[i][1], ''))) <> length(p_juft[i][1]) then
      if position(p_juft[i][2] in d) > 0 then continue; end if;
      raise exception 'SUB_YAMA_DRIFT: % - langar topilmadi: %', p_fn, p_juft[i][1];
    end if;
    d := replace(d, p_juft[i][1], p_juft[i][2]);
  end loop;
  execute d;
end $y$;

select pg_temp.sub_yama('public._t2_sub_avans_zachet_v1(bigint,bigint)', array[
  array[$a$    select a.id, a.muhr_avans_foiz, a.muhr_ushlanma_foiz, a.muhr_zachet, ($a$,
        $b$    select a.id, coalesce(tz.avans_foiz, a.muhr_avans_foiz) as muhr_avans_foiz, coalesce(tz.ushlanma_foiz, a.muhr_ushlanma_foiz) as muhr_ushlanma_foiz, a.muhr_zachet + tz.zachet_farq as muhr_zachet, ($b$],
  array[$a$      from public.t2_sub_akt a
     where a.kompaniya_id = p_kompaniya_id and a.holat = 'qabul'$a$,
        $b$      from public.t2_sub_akt a cross join lateral public._t2_sub_tuzatish_amal_v1(a.id) tz
     where a.kompaniya_id = p_kompaniya_id and a.holat = 'qabul'$b$]]);
select pg_temp.sub_yama('public._t2_akt_hisob_v1(bigint,jsonb,jsonb,jsonb)', array[
  array[$a$        select coalesce(x.muhr_ushlanma_foiz, v_rf), coalesce(x.muhr_avans_foiz, v_af) into v_rf, v_af from public.t2_sub_akt x where x.id = (e->>'id')::bigint;$a$,
        $b$        select coalesce(tz.ushlanma_foiz, x.muhr_ushlanma_foiz, v_rf), coalesce(tz.avans_foiz, x.muhr_avans_foiz, v_af) into v_rf, v_af
          from public.t2_sub_akt x cross join lateral public._t2_sub_tuzatish_amal_v1(x.id) tz where x.id = (e->>'id')::bigint;$b$]]);

-- 3. Hisob. Bitta aktning hozirgi holati: ekrandagi bilan bitta yadro (_t2_akt_hisob_v1). Noma'lum = NULL.
create or replace function public._t2_sub_akt_hisob_bir_v1(p_sub_akt_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.t2_sub_akt; v_sh bigint := public._t2_sub_akt_shartnoma_v1(p_sub_akt_id); x jsonb; v_ush numeric; v_av numeric;
begin
  select * into a from public.t2_sub_akt where id = p_sub_akt_id;
  x := public._t2_akt_hisob_v1(a.kompaniya_id, jsonb_build_array(jsonb_build_object('shartnoma_id', v_sh, 'yonalish', 'kreditor')), '[]'::jsonb,
         jsonb_build_array(jsonb_build_object('id', a.id, 'oy', a.oy, 'obyekt_id', a.obyekt_id, 'shartnoma_id', v_sh, 'holat', a.holat,
           'jami_qqs_siz', coalesce(a.summa_qqs_siz, (select sum(l.hajm * l.narx) from public.t2_sub_akt_qator l where l.sub_akt_id = a.id)))))->0->'aktlar'->0;
  v_ush := public._t2_pul_yaxlit_v1((x->'retention'->>'summa')::numeric);
  v_av := case when x->'avans_zachet'->>'sabab' = 'AVANS_YOQ' then 0 else (x->'avans_zachet'->>'summa_qqs_bilan')::numeric end;
  return jsonb_build_object('ushlanma_foiz', (x->'retention'->>'foiz')::numeric, 'ushlanma_qqs_siz', v_ush, 'ushlanma_qaytgan', x->'retention'->>'holat' = 'qaytarish_vaqti',
    'avans_foiz', (x->'avans_zachet'->>'foiz')::numeric, 'avans_qqs_bilan', v_av,
    'tolanadi_qqs_bilan', public._t2_sub_akt_qqs_bilan_v1(a.id) - case when x->'retention'->>'holat' in ('yoq', 'qaytarish_vaqti') then 0 else v_ush end - v_av);
end $$;

-- Avans farqi. toliq = foiz bo'yicha chiqadigan ayirma, agar avans yetganda (cheklangani ekranda aytiladi). farq NULL = hisoblab bo'lmaydi, sababi bilan.
create or replace function public._t2_sub_tuzatish_farq_v1(p_sub_akt_id bigint, p_ushlanma_foiz numeric, p_avans_foiz numeric, out farq numeric, out toliq numeric, out sabab text)
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.t2_sub_akt; s public.t2_shartnoma; r record; b record; v_qoldiq numeric; v_qsabab text; v_chek numeric; v_ush numeric; v_kun date; v_keyin numeric; v_yangi numeric; v_xom numeric;
begin
  select * into a from public.t2_sub_akt where id = p_sub_akt_id;
  select * into s from public.t2_shartnoma where id = public._t2_sub_akt_shartnoma_v1(a.id);
  select z.*, coalesce(sum(z.zachet) over (order by z.n rows between unbounded preceding and 1 preceding), 0) as oldin
    into r from public._t2_sub_avans_zachet_v1(a.kompaniya_id, s.id) with ordinality z(akt, baza, zachet, qoldiq, sabab, n) order by (z.akt is distinct from a.id), z.n limit 1;
  select z.qoldiq_qqs_bilan, z.sabab into v_qoldiq, v_qsabab from public._t2_sub_avans_zachet_v1(a.kompaniya_id, s.id) z where z.sub_akt_id is null;
  if v_qsabab = 'AVANS_YOQ' then farq := 0; toliq := 0; return; end if;
  -- Muhrsiz yoki noma'lum ayirma tuzatilmaydi: avval shartnomada yetishmayotgan qiymat yoziladi.
  if a.muhr_zachet is null or r.zachet is null or v_qoldiq is null then sabab := coalesce(r.sabab, v_qsabab, 'AVANS_QOLDIQ_NOMALUM'); return; end if;
  if r.baza is null then sabab := 'AKT_SUMMA_NOMALUM'; return; end if;
  -- Farq yozilgan ayirmaga (muhr + oldingi tuzatishlar) nisbatan: avansning bir qismi bekor qilingan bo'lsa ko'rinadigan ayirma undan kichik bo'lishi mumkin.
  v_xom := a.muhr_zachet + (select t.zachet_farq from public._t2_sub_tuzatish_amal_v1(a.id) t);
  v_ush := case when coalesce(s.retention_baza, 'f2_ustamali') = 'f2_ustamali' then public._t2_pul_yaxlit_v1(
             coalesce(a.summa_qqs_siz, (select sum(l.hajm * l.narx) from public.t2_sub_akt_qator l where l.sub_akt_id = a.id))
             * coalesce(p_ushlanma_foiz, (select t.ushlanma_foiz from public._t2_sub_tuzatish_amal_v1(a.id) t), a.muhr_ushlanma_foiz, s.retention_foiz) / 100) end;
  if v_ush is null then sabab := 'USHLANMA_NOMALUM'; return; end if;
  v_chek := greatest(r.baza - v_ush, 0);
  if p_avans_foiz is null then
    -- Faqat ushlanma tuzatilsa avans ayirmasi o'zgarmaydi; faqat «to'lanadi» manfiy bo'lib qolsa kamayadi.
    toliq := least(r.zachet, v_chek); farq := toliq - v_xom; return;
  end if;
  v_kun := (a.muhr_vaqt at time zone 'Asia/Tashkent')::date;
  select * into b from public._t2_sub_avans_bor_v1(a.kompaniya_id, s.id, v_kun);
  if b.soni > 0 and b.jami is null then sabab := b.sabab; return; end if;
  -- Akt qabul qilingandan keyin kiritilgan avans (orqaga sanalangan bo'lsa ham) shu aktniki emas (6-qoida).
  select coalesce(sum(x.summa), 0) into v_keyin from public.t2_tolov x
   where x.shartnoma_id = s.id and x.kompaniya_id = a.kompaniya_id and x.tur = 'avans' and x.holat <> 'bekor' and x.sana <= v_kun and x.yaratildi > a.muhr_vaqt;
  toliq := greatest(least(public._t2_pul_yaxlit_v1(r.baza * p_avans_foiz / 100), v_chek, coalesce(b.jami, 0) - v_keyin - r.oldin), 0);
  -- Keyingi aktlar olib bo'lgan avans qaytarib olinmaydi: ko'pi bilan hozirgi qoldiq qo'shiladi.
  v_yangi := least(toliq, r.zachet + greatest(v_qoldiq, 0));
  farq := v_yangi - v_xom;
end $$;

-- Oldin / keyin: tuzatish ichki tranzaksiyada qabul qilingandek yoziladi, ekran yadrosi o'qiladi va to'liq qaytariladi. Ya'ni ko'rsatilgan raqam = keyin chiqadigan raqam.
create or replace function public._t2_sub_tuzatish_hisob_v1(p_sub_akt_id bigint, p_qamrov_id bigint, p_ushlanma_foiz numeric, p_avans_foiz numeric) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_sub_akt; f record; v_eski jsonb; v_yangi jsonb;
begin
  select * into a from public.t2_sub_akt where id = p_sub_akt_id;
  v_eski := public._t2_sub_akt_hisob_bir_v1(a.id);
  if v_eski->>'tolanadi_qqs_bilan' is null then
    return jsonb_build_object('ok', false, 'code', 'HISOB_NOMALUM', 'error', 'Bu akt hisobining bir qismi hali noma''lum: avval shartnomada foizlar va avans summasini to''ldiring');
  end if;
  select * into f from public._t2_sub_tuzatish_farq_v1(a.id, p_ushlanma_foiz, p_avans_foiz);
  if f.farq is null then
    return jsonb_build_object('ok', false, 'code', 'HISOB_NOMALUM', 'sabab', f.sabab, 'error', 'Avans hisobining bir qismi hali noma''lum: avval avans, qaytarim va foiz yozuvlarini to''ldiring');
  end if;
  begin
    insert into public.t2_sub_akt_tuzatish (sub_akt_id, qamrov_id, kompaniya_id, sub_kompaniya_id, aloqa_id, shartnoma_id, raqam, kim_tomon, holat, sabab, ushlanma_foiz, avans_foiz, zachet_farq, eski, yangi, taklif_actor)
    values (a.id, p_qamrov_id, a.kompaniya_id, a.sub_kompaniya_id, a.aloqa_id, public._t2_sub_akt_shartnoma_v1(a.id), 2147483647, 'bp', 'qabul', 'sinov', p_ushlanma_foiz, p_avans_foiz, f.farq, '{}', '{}', 0);
    v_yangi := public._t2_sub_akt_hisob_bir_v1(a.id);
    raise exception using errcode = 'QS003';
  exception when sqlstate 'QS003' then null;
  end;
  return jsonb_build_object('ok', true, 'eski', v_eski, 'yangi', v_yangi, 'zachet_farq', f.farq, 'zachet_toliq', f.toliq);
end $$;

-- 4. Kim qila oladi. Foiz pulni o'zgartiradi, shuning uchun huquq shartnoma foizini yozish bilan bir xil: financial.write (rahbar, direktor, buxgalter). PTO va prorabda yo'q.
create or replace function public._t2_sub_tuzatish_huquq_v1(p_actor_id bigint, p_kompaniya_id bigint, p_amal text) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, case p_amal when 'yozish' then 'financial.write' else 'financial.read' end)
$$;

create or replace function public._t2_sub_oz_tuzatish_rad_v1(p_kompaniya_id bigint, p_taklif_kompaniya_id bigint, p_taklif_actor bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', false, 'code', 'OZ_TUZATISH_QABUL', 'kim_qabul_qiladi', to_jsonb(x.kim), 'error',
      'Bu tuzatish aktini o''zingiz yuborgansiz yoki yuborgan kompaniyada ham a''zosiz, shuning uchun uni o''zingiz tasdiqlay olmaysiz. '
      || case when cardinality(x.kim) = 0 then 'Hozir boshqa tasdiqlay oladigan a''zo yo''q: kompaniyangizga yana bir rahbar yoki buxgalter qo''shing'
              else 'Tasdiqlay oladi: ' || array_to_string(x.kim[1:5], ', ') || case when cardinality(x.kim) > 5 then ' va yana ' || (cardinality(x.kim) - 5) || ' kishi' else '' end end)
    from (select coalesce(array_agg(coalesce(nullif(btrim(f.ism), ''), f.login) order by f.ism, f.id), '{}'::text[]) as kim
            from public.t2_azolik z join public.t2_foydalanuvchi f on f.id = z.foydalanuvchi_id and f.holat = 'faol'
           where z.kompaniya_id = p_kompaniya_id and z.holat = 'faol' and z.foydalanuvchi_id <> p_taklif_actor
             and public._t2_sub_tuzatish_huquq_v1(z.foydalanuvchi_id, p_kompaniya_id, 'yozish')
             and not exists (select 1 from public.t2_azolik y where y.kompaniya_id = p_taklif_kompaniya_id and y.foydalanuvchi_id = z.foydalanuvchi_id and y.holat = 'faol')) x
$$;

-- 5. Taklif. p_quruq = true: hech narsa yozilmaydi, oldin / keyin ko'rsatiladi.
create or replace function public.t2_sub_akt_tuzatish_yubor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sub_akt_id bigint, p_ushlanma_foiz numeric, p_avans_foiz numeric,
  p_sabab text, p_quruq boolean default true, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  a public.t2_sub_akt; m public.t2_sub_qamrov; z public.t2_sub_akt_tuzatish; v_bp boolean; v_sh bigint; v_h jsonb; v_e jsonb; v_uf numeric := p_ushlanma_foiz; v_af numeric := p_avans_foiz; v_raqam integer; v_id bigint;
  v_tolangan numeric; v_res jsonb;
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not public._t2_sub_tuzatish_huquq_v1(p_actor_id, p_kompaniya_id, 'yozish') then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ', 'error', 'Foizni tuzatishni rahbar, direktor yoki buxgalter qiladi');
  end if;
  select * into a from public.t2_sub_akt where id = p_sub_akt_id and p_kompaniya_id in (kompaniya_id, sub_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  v_bp := a.kompaniya_id = p_kompaniya_id;
  if a.holat <> 'qabul' then return jsonb_build_object('ok', false, 'code', 'AKT_QABUL_EMAS', 'error', 'Tuzatish akti faqat qabul qilingan aktga yoziladi'); end if;
  select q.* into m from public.t2_sub_qamrov q where q.id = (select case when count(distinct t.qamrov_id) = 1 and bool_and(t.qamrov_id is not null) then max(t.qamrov_id) end
    from public.t2_sub_akt_qator l join public.t2_sub_topshiriq t on t.id = l.topshiriq_id where l.sub_akt_id = a.id);
  v_sh := public._t2_sub_akt_shartnoma_v1(a.id);
  if m.id is null or v_sh is null then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOQ', 'error', 'Bu aktning kelishuvi yoki shartnomasi yo''q'); end if;
  -- Hisob-kitob ekrani bilan bir xil shart: umumiy shartnomada boshqa subpudratchining avansi ham bor, u bu yerda hisoblanmaydi.
  if v_sh is distinct from m.shartnoma_id or not public._t2_sub_shartnoma_ozimniki(v_sh, a.sub_kompaniya_id, a.kompaniya_id)
     or exists (select 1 from public.t2_sub_qamrov o where o.shartnoma_id = v_sh and o.id <> m.id and o.holat = 'imzolangan') then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_UMUMIY', 'error', 'Shartnoma faqat shu kelishuvniki emas: tuzatishni bu yerda hisoblab bo''lmaydi');
  end if;
  if not v_bp and not public.t2_tomon_ruxsat_bor(a.sub_kompaniya_id, a.kompaniya_id, 'tolov_holati', 'korish', m.obyekt_id) then
    return jsonb_build_object('ok', false, 'code', 'TOLOV_YOPIQ', 'error', 'To''lov holati sizga ochilmagan: tuzatishni bosh pudratchi yuboradi');
  end if;
  if not exists (select 1 from public.t2_tomon_aloqa x where x.id = a.aloqa_id and x.holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Aloqa faol emas'); end if;
  if (v_uf is not null and (v_uf < 0 or v_uf > 100)) or (v_af is not null and (v_af < 0 or v_af > 100)) then
    return jsonb_build_object('ok', false, 'code', 'FOIZ_0_100', 'error', 'Foiz 0 dan 100 gacha bo''lishi kerak');
  end if;

  -- Bir shartnomaning avans hisobi ketma-ket (qabul va muhr bilan bitta qulf).
  perform pg_advisory_xact_lock(hashtextextended('t2_sub_avans:' || v_sh::text, 0));
  if not coalesce(p_quruq, true) and p_operation_id is not null then
    select * into z from public.t2_sub_akt_tuzatish where taklif_actor = p_actor_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'qayta', true, 'id', z.id, 'raqam', z.raqam, 'holat', z.holat); end if;
  end if;
  if exists (select 1 from public.t2_sub_akt_tuzatish x where x.sub_akt_id = a.id and x.holat = 'yuborilgan') then
    return jsonb_build_object('ok', false, 'code', 'TUZATISH_OCHIQ', 'error', 'Bu aktga javob kutayotgan tuzatish akti bor');
  end if;
  v_e := public._t2_sub_akt_hisob_bir_v1(a.id);
  -- Yozilmagan foiz «xato» emas: u shartnomada birinchi marta yoziladi va aktga ham kuchga kiradi.
  if (v_uf is not null and v_e->>'ushlanma_foiz' is null) or (v_af is not null and v_e->>'avans_foiz' is null) then
    return jsonb_build_object('ok', false, 'code', 'FOIZ_YOZILMAGAN', 'error', 'Bu foiz shartnomada hali yozilmagan: uni shartnoma foizlarida yozing, aktga ham kuchga kiradi');
  end if;
  if v_uf = (v_e->>'ushlanma_foiz')::numeric then v_uf := null; end if;
  if v_af = (v_e->>'avans_foiz')::numeric then v_af := null; end if;
  if v_uf is null and v_af is null then return jsonb_build_object('ok', false, 'code', 'OZGARISH_YOQ', 'error', 'Aktdagi foiz allaqachon shunday'); end if;

  v_h := public._t2_sub_tuzatish_hisob_v1(a.id, m.id, v_uf, v_af);
  if not (v_h->>'ok')::boolean then return v_h; end if;
  if (v_h->'eski') - array['ushlanma_foiz', 'avans_foiz'] = (v_h->'yangi') - array['ushlanma_foiz', 'avans_foiz'] then
    return v_h || jsonb_build_object('ok', false, 'code', 'TASIR_YOQ', 'error', 'Bu tuzatish hech qaysi summani o''zgartirmaydi');
  end if;
  select sum(case when tl.tur = 'qaytarim' then -abs(tl.summa) else tl.summa end) into v_tolangan from public.t2_tolov tl
   where tl.sub_akt_id = a.id and tl.kompaniya_id = a.kompaniya_id and tl.holat <> 'bekor';
  v_res := v_h || jsonb_build_object('ortiqcha_tolangan', greatest(v_tolangan - (v_h->'yangi'->>'tolanadi_qqs_bilan')::numeric, 0));
  if coalesce(p_quruq, true) then return v_res || jsonb_build_object('quruq', true); end if;
  if length(btrim(coalesce(p_sabab, ''))) not between 3 and 1000 then return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'error', 'Tuzatish sababini yozing'); end if;

  select coalesce(max(x.raqam), 0) + 1 into v_raqam from public.t2_sub_akt_tuzatish x where x.sub_akt_id = a.id;
  insert into public.t2_sub_akt_tuzatish (sub_akt_id, qamrov_id, kompaniya_id, sub_kompaniya_id, aloqa_id, shartnoma_id, raqam, kim_tomon, sabab, ushlanma_foiz, avans_foiz, zachet_farq, eski, yangi, taklif_actor, operation_id)
  values (a.id, m.id, a.kompaniya_id, a.sub_kompaniya_id, a.aloqa_id, v_sh, v_raqam, case when v_bp then 'bp' else 'sp' end, btrim(p_sabab), v_uf, v_af, (v_h->>'zachet_farq')::numeric,
          v_h->'eski', v_h->'yangi', p_actor_id, p_operation_id) returning id into v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'sub_tuzatish_yubor', 'sub_akt', case when v_bp then a.obyekt_id else m.oyna_obyekt_id end, format('akt=%s tuzatish=%s', a.id, v_raqam), 'actor:' || p_actor_id, null);
  perform public._t2_tomon_hodisa_yoz(a.aloqa_id, a.taqdim_id, p_kompaniya_id, p_actor_id, 'izoh', 'Akt foizini tuzatish akti yuborildi: № ' || v_raqam, jsonb_build_object('sub_tuzatish', v_id));
  return v_res || jsonb_build_object('id', v_id, 'raqam', v_raqam, 'holat', 'yuborilgan');
end $$;

-- 6. Javob: qabul va rad - qarshi firma; bekor - taklif qilgan firma.
create or replace function public.t2_sub_akt_tuzatish_javob_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tuzatish_id bigint, p_javob text, p_izoh text default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare z public.t2_sub_akt_tuzatish; m public.t2_sub_qamrov; v_meniki boolean; v_taklif bigint; v_h jsonb; v_holat text; v_boshqa jsonb; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
begin
  perform public._t2_sub_azo(p_actor_id, p_kompaniya_id, 'korish');
  if not public._t2_sub_tuzatish_huquq_v1(p_actor_id, p_kompaniya_id, 'yozish') then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ', 'error', 'Tuzatish aktiga rahbar, direktor yoki buxgalter javob beradi');
  end if;
  if coalesce(p_javob, '') not in ('qabul', 'rad', 'bekor') then return jsonb_build_object('ok', false, 'code', 'JAVOB_NOTOGRI', 'error', 'javob: qabul | rad | bekor'); end if;
  select * into z from public.t2_sub_akt_tuzatish where id = p_tuzatish_id and p_kompaniya_id in (kompaniya_id, sub_kompaniya_id);
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Tuzatish akti topilmadi'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_sub_avans:' || z.shartnoma_id::text, 0));
  select * into z from public.t2_sub_akt_tuzatish where id = p_tuzatish_id for update;
  v_meniki := (z.kim_tomon = 'bp') = (z.kompaniya_id = p_kompaniya_id);
  v_taklif := case z.kim_tomon when 'bp' then z.kompaniya_id else z.sub_kompaniya_id end;
  if z.holat = p_javob and (p_javob = 'bekor') = v_meniki then return jsonb_build_object('ok', true, 'qayta', true, 'id', z.id, 'holat', z.holat); end if;
  if z.holat <> 'yuborilgan' then return jsonb_build_object('ok', false, 'code', 'TUZATISH_HOLAT', 'error', 'Bu tuzatish akti bo''yicha qaror allaqachon chiqqan', 'holat', z.holat); end if;
  if (p_javob = 'bekor') is distinct from v_meniki then return jsonb_build_object('ok', false, 'code', 'NAVBAT_EMAS', 'error', 'Javobni qarshi tomon beradi'); end if;
  if p_javob = 'rad' and length(coalesce(v_izoh, '')) < 3 then return jsonb_build_object('ok', false, 'code', 'IZOH_KERAK', 'error', 'Rad etish sababini yozing'); end if;
  v_izoh := left(v_izoh, 1000);

  v_holat := p_javob;
  if p_javob = 'qabul' then
    if p_actor_id = z.taklif_actor or exists (select 1 from public.t2_azolik y where y.kompaniya_id = v_taklif and y.foydalanuvchi_id = p_actor_id and y.holat = 'faol') then
      return public._t2_sub_oz_tuzatish_rad_v1(p_kompaniya_id, v_taklif, z.taklif_actor);
    end if;
    if not exists (select 1 from public.t2_tomon_aloqa x where x.id = z.aloqa_id and x.holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'ALOQA_YOQ', 'error', 'Aloqa faol emas'); end if;
    v_h := public._t2_sub_tuzatish_hisob_v1(z.sub_akt_id, z.qamrov_id, z.ushlanma_foiz, z.avans_foiz);
    -- Ko'rilgan raqam tasdiqlanadi: orada avans, foiz yoki boshqa akt o'zgargan bo'lsa taklif eskiradi va qayta yuboriladi.
    if not (v_h->>'ok')::boolean or public._t2_sub_akt_shartnoma_v1(z.sub_akt_id) is distinct from z.shartnoma_id
       or (v_h->>'zachet_farq')::numeric is distinct from z.zachet_farq or v_h->'eski' is distinct from z.eski or v_h->'yangi' is distinct from z.yangi then
      v_holat := 'eskirdi';
    end if;
  end if;
  if v_holat = 'qabul' then
    select jsonb_object_agg(x.sub_akt_id::text, x.zachet_qqs_bilan) into v_boshqa from public._t2_sub_avans_zachet_v1(z.kompaniya_id, z.shartnoma_id) x where x.sub_akt_id <> z.sub_akt_id;
  end if;
  update public.t2_sub_akt_tuzatish set holat = v_holat, qaror_actor = p_actor_id, qaror_vaqti = clock_timestamp(), qaror_izoh = v_izoh where id = z.id;
  -- Shart: tasdiqlangan raqam aynan chiqdi va boshqa birorta aktning ayirmasi qimirlamadi. Aks holda butun amal bekor.
  if v_holat = 'qabul' and (public._t2_sub_akt_hisob_bir_v1(z.sub_akt_id) is distinct from z.yangi
      or v_boshqa is distinct from (select jsonb_object_agg(x.sub_akt_id::text, x.zachet_qqs_bilan) from public._t2_sub_avans_zachet_v1(z.kompaniya_id, z.shartnoma_id) x where x.sub_akt_id <> z.sub_akt_id)) then
    raise exception 'SUB_TUZATISH_NOMOS: tuzatish % hisobi tasdiqlangan raqamga mos chiqmadi', z.id using errcode = 'P0001';
  end if;
  select * into m from public.t2_sub_qamrov where id = z.qamrov_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'sub_tuzatish_' || v_holat, 'sub_akt', case when z.kompaniya_id = p_kompaniya_id then m.obyekt_id else m.oyna_obyekt_id end, format('akt=%s tuzatish=%s', z.sub_akt_id, z.raqam), 'actor:' || p_actor_id, null);
  perform public._t2_tomon_hodisa_yoz(z.aloqa_id, (select x.taqdim_id from public.t2_sub_akt x where x.id = z.sub_akt_id), p_kompaniya_id, p_actor_id, 'izoh',
    'Akt foizini tuzatish akti № ' || z.raqam || ': ' || case v_holat when 'qabul' then 'tasdiqlandi' when 'rad' then 'rad etildi' when 'bekor' then 'qaytarib olindi' else 'eskirdi, qayta yuborish kerak' end,
    jsonb_build_object('sub_tuzatish', z.id));
  if v_holat = 'eskirdi' then
    return jsonb_build_object('ok', false, 'code', 'TUZATISH_ESKIRGAN', 'error', 'Taklifdan keyin hisob o''zgargan: tuzatishni yangi raqamlar bilan qayta yuborish kerak', 'holat', 'eskirdi');
  end if;
  return jsonb_build_object('ok', true, 'id', z.id, 'raqam', z.raqam, 'holat', v_holat);
end $$;

-- 7. Hisob-kitob ekrani: har aktga tuzatish aktlari (ikki tomon bir xil ko'radi). Pul huquqi yo'q xodimga berilmaydi.
create or replace function public._t2_sub_tuzatish_ol_v1(p_aktlar jsonb, p_kompaniya_id bigint, p_actor_id bigint) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select case when not public._t2_sub_tuzatish_huquq_v1(p_actor_id, p_kompaniya_id, 'oqish') then p_aktlar else (
    select coalesce(jsonb_agg(case when t.r is null then e.value else e.value || jsonb_build_object('tuzatishlar', t.r) end order by e.n), '[]'::jsonb)
      from jsonb_array_elements(p_aktlar) with ordinality e(value, n)
      cross join lateral (select jsonb_agg(jsonb_build_object('id', z.id, 'raqam', z.raqam, 'kim_tomon', z.kim_tomon, 'holat', z.holat, 'sabab', z.sabab, 'eski', z.eski, 'yangi', z.yangi,
                                 'yaratildi', z.yaratildi, 'qaror_vaqti', z.qaror_vaqti, 'qaror_izoh', z.qaror_izoh) order by z.raqam) as r
                            from public.t2_sub_akt_tuzatish z where z.sub_akt_id = (e.value->>'id')::bigint and p_kompaniya_id in (z.kompaniya_id, z.sub_kompaniya_id) and z.holat <> 'bekor') t) end
$$;
select pg_temp.sub_yama('public.t2_sub_qamrov_hisob_kitob_v1(bigint,bigint,bigint)', array[
  array[$a$'aktlar', v_aktlar,$a$, $b$'aktlar', public._t2_sub_tuzatish_ol_v1(v_aktlar, p_kompaniya_id, p_actor_id),$b$]]);

-- 8. «Sizdan kutilmoqda»: javob beradigan firmaning pul huquqi bor xodimiga. Summa ko'rsatilmaydi.
select pg_temp.sub_yama('public._t2_kutilmoqda_asos(bigint,bigint,integer,integer,bigint)', array[
  array[$a$    (select 'yuklash', 't2_topshiriq', t.id, t.obyekt_id,$a$, $b$    (select 'javob', 't2_sub_akt_tuzatish', z.id, case when z.kompaniya_id = p_kompaniya_id then m.obyekt_id else m.oyna_obyekt_id end,
            'Subpudrat akti ' || to_char(sa.oy, 'YYYY-MM') || ': foizni tuzatish', k.nom, null::date, 'yuborildi', '["ochish"]'::jsonb, null::numeric, z.yaratildi, jsonb_build_object('qamrov_id', z.qamrov_id)
       from public.t2_sub_akt_tuzatish z
       join public.t2_sub_akt sa on sa.id = z.sub_akt_id
       join public.t2_sub_qamrov m on m.id = z.qamrov_id
       join public.t2_kompaniya k on k.id = case z.kim_tomon when 'bp' then z.kompaniya_id else z.sub_kompaniya_id end
      where z.holat = 'yuborilgan' and p_kompaniya_id = case z.kim_tomon when 'bp' then z.sub_kompaniya_id else z.kompaniya_id end
        and public._t2_sub_tuzatish_huquq_v1(p_actor_id, p_kompaniya_id, 'yozish')
      order by z.id desc limit 100)
    union all
    (select 'yuklash', 't2_topshiriq', t.id, t.obyekt_id,$b$]]);

-- 9. Buxgalteriya jurnali. Faqat qabul qilingan tuzatish akti bor shartnomalar: aktlarning ayirmasi muhrdan (foizdan qayta hisoblanmaydi), farq - tuzatish qabul qilingan kuni.
--    tur = 'muhr': aktning o'z ayirmasi; 'tuzatish': shu tuzatishdan keyin aktdan jami ayirilgan avans.
create or replace function public._t2_sub_tuzatish_bux_v1(p_kompaniya_id bigint) returns table(qarz_asos_id bigint, shartnoma_id bigint, tur text, summa numeric, kun date, tartib integer)
language sql stable security definer set search_path = public, pg_temp as $$
  with sh as (select distinct z.shartnoma_id from public.t2_sub_akt_tuzatish z where z.kompaniya_id = p_kompaniya_id and z.holat = 'qabul'),
  a as (select q.id as asos, q.shartnoma_id as sh, a.id, a.muhr_zachet
          from sh join public.t2_sub_akt a on a.kompaniya_id = p_kompaniya_id and a.holat = 'qabul' and a.muhr_zachet is not null and a.muhr_shartnoma_id = sh.shartnoma_id
          join public.t2_qarz_asos q on q.kompaniya_id = p_kompaniya_id and q.operation_id = md5('sub_akt_qarz:' || a.id::text)::uuid)
  select a.asos, a.sh, 'muhr', a.muhr_zachet, null::date, 0 from a
  union all
  select a.asos, a.sh, 'tuzatish', a.muhr_zachet + sum(z.zachet_farq) over (partition by a.id order by z.raqam), (z.qaror_vaqti at time zone 'Asia/Tashkent')::date, z.raqam
    from a join public.t2_sub_akt_tuzatish z on z.sub_akt_id = a.id and z.holat = 'qabul'
$$;
select pg_temp.sub_yama('public._t2_bux_kerak_v4(bigint,boolean,jsonb)', array[
  array[$a$v_foiz numeric; v_bolak jsonb := '[]'::jsonb;$a$, $b$v_foiz numeric; v_bolak jsonb := '[]'::jsonb;
  -- Subpudrat foizini tuzatish aktlari (20270304140000): muhr, aktdan yozilgan avans, hali to'liq yozilmagan aktlar.
  v_muhr jsonb; v_olindi jsonb := '{}'::jsonb; v_kam jsonb := '{}'::jsonb; v_kalit_kam text; v_id text; v_maqsad numeric; k record;$b$],
  array[$a$  for r in
    with q as ($a$, $b$  select jsonb_object_agg(z.qarz_asos_id::text, z.summa) into v_muhr from public._t2_sub_tuzatish_bux_v1(p_kompaniya_id) z where z.tur = 'muhr';
  for r in
    with q as ($b$],
  array[$a$and q.kt_kod = v_zc_dt group by 1, 2, 3, 5, 6, 7
    )$a$, $b$and q.kt_kod = v_zc_dt group by 1, 2, 3, 5, 6, 7
      union all
      select 'chiqim', q.shartnoma_id, greatest(z.kun, q.sana), 3 + z.tartib, q.manba_id, q.kontragent_id, q.obyekt_id, z.summa
        from public._t2_sub_tuzatish_bux_v1(p_kompaniya_id) z
        join (select distinct on (x.manba_id) x.* from q x where x.manba_tur = 'qarz_ish' and x.kt_kod = v_zc_dt order by x.manba_id) q on q.manba_id = z.qarz_asos_id
       where v_muhr is not null and z.tur = 'tuzatish'
    )$b$],
  array[$a$    if r.tartib = 1 then v_ochiq := v_ochiq + r.jami; continue; end if;$a$, $b$    if v_muhr is not null and r.yon = 'chiqim' and v_zc_dt is not null and (r.tartib in (1, 3) or r.tartib > 3) then
      -- Tuzatish akti bor shartnoma: aktning ayirmasi foizdan emas, muhr va tasdiqlangan farqdan. Akt sanasida ochiq avans yetmasa qolgani avans ochilgan birinchi kuni yoziladi.
      if v_kalit_kam is distinct from v_kalit then v_kam := '{}'::jsonb; v_kalit_kam := v_kalit; end if;
      v_id := r.manba_id::text;
      if r.tartib = 1 then v_ochiq := v_ochiq + r.jami;
      elsif r.tartib > 3 or v_muhr ? v_id then
        v_maqsad := case when r.tartib > 3 then r.jami else (v_muhr ->> v_id)::numeric end;
        v_z := v_maqsad - coalesce((v_olindi ->> v_id)::numeric, 0);
        v_kam := v_kam - v_id;
        if v_z > 0 then v_kam := v_kam || jsonb_build_object(v_id, jsonb_build_object('z', v_z, 'k', r.kontragent_id, 'o', r.obyekt_id));
        elsif v_z < 0 then
          v_zachet := v_zachet || jsonb_build_array(jsonb_build_object('manba_tur', 'zachet_xarid', 'manba_id', r.manba_id, 'qism', 'asosiy', 'sana', r.sana,
            'dt_kod', v_zc_dt, 'kt_kod', v_zc_kt, 'summa', v_z, 'kontragent_id', r.kontragent_id, 'shartnoma_id', r.shartnoma_id, 'obyekt_id', r.obyekt_id));
          v_ochiq := v_ochiq - v_z; v_olindi := v_olindi || jsonb_build_object(v_id, v_maqsad);
        end if;
      end if;
      for k in select x.key, (x.value ->> 'z')::numeric as z, (x.value ->> 'k')::bigint as kid, (x.value ->> 'o')::bigint as oid from jsonb_each(v_kam) x order by x.key::bigint loop
        exit when v_ochiq <= 0;
        v_z := least(k.z, v_ochiq);
        v_zachet := v_zachet || jsonb_build_array(jsonb_build_object('manba_tur', 'zachet_xarid', 'manba_id', k.key::bigint, 'qism', 'asosiy', 'sana', r.sana,
          'dt_kod', v_zc_dt, 'kt_kod', v_zc_kt, 'summa', v_z, 'kontragent_id', k.kid, 'shartnoma_id', r.shartnoma_id, 'obyekt_id', k.oid));
        v_ochiq := v_ochiq - v_z; v_olindi := v_olindi || jsonb_build_object(k.key, coalesce((v_olindi ->> k.key)::numeric, 0) + v_z);
        v_kam := case when v_z = k.z then v_kam - k.key else jsonb_set(v_kam, array[k.key, 'z'], to_jsonb(k.z - v_z)) end;
      end loop;
      if r.tartib <> 3 or v_muhr ? v_id then continue; end if;
    end if;
    if r.tartib = 1 then v_ochiq := v_ochiq + r.jami; continue; end if;$b$]]);

revoke all on function public._t2_sub_tuzatish_qorovul(), public._t2_sub_tuzatish_akt_qorovul(), public._t2_sub_tuzatish_amal_v1(bigint), public._t2_sub_akt_hisob_bir_v1(bigint),
  public._t2_sub_tuzatish_farq_v1(bigint, numeric, numeric), public._t2_sub_tuzatish_hisob_v1(bigint, bigint, numeric, numeric), public._t2_sub_tuzatish_huquq_v1(bigint, bigint, text),
  public._t2_sub_oz_tuzatish_rad_v1(bigint, bigint, bigint), public._t2_sub_tuzatish_ol_v1(jsonb, bigint, bigint), public._t2_sub_tuzatish_bux_v1(bigint)
  from public, anon, authenticated, service_role;
revoke all on function public.t2_sub_akt_tuzatish_yubor_v1(bigint, bigint, bigint, numeric, numeric, text, boolean, uuid), public.t2_sub_akt_tuzatish_javob_v1(bigint, bigint, bigint, text, text)
  from public, anon, authenticated;
grant execute on function public.t2_sub_akt_tuzatish_yubor_v1(bigint, bigint, bigint, numeric, numeric, text, boolean, uuid), public.t2_sub_akt_tuzatish_javob_v1(bigint, bigint, bigint, text, text)
  to service_role;
commit;
