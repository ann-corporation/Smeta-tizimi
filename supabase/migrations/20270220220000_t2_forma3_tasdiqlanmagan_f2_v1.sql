-- FORMA 3 QORALAMASI TASDIQLANMAGAN F-2 DAN (egasi 2026-12-24: «tasdiqlanmaganidan ham qoralama yasashi mumkin qilishimiz kerak»).
--
-- Yaratish yo'li (t2_forma3_yarat_v1) tasdiqlanmagan F-2 ni allaqachon qabul qiladi (20270122000201). Shu migratsiya faqat ikki ish qiladi:
--   1) YAKUNIY YO'LNI YOPADI: ichida tasdiqlanmagan F-2 bor Forma 3 qoralamadan chiqmaydi, ESF olmaydi, topshiriq bilan berilmaydi.
--      Tekshiruv trigger darajasida: qaysi funksiya yozishidan qat'i nazar o'tmaydi.
--   2) O'QISHNI OCHADI: PTO o'zi yaratgan qoralamani ro'yxatda ko'radi va jamini ochganda qaytadan hisoblatadi (t2_forma3_dastlabki_v1).
--
-- PUL ARIFMETIKASI O'ZGARMAYDI: qoralama jami saqlanmaydi, har o'qishda mavjud yadrodan olinadi. Saqlanadigan jami avvalgidek faqat
-- tasdiqlangan F-2 lardan (20270212000300 triggerlari). «Oyiga bitta F-2» tekshiruvi va tasdiqlangan F-2 summasiga tegilmaydi.
-- Sverkadagi sotuv yozuvi (manba='sotuv') F-2 dan yig'ilmaydi, unga tegilmaydi. Orqaga qaytarish: .rollback.sql.
begin;

-- Forma 3 ga kirgan, lekin hali tasdiqlanmagan F-2 lar (bekor va almashtirilgani hisobga kirmaydi). Bo'sh massiv = hammasi tasdiqlangan.
create or replace function public._t2_forma3_tasdiqlanmagan_v1(p_forma3_id bigint, p_kompaniya_id bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  select coalesce(jsonb_agg(jsonb_build_object('akt_id', a.id, 'raqam', a.raqam, 'obyekt_id', a.obyekt_id, 'obyekt_nom', o.nom, 'oy', a.oy, 'holat', a.holat)
           order by o.nom, a.oy, a.id), '[]'::jsonb)
    from public.t2_forma3_akt b
    join public.t2_akt a on a.id = b.akt_id and a.kompaniya_id = p_kompaniya_id
    left join public.t2_obyekt o on o.id = a.obyekt_id
   where b.forma3_id = p_forma3_id and a.tur = 'f2' and a.holat not in ('tasdiqlangan', 'bekor')
     and coalesce(a.lifecycle_status, '') not in ('cancelled', 'superseded')
$fn$;
comment on function public._t2_forma3_tasdiqlanmagan_v1(bigint, bigint) is 'Forma 3 ichidagi tasdiqlanmagan F-2 lar. versiya: tarix — F-2 aktlar tarixiy hujjat.';

-- 1a) Forma 3 ning o'zi: holat, ESF va manba.
create or replace function public.t2_forma3_tasdiqlanmagan_trg()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $fn$
begin
  if old.manba = 'sotuv' then return new; end if;
  if not (
       (new.holat is distinct from old.holat and coalesce(new.holat, '') not in ('qoralama', 'bekor'))
    or new.manba is distinct from old.manba
    or (new.esf_tashqi_id is distinct from old.esf_tashqi_id and new.esf_tashqi_id is not null)
    -- Provayder javobi (webhook) oldin berilgan ESF ID bo'yicha keladi: bo'lib o'tgan voqea yoziladi. Yangi ESF shu yerda to'xtaydi.
    or (new.esf_holat is distinct from old.esf_holat and new.esf_holat in ('tayyor', 'yuborildi', 'qabul') and old.esf_tashqi_id is null)
  ) then return new; end if;
  if public._t2_forma3_tasdiqlanmagan_v1(new.id, new.kompaniya_id) <> '[]'::jsonb then
    raise exception 'FORMA3_F2_TASDIQLANMAGAN' using errcode = '55000', detail = 'Forma 3 ichida tasdiqlanmagan F-2 bor: qoralamaligicha qoladi.';
  end if;
  return new;
end $fn$;
drop trigger if exists t2_forma3_tasdiqlanmagan_trg on public.t2_forma3;
create trigger t2_forma3_tasdiqlanmagan_trg before update of holat, manba, esf_holat, esf_tashqi_id on public.t2_forma3
  for each row execute function public.t2_forma3_tasdiqlanmagan_trg();

-- 1b) Teskari yo'l: yakuniy yoki ESF li Forma 3 ga keyin tasdiqlanmagan F-2 qo'shib bo'lmaydi.
create or replace function public.t2_forma3_akt_tasdiqlanmagan_trg()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $fn$
begin
  if exists (
    select 1 from public.t2_forma3 f join public.t2_akt a on a.id = new.akt_id
     where f.id = new.forma3_id and f.manba <> 'sotuv' and a.tur = 'f2' and a.holat not in ('tasdiqlangan', 'bekor')
       and (coalesce(f.holat, '') not in ('qoralama', 'bekor') or f.esf_tashqi_id is not null or coalesce(f.esf_holat, '') in ('tayyor', 'yuborildi', 'qabul'))
  ) then raise exception 'FORMA3_F2_TASDIQLANMAGAN' using errcode = '55000', detail = 'Yakuniy Forma 3 ga tasdiqlanmagan F-2 qo''shilmaydi.'; end if;
  return new;
