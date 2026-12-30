-- 20270303204100 — MEHNAT MUHOFAZASI: OBYEKT DOIRASI. Mavjud 10 funksiyaga faqat doira tekshiruvi qo'shiladi (matn yamog'i, HSD belgilar orasida).
--
-- NEGA: bitta obyektga biriktirilgan odam (muhandis, prorab, usta, kuzatuvchi) mehnat muhofazasi bo'limida kompaniyaning HAMMA obyektini ko'rar va yozar edi:
--   funksiyalar faqat a'zolik va capability ni so'rardi. Tibbiy ko'rik muddati, tashxis va jabrlanuvchi ismi ham shu ro'yxatda, shuning uchun boshqa obyekt odamlari yopiladi.
-- QOIDA: doira boshqa hamma joydagi bilan bir xil - _t2_obyekt_doira_ok. Biriktirilgan obyekti yo'q ofis roli avvalgidek HAMMASINI ko'radi (o'zgarish yo'q).
--   Doirasi toraytirilgan odam: faqat o'z obyektlari, shu obyektlarga biriktirilgan odamlar va shularning yozuvlari.
-- Javob: begona obyekt/odam/yozuv - {ok:false, code:'OBYEKT_DOIRA'}. Hisob, matn, raqam va boshqa qoidalar o'zgarmaydi. Jadval yo'q. Talab: 20270212014300.

begin;
set local lock_timeout = '3s';

-- NULL - cheklanmagan (hamma obyekt ochiq); aks holda ko'rinadigan obyektlar (bo'sh massiv - hech biri).
create or replace function public._t2_hse_doira_v1(p_kompaniya_id bigint, p_actor_id bigint) returns bigint[]
language sql stable security definer set search_path = public, pg_temp as $$
  select case when bool_and(z.ochiq) then null else coalesce(array_agg(z.id) filter (where z.ochiq), '{}') end
    from (select o.id, coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id), false) ochiq from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id) z $$;

create or replace function public._t2_hse_kadr_doira_v1(p_kompaniya_id bigint, p_actor_id bigint, p_kadr_id bigint) returns boolean
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare d bigint[] := public._t2_hse_doira_v1(p_kompaniya_id, p_actor_id);
begin
  return d is null or exists (select 1 from public.t2_kadr_bog b where b.kadr_id = p_kadr_id and b.holat = 'faol' and b.obyekt_id = any (d));
end $$;
revoke all on function public._t2_hse_doira_v1(bigint, bigint) from public, anon, authenticated;
revoke all on function public._t2_hse_kadr_doira_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_hse_doira_v1(bigint, bigint) to service_role;
grant execute on function public._t2_hse_kadr_doira_v1(bigint, bigint, bigint) to service_role;

do $p$
declare
  r record; d text; n text;
  ob  constant text := $q$ /*HSD*/ if %s is not null and not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, %s), false) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if; /*/HSD*/$q$;
  odam constant text := $q$ /*HSD*/ if not public._t2_hse_kadr_doira_v1(p_kompaniya_id, p_actor_id, p_kadr_id) then return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if; /*/HSD*/$q$;
