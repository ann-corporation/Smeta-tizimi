-- 20270303205000 — MAYDON YOZUVLARI: OBYEKT DOIRASI va naryad himoyasi. Mavjud 7 funksiyaga matn yamog'i (MYD belgilar orasida), jadval yo'q.
--
-- NEGA (rol sikli sinovi, R-DOIRA-1, R-PRORAB-1, R-PRORAB-2, R-USTA-2):
--   1) bitta obyektga biriktirilgan prorab boshqa obyektga fakt, zayavka, naryad va M-29 chiqimi yoza olardi. Jurnal, davomat va propusk esa allaqachon rad etardi:
--      endi hammasi bir xil. Qoida _t2_obyekt_doira_ok: BIRIKTIRILGAN obyekti yo'q ofis roli avvalgidek hammasiga yozadi. Boshqa kompaniya odami (subpudrat) uchun
--      hech narsa o'zgarmaydi - uni mavjud tekshiruvlar hal qiladi.
--   2) naryad ishchisi sifatida istalgan (begona kompaniyadagi) foydalanuvchi raqami yozilardi. Endi - faqat shu kompaniyaning faol a'zosi.
--   3) naryad qabulidagi ikki imzoni (usta va brigadir) bitta odam qo'ya olardi. Endi ikkinchisini boshqa odam qo'yadi; usta faqat usta, brigadir faqat brigadir o'rnida.
--   4) prorab smetada yo'q ishni FAKT bilan yoza olmasdi (rol ro'yxati eski), garchi fakt.write va smeta.write bor. Endi t2_fakt_smetadan_tashqari_v1 orqali - faqat
--      QO'SHIMCHA ish (zamena, resurs va katalog emas), narxsiz: qator «СМЕТАДАН ТАШҚАРИ ИШЛАР» bo'limiga yoki ko'rsatilgan bo'limga qo'shimcha belgisi bilan tushadi, narxini PTO qo'yadi.
--      Asl smeta qatori o'zgarmaydi. t2_addrepl_execute_v1 ni prorab to'g'ridan-to'g'ri yoki boshqa oyna orqali chaqira olmaydi (chaqiruvchi funksiya tekshiriladi).
-- Pul hisobi o'zgarmaydi. Ombor kirimi (t2_skladga_yozish) aktorni bilmaydi - uning doirasi shlyuzda (functions/api/sb-yoz.ts).

begin;
set local lock_timeout = '3s';

-- Shu kompaniya a'zosi, lekin obyekt uning doirasida emas. A'zo bo'lmagan aktor uchun false: bu tekshiruv boshqa himoyaning o'rnini bosmaydi va uni kengaytirmaydi ham.
create or replace function public._t2_maydon_begona_obyekt_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint) returns boolean
language sql stable security definer set search_path = public, pg_temp as $$
  select exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol')
     and not coalesce(public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id), false) $$;
revoke all on function public._t2_maydon_begona_obyekt_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public._t2_maydon_begona_obyekt_v1(bigint, bigint, bigint) to service_role;

do $p$
declare r record; d text;
  rad constant text := $q$return jsonb_build_object('ok', false, 'code', 'OBYEKT_DOIRA', 'error', 'Bu obyekt sizga biriktirilmagan. Rahbaringizga ayting.'); end if;/*/MYD*/$q$;
begin
  for r in select * from (values
    -- funksiya, langar, o'rniga
    ('t2_fakt_yoz_v2(bigint,date,jsonb,bigint,uuid,text,text,text)', $l$if p_operation_id is null then return jsonb_build_object('ok',false,'code','OPERATION_ID_REQUIRED'); end if;$l$,
      $l$/*MYD*/ if public._t2_maydon_begona_obyekt_v1(p_actor_id, v_kompaniya_id, p_obyekt_id) then $l$ || rad || $l$if p_operation_id is null then return jsonb_build_object('ok',false,'code','OPERATION_ID_REQUIRED'); end if;$l$),
    ('t2_zayavka_sorov_v1(bigint,bigint,bigint,text,numeric,text,date,text,uuid)', $l$'code', 'OBYEKT_BEGONA'); end if;$l$,
      $l$'code', 'OBYEKT_BEGONA'); end if;/*MYD*/ if public._t2_maydon_begona_obyekt_v1(p_actor_id, p_kompaniya_id, p_obyekt_id) then $l$ || rad),
    ('t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', $l$    v_nom := left(btrim(coalesce(p_yuk ->> 'usta_nom', '')), 200);$l$,
      $l$/*MYD*/    if public._t2_maydon_begona_obyekt_v1(p_actor_id, p_kompaniya_id, v_obyekt) then $l$ || rad || $l$/*MYD*/
    if nullif(p_yuk ->> 'usta_foydalanuvchi_id', '') is not null and not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.holat = 'faol'
         and a.foydalanuvchi_id = public._t2_naryad_son(p_yuk -> 'usta_foydalanuvchi_id')::bigint) then
      return jsonb_build_object('ok', false, 'code', 'USTA_BEGONA', 'error', 'Tanlangan odam bu kompaniyada ishlamaydi.');
    end if;