end $fn$;
drop trigger if exists t2_forma3_akt_tasdiqlanmagan_trg on public.t2_forma3_akt;
create trigger t2_forma3_akt_tasdiqlanmagan_trg before insert or update on public.t2_forma3_akt
  for each row execute function public.t2_forma3_akt_tasdiqlanmagan_trg();

-- 1c) Topshirish: matnida shu Forma 3 havolasi bor topshiriq berilmaydi (ikkala topshiriq berish funksiyasi shu jadvalga yozadi).
create or replace function public.t2_topshiriq_forma3_trg()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $fn$
begin
  if exists (
    select 1 from regexp_matches(new.matn, '/admin/nakopitelniy\?(?:\S*&)?forma3=(\d{1,18})', 'g') m
      join public.t2_forma3 f on f.id = m[1]::bigint and f.kompaniya_id = new.kompaniya_id and f.manba <> 'sotuv'
     where public._t2_forma3_tasdiqlanmagan_v1(f.id, f.kompaniya_id) <> '[]'::jsonb
  ) then raise exception 'FORMA3_F2_TASDIQLANMAGAN' using errcode = '55000', detail = 'Tasdiqlanmagan F-2 li Forma 3 topshirilmaydi.'; end if;
  return new;
end $fn$;
drop trigger if exists t2_topshiriq_forma3_trg on public.t2_topshiriq;
create trigger t2_topshiriq_forma3_trg before insert or update of matn on public.t2_topshiriq
  for each row when (new.matn like '%/admin/nakopitelniy?%forma3=%') execute function public.t2_topshiriq_forma3_trg();

-- 2) Mavjud funksiyalar: amaldagi ta'rifdan matn yamog'i, qayta qo'llash zararsiz, grantlar o'zgarmaydi.
do $p$
declare
  d text; x record;
begin
  for x in select * from (values
    ('public.t2_forma3_dastlabki_v1(bigint,bigint)', 'not in (''boss'',''superadmin'',''rahbar'',''bugalter'') then', 'not in (''boss'',''superadmin'',''rahbar'',''bugalter'',''pto'') then'),
    ('public.t2_forma3_shartnoma_royxat_v1(bigint,bigint)', 'not in (''boss'',''superadmin'',''rahbar'',''bugalter'') then', 'not in (''boss'',''superadmin'',''rahbar'',''bugalter'',''pto'') then'),
    -- ESF tugmasi tushunarli kod oladi (trigger baribir ushlaydi)
    ('public.t2_forma3_esf_holat_v1(bigint,bigint,text,text)', E'  update public.t2_forma3\n     set esf_holat = p_holat,',
      E'  if p_holat in (''tayyor'',''yuborildi'',''qabul'') and public._t2_forma3_tasdiqlanmagan_v1(p_forma3_id, v_komp) <> ''[]''::jsonb\n'
      || E'     and exists (select 1 from public.t2_forma3 where id = p_forma3_id and manba <> ''sotuv'') then\n'
      || E'    return jsonb_build_object(''ok'',false,''code'',''FORMA3_F2_TASDIQLANMAGAN'');\n  end if;\n'
      || E'  update public.t2_forma3\n     set esf_holat = p_holat,')
  ) v(fn, eski, yangi) loop
    d := pg_get_functiondef(x.fn::regprocedure);
    if position(x.yangi in d) > 0 then continue; end if;
    if length(d) - length(replace(d, x.eski, '')) <> length(x.eski) then raise exception 'FORMA3_TASDIQLANMAGAN: % langari topilmadi', x.fn; end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $p$;

-- Ro'yxat: har Forma 3 yonida tasdiqlanmagan F-2 lari. Qolgani 20270124000200 dagi bilan bir xil.
create or replace function public.t2_forma3_shartnoma_royxat_v2(p_shartnoma_id bigint, p_actor_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v jsonb := public.t2_forma3_shartnoma_royxat_v1(p_shartnoma_id, p_actor_id);
begin
  if v->>'ok' is distinct from 'true' then return v; end if;
  return v || jsonb_build_object('forma3lar', (select coalesce(jsonb_agg(r.q || jsonb_build_object('versiya', f.versiya,
    'f2_eskirgan', f.holat = 'qoralama' and coalesce(f.esf_holat, '') not in ('yuborildi', 'qabul')
      and f.f2_manba_versiya is distinct from public._t2_forma3_f2_versiya_v1(f.id, f.kompaniya_id),
    'tasdiqlanmagan', case when f.manba = 'sotuv' then '[]'::jsonb else public._t2_forma3_tasdiqlanmagan_v1(f.id, f.kompaniya_id) end) order by r.n), '[]'::jsonb)
    from jsonb_array_elements(v->'forma3lar') with ordinality r(q, n) join public.t2_forma3 f on f.id = (r.q->>'id')::bigint));
end $fn$;

revoke all on function public._t2_forma3_tasdiqlanmagan_v1(bigint, bigint), public.t2_forma3_tasdiqlanmagan_trg(),
  public.t2_forma3_akt_tasdiqlanmagan_trg(), public.t2_topshiriq_forma3_trg() from public, anon, authenticated;
grant execute on function public._t2_forma3_tasdiqlanmagan_v1(bigint, bigint) to service_role;

commit;