begin
  for r in select * from (values
    -- funksiya, langar (shu matndan KEYIN), qo'shiladigan tekshiruv
    ('public.t2_hr_hse_royxat_v1(bigint,bigint,bigint)', $l$array['document.read', 'hr.read']);$l$, format(ob, 'p_obyekt_id', 'p_obyekt_id')),
    ('public.t2_hr_hse_instruktaj_yoz_v1(bigint,bigint,uuid,bigint,text,date,text,text,bigint[])', $l$array['document.write']);$l$, format(ob, 'p_obyekt_id', 'p_obyekt_id')),
    ('public.t2_hr_hse_instruktaj_bekor_v1(bigint,bigint,uuid,bigint,text)', $l$'code', 'YOZUV_YOQ'); end if;$l$, format(ob, 'r.obyekt_id', 'r.obyekt_id')),
    ('public.t2_hse_kengaytma_v1(bigint,bigint,bigint,text)', $l$array['document.read', 'hr.read']);$l$, format(ob, 'p_obyekt_id', 'p_obyekt_id') || $q$ /*HSD*/ v_doira := public._t2_hse_doira_v1(p_kompaniya_id, p_actor_id); /*/HSD*/$q$),
    ('public.t2_hse_naryad_yoz_v1(bigint,bigint,uuid,bigint,text,text,text,text,date,date,text,text,text,jsonb,bigint[],text)', $l$array['document.write']);$l$, format(ob, 'p_obyekt_id', 'p_obyekt_id')),
    ('public.t2_hse_naryad_amal_v1(bigint,bigint,uuid,bigint,text,date,text,bigint[],boolean[])', $l$'code', 'NARYAD_YOQ'); end if;$l$, format(ob, 'n.obyekt_id', 'n.obyekt_id')),
    ('public.t2_hse_siz_yoz_v1(bigint,bigint,uuid,bigint,date,jsonb,boolean)', $l$'code', 'KADR_YOQ'); end if;$l$, odam),
    ('public.t2_hse_guvohnoma_yoz_v1(bigint,bigint,uuid,bigint,text,text,date,date,integer,text)', $l$'code', 'KADR_YOQ'); end if;$l$, odam),
    ('public.t2_hse_hodisa_yoz_v1(bigint,bigint,uuid,bigint,integer,jsonb)', $l$'code', 'OBYEKT_YOQ'); end if;$l$, format(ob, 'v_ob', 'v_ob') || format(ob, 'h.obyekt_id', 'h.obyekt_id')),
    ('public.t2_hse_chora_yoz_v1(bigint,bigint,uuid,bigint,jsonb)', $l$'code', 'CHORA_YOQ'); end if;$l$, format(ob, 'c.obyekt_id', 'c.obyekt_id'))
  ) v(f, langar, qosh) loop
    d := pg_get_functiondef(r.f::regprocedure);
    if position('/*HSD*/' in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, r.langar, ''))) / length(r.langar) <> 1 then raise exception 'HSD langari bitta emas: %', r.f; end if;
    n := replace(d, r.langar, r.langar || r.qosh);

    if r.f like '%t2_hr_hse_royxat_v1%' then
      n := replace(n, $l$where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor'), '[]'::jsonb),$l$,
                      $l$where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor'/*HSD*/ and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, o.id)/*/HSD*/), '[]'::jsonb),$l$);
      if (length(n) - length(replace(n, '/*HSD*/', ''))) / 7 <> 2 then raise exception 'HSD royxat: obyektlar langari topilmadi'; end if;
    elsif r.f like '%t2_hse_kengaytma_v1%' then
      n := replace(n, 'v_choralar jsonb;', 'v_choralar jsonb;/*HSD*/ v_doira bigint[];/*/HSD*/');
      -- choralar, naryadlar, hodisalar: uchalasida ham bir xil shart.
      n := replace(n, '(p_obyekt_id is null or x.obyekt_id = p_obyekt_id)', '(p_obyekt_id is null or x.obyekt_id = p_obyekt_id)/*HSD*/ and (v_doira is null or x.obyekt_id = any (v_doira))/*/HSD*/');
      n := replace(n, $l$b.obyekt_id = p_obyekt_id and b.holat = 'faol'))$l$,
                      $l$b.obyekt_id = p_obyekt_id and b.holat = 'faol'))/*HSD*/ and (v_doira is null or exists (select 1 from public.t2_kadr_bog b where b.kadr_id = k.id and b.holat = 'faol' and b.obyekt_id = any (v_doira)))/*/HSD*/$l$);
      n := replace(n, $l$from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor'$l$,
                      $l$from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.holat <> 'bekor'/*HSD*/ and (v_doira is null or o.id = any (v_doira))/*/HSD*/$l$);
      if (length(n) - length(replace(n, '/*HSD*/', ''))) / 7 <> 8 then raise exception 'HSD kengaytma: langarlardan biri topilmadi (%)', (length(n) - length(replace(n, '/*HSD*/', ''))) / 7; end if;
    elsif r.f like '%t2_hse_chora_yoz_v1%' then
      -- Yangi chora: manbasi (hodisa, naryad, tekshiruv) aniqlangan obyekt bo'yicha.
      n := replace(n, $l$v_matn := public._t2_hse_matn_v1(p, 'matn', 500);$l$, ltrim(format(ob, 'v_ob', 'v_ob')) || $l$ v_matn := public._t2_hse_matn_v1(p, 'matn', 500);$l$);
      if (length(n) - length(replace(n, '/*HSD*/', ''))) / 7 <> 2 then raise exception 'HSD chora: yangi chora langari topilmadi'; end if;
    end if;
    execute n;
  end loop;

  -- Storno: uch jadval uchun bitta tekshiruv (update dan oldin).
  d := pg_get_functiondef('public.t2_hse_bekor_v1(bigint,bigint,uuid,text,bigint,text)'::regprocedure);
  if position('/*HSD*/' in d) = 0 then
    n := replace(d, $l$'code', 'SABAB_KERAK'); end if;$l$, $l$'code', 'SABAB_KERAK'); end if;$l$ || $q$ /*HSD*/ if (p_jadval = 'hodisa' and exists (select 1 from public.t2_hse_hodisa z where z.id = p_id and z.kompaniya_id = p_kompaniya_id and not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, z.obyekt_id), false)))
      or (p_jadval = 'siz' and exists (select 1 from public.t2_hse_siz z where z.id = p_id and z.kompaniya_id = p_kompaniya_id and not public._t2_hse_kadr_doira_v1(p_kompaniya_id, p_actor_id, z.kadr_id)))
      or (p_jadval = 'guvohnoma' and exists (select 1 from public.t2_hse_guvohnoma z where z.id = p_id and z.kompaniya_id = p_kompaniya_id and not public._t2_hse_kadr_doira_v1(p_kompaniya_id, p_actor_id, z.kadr_id))) then
      return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA'); end if; /*/HSD*/$q$);
    if n = d then raise exception 'HSD bekor: langar topilmadi'; end if;
    execute n;
  end if;
end $p$;
commit;