/*/MYD*/    v_nom := left(btrim(coalesce(p_yuk ->> 'usta_nom', '')), 200);$l$),
    ('t2_m29_bajar_v2(bigint,bigint,bigint,text,jsonb,uuid,boolean,boolean)', $l$'code', 'OBYEKT_BEGONA'); end if;$l$,
      $l$'code', 'OBYEKT_BEGONA'); end if;/*MYD*/ if public._t2_maydon_begona_obyekt_v1(p_actor_id, p_kompaniya_id, p_obyekt_id) then $l$ || rad),
    ('t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)', $l$  insert into public.t2_maydon_naryad_imzo (kompaniya_id,$l$,
      $l$/*MYD*/  if exists (select 1 from public.t2_maydon_naryad_imzo z where z.naryad_id = n.id and z.imzoladi_actor_id = p_actor_id) then
    return jsonb_build_object('ok', false, 'code', 'IKKI_IMZO_BIR_ODAM', 'error', 'Siz bu naryadga imzo qo‘ygansiz. Ikkinchi imzoni boshqa odam qo‘yadi.');
  end if;
  if exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol'
       and ((a.rol = 'usta' and p_rol <> 'master') or (a.rol = 'brigadir' and p_rol <> 'brigadir'))) then
    return jsonb_build_object('ok', false, 'code', 'IMZO_ORNI_BOSHQA', 'error', 'Bu o‘rin sizniki emas: usta usta o‘rnida, brigadir brigadir o‘rnida imzolaydi.');
  end if;
/*/MYD*/  insert into public.t2_maydon_naryad_imzo (kompaniya_id,$l$),
    ('t2_addrepl_execute_v1(jsonb)', $l$ role_name := public.t2_actor_kompaniya_azo_tekshir(c,a);$l$,
      $l$ role_name := public.t2_actor_kompaniya_azo_tekshir(c,a);/*MYD*/
 if role_name = 'prorab' then
   -- Faqat «smetadan tashqari ish faktini yozish» ichidan va faqat narxsiz qo'shimcha ish; tekshirilgach pastdagi rol ro'yxatidan o'tadi.
   declare v_ctx text;
   begin
     get diagnostics v_ctx = pg_context;
     if mode = 'additional' and coalesce((regexp_match(v_ctx, '\nPL/pgSQL function (?:public\.)?([A-Za-z0-9_]+)\('))[1], '') = 't2_fakt_smetadan_tashqari_v1' then role_name := 'pto'; end if;
   end;
 end if;/*/MYD*/$l$),
    -- Bazada bu funksiyaning ikki ko'rinishi uchraydi (repo matni va serverdagi yangiroq matn: rol ro'yxatidan keyin fakt.write ham so'raladi), langar ikkalasida bitta.
    ('t2_fakt_smetadan_tashqari_v1(bigint,bigint,bigint,text,bigint,bigint,text,text,text,numeric,date,text,jsonb,bigint,boolean,uuid,integer)', $l$if v_rol not in ('admin', 'superadmin', 'boss', 'director', 'pto')$l$,
      $l$/*MYD*/ if public._t2_maydon_begona_obyekt_v1(p_actor_id, p_kompaniya_id, p_obyekt_id) then $l$ || rad || $l$/*MYD*/
  if v_rol = 'prorab' then
    if p_command = 'additional' and coalesce(jsonb_array_length(p_resurslar), 0) = 0 and p_ish_turi_id is null and not coalesce(p_katalogga_saqla, false)
       and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'fakt.write') and public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'smeta.write') then v_rol := 'pto';
    else return jsonb_build_object('ok', false, 'code', 'WRITE_ROLE_REQUIRED'); end if;
  end if;
/*/MYD*/if v_rol not in ('admin', 'superadmin', 'boss', 'director', 'pto')$l$)
  ) v(f, langar, yangi) loop
    d := pg_get_functiondef(('public.' || r.f)::regprocedure);
    if position('/*MYD*/' in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, r.langar, ''))) / length(r.langar) <> 1 then raise exception 'MYD langari bitta emas: %', r.f; end if;
    execute replace(d, r.langar, r.yangi);
  end loop;
end $p$;
commit;
