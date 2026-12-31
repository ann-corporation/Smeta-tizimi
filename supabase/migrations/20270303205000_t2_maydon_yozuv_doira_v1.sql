-- 20270303205000 — MAYDON YOZUVLARI: OBYEKT DOIRASI va naryad himoyasi. Mavjud 10 funksiyaga matn yamog'i (MYD belgilar orasida), yangi jadval yo'q (imzo jadvaliga bitta ustun).
--
-- NEGA (rol sikli sinovi, R-DOIRA-1, R-PRORAB-1, R-PRORAB-2, R-USTA-2):
--   1) bitta obyektga biriktirilgan prorab boshqa obyektga fakt, zayavka, naryad va M-29 chiqimi yoza olardi. Jurnal, davomat va propusk esa allaqachon rad etardi:
--      endi hammasi bir xil. NARYADNING HAR AMALI (bajarildi, qabul, narx, fakt, hisob, bekor) naryadning O'Z obyekti bo'yicha tekshiriladi, faqat berish emas;
--      boshqa obyekt naryadlari va ulardagi narxlar ro'yxatda, bitta naryadda va narxlar tarixida ham ko'rinmaydi. Istisno bitta: naryad o'ziga berilgan usta o'z hajmini
--      yozadi va o'z naryadini ko'radi. Qoida _t2_obyekt_doira_ok: BIRIKTIRILGAN obyekti yo'q ofis roli avvalgidek hammasiga yozadi. Boshqa kompaniya odami (subpudrat) uchun
--      hech narsa o'zgarmaydi - uni mavjud tekshiruvlar hal qiladi.
--   2) naryad ishchisi sifatida istalgan (begona kompaniyadagi) foydalanuvchi raqami yozilardi. Endi - faqat shu kompaniyaning faol a'zosi.
--   3) naryad qabulidagi ikki imzoni (usta va brigadir) bitta odam qo'ya olardi. Endi ikkinchisini boshqa odam qo'yadi; usta faqat usta, brigadir faqat brigadir o'rnida.
--      Imzo qo'yilgandan keyin hajm yoki narx o'zgarsa, imzo eski songa qo'yilgan bo'ladi: `mazmun` (imzo paytidagi hajm va narxlar izi) bilan solishtiriladi, ro'yxatda `ozgargan`
--      bo'lib chiqadi va shu o'rin qayta imzolanadi (eskisi auditda qoladi). Shu ustun qo'shilguncha qo'yilgan imzo uchun `ozgargan` - null (noma'lum).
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

alter table public.t2_maydon_naryad_imzo add column if not exists mazmun text;
comment on column public.t2_maydon_naryad_imzo.mazmun is 'Imzo paytidagi naryad satrlari (hajm, narx) izi; hozirgisidan farq qilsa imzo eskirgan.';

-- Naryadning imzolanadigan mazmuni: har satrning amaldagi hajmi va narxi. Holat, izoh yoki versiya o'zgarishi imzoni eskirtirmaydi; bajarilgan hajm o'zgarishsiz qabul qilinsa ham.
create or replace function public._t2_naryad_mazmun_v1(p_naryad_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select md5(coalesce(string_agg(concat_ws('|', q.id, trim_scale(coalesce(q.qabul_hajm, q.bajarilgan_hajm, q.hajm)), coalesce(trim_scale(q.usta_narx)::text, '-'), coalesce(trim_scale(q.usta_narx_birlik)::text, '-'),
    coalesce(trim_scale(q.koef)::text, '-')), ';' order by q.id), '')) from public.t2_naryad_qator q where q.naryad_id = p_naryad_id $$;
revoke all on function public._t2_naryad_mazmun_v1(bigint) from public, anon, authenticated;
grant execute on function public._t2_naryad_mazmun_v1(bigint) to service_role;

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
    -- Naryadning yaratishdan boshqa HAMMA amali: naryad o'qilgach, versiya va holat aytilishidan oldin.
    ('t2_naryad_yoz_v1(bigint,bigint,uuid,text,bigint,integer,jsonb)', $l$'code', 'NOT_FOUND'); end if;$l$,
      $l$'code', 'NOT_FOUND'); end if;/*MYD*/ if not (p_amal = 'bajarildi' and n.usta_foydalanuvchi_id is not distinct from p_actor_id) and public._t2_maydon_begona_obyekt_v1(p_actor_id, p_kompaniya_id, n.obyekt_id) then $l$ || rad),
    ('t2_naryad_usta_bajarildi_v1(bigint,bigint,uuid,bigint,integer,jsonb,boolean,text)', $l$'code', 'NOT_FOUND'); end if;$l$,
      $l$'code', 'NOT_FOUND'); end if;/*MYD*/ if n.usta_foydalanuvchi_id is distinct from p_actor_id and public._t2_maydon_begona_obyekt_v1(p_actor_id, p_kompaniya_id, n.obyekt_id) then $l$ || rad),
    ('t2_naryad_ol_v1(bigint,bigint,text,jsonb)', $l$and (v_all or n.usta_foydalanuvchi_id = p_actor_id)$l$,
      $l$and (v_all or n.usta_foydalanuvchi_id = p_actor_id)/*MYD*/ and (n.usta_foydalanuvchi_id is not distinct from p_actor_id or n.obyekt_id not in (select o.id from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and public._t2_maydon_begona_obyekt_v1(p_actor_id, p_kompaniya_id, o.id)))/*/MYD*/$l$),
    ('t2_naryad_ol_v1(bigint,bigint,text,jsonb)', $l$and (v_all or usta_foydalanuvchi_id = p_actor_id)$l$,
      $l$and (v_all or usta_foydalanuvchi_id = p_actor_id)/*MYD*/ and (usta_foydalanuvchi_id is not distinct from p_actor_id or not public._t2_maydon_begona_obyekt_v1(p_actor_id, p_kompaniya_id, obyekt_id))/*/MYD*/$l$),
    ('t2_naryad_ol_v1(bigint,bigint,text,jsonb)', $l$and n.holat in ('qabul', 'hisoblandi')$l$,
      $l$and n.holat in ('qabul', 'hisoblandi')/*MYD*/ and n.obyekt_id not in (select o.id from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and public._t2_maydon_begona_obyekt_v1(p_actor_id, p_kompaniya_id, o.id))/*/MYD*/$l$),
    ('t2_m29_bajar_v2(bigint,bigint,bigint,text,jsonb,uuid,boolean,boolean)', $l$'code', 'OBYEKT_BEGONA'); end if;$l$,
      $l$'code', 'OBYEKT_BEGONA'); end if;/*MYD*/ if public._t2_maydon_begona_obyekt_v1(p_actor_id, p_kompaniya_id, p_obyekt_id) then $l$ || rad),
    ('t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)', $l$  insert into public.t2_maydon_naryad_imzo (kompaniya_id,$l$,
      $l$/*MYD*/  if exists (select 1 from public.t2_maydon_naryad_imzo z where z.naryad_id = n.id and z.rol <> p_rol and z.imzoladi_actor_id = p_actor_id) then
    return jsonb_build_object('ok', false, 'code', 'IKKI_IMZO_BIR_ODAM', 'error', 'Siz bu naryadga imzo qo‘ygansiz. Ikkinchi imzoni boshqa odam qo‘yadi.');
  end if;
  if exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol'
       and ((a.rol = 'usta' and p_rol <> 'master') or (a.rol = 'brigadir' and p_rol <> 'brigadir'))) then
    return jsonb_build_object('ok', false, 'code', 'IMZO_ORNI_BOSHQA', 'error', 'Bu o‘rin sizniki emas: usta usta o‘rnida, brigadir brigadir o‘rnida imzolaydi.');
  end if;
  if v_old.id is not null then -- hajm yoki narx imzodan keyin o'zgargan: shu o'rin qayta imzolanadi, eskisi auditda qoladi
    delete from public.t2_maydon_naryad_imzo where id = v_old.id;
    perform public.t2_audit_yoz(p_kompaniya_id, 'maydon_naryad_imzo_eskirdi', 'maydon', n.obyekt_id,
      format('naryad=%s; rol=%s; eski_actor_id=%s; imzolangan=%s; actor_id=%s', n.id, p_rol, v_old.imzoladi_actor_id, v_old.imzolandi, p_actor_id), 'actor:' || p_actor_id, null);
  end if;
/*/MYD*/  insert into public.t2_maydon_naryad_imzo (kompaniya_id,$l$),
    ('t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)', $l$  if found then
    return public._t2_maydon_jurnal($l$, $l$  if found/*MYD*/ and (v_old.mazmun is null or v_old.mazmun = public._t2_naryad_mazmun_v1(n.id))/*/MYD*/ then
    return public._t2_maydon_jurnal($l$),
    ('t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)', $l$izoh, imzoladi_actor_id)
  values ($l$, $l$izoh, imzoladi_actor_id/*MYD*/, mazmun/*/MYD*/)
  values ($l$),
    ('t2_maydon_naryad_imzo_v1(bigint,bigint,uuid,bigint,text,text)', $l$n.versiya, v_izoh, p_actor_id) returning$l$, $l$n.versiya, v_izoh, p_actor_id/*MYD*/, public._t2_naryad_mazmun_v1(n.id)/*/MYD*/) returning$l$),
    ('t2_maydon_ol_v1(bigint,bigint,text,jsonb)', $l$'naryad_versiya', i.naryad_versiya, 'izoh', i.izoh$l$,
      $l$'naryad_versiya', i.naryad_versiya, 'izoh', i.izoh/*MYD*/, 'ozgargan', case when i.mazmun is not null then i.mazmun <> public._t2_naryad_mazmun_v1(i.naryad_id) end/*/MYD*/$l$),
    -- Imzo kutadigan naryadlar: naryad bitta odamga (odatda brigadirga) yoziladi, usta esa o'z ro'yxatida uni ko'rmasdi va imzolay olmasdi. Summa, narx va hajm yo'q.
    ('t2_maydon_ol_v1(bigint,bigint,text,jsonb)', $l$     where i.kompaniya_id = p_kompaniya_id and n.obyekt_id = v_obj;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'qatorlar', v_q$l$, $l$     where i.kompaniya_id = p_kompaniya_id and n.obyekt_id = v_obj;
    return jsonb_build_object('ok', true, 'bolim', p_bolim, 'qatorlar', v_q/*MYD*/, 'naryadlar', (select coalesce(jsonb_agg(jsonb_build_object('id', z.id, 'raqam', z.raqam, 'usta_nom', z.usta_nom, 'brigada', z.brigada, 'holat', z.holat,
      'ishlar', (select string_agg(distinct s.nom, ', ') from public.t2_naryad_qator s where s.naryad_id = z.id)) order by z.holat = 'bajarildi' desc, z.id desc), '[]'::jsonb)
      from (select y.* from public.t2_naryad y where y.kompaniya_id = p_kompaniya_id and y.obyekt_id = v_obj and (y.holat = 'bajarildi' -- imzo kutayotgani HAMMASI: eskisi yangilari ortida qolib ketmaydi
         or y.id in (select w.id from public.t2_naryad w where w.kompaniya_id = p_kompaniya_id and w.obyekt_id = v_obj and w.holat in ('qabul', 'hisoblandi') order by w.id desc limit 30))) z)/*/MYD*/$l$),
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
    if position(r.yangi in d) > 0 then continue; end if;
    if (length(d) - length(replace(d, r.langar, ''))) / length(r.langar) <> 1 then raise exception 'MYD langari bitta emas: %', r.f; end if;
    execute replace(d, r.langar, r.yangi);
  end loop;
end $p$;
commit;
