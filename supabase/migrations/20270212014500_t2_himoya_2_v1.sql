-- 20270212014500_t2_himoya_2_v1 — ikkinchi himoya paketi (20270212013900 davomi). Pul arifmetikasi O'ZGARMAYDI. Applied: YO'Q (L0 qo'llaydi).
--
-- 1. Trigger funksiyalari t2_ozi_royxat_shaxsiy_trg_v1, t2_shartnoma_bog_izchil_trg: EXECUTE public/anon/authenticated dan olinadi.
--    Trigger ishga tushishiga ta'siri yo'q (Postgres EXECUTE ni trigger yaratilganda tekshiradi, har qatorda emas).
-- 2. t2_shartnoma_karta, t2_grafik_kalendar, t2_sorov_hujjat: to'g'ridan yozish (INSERT/UPDATE/DELETE/TRUNCATE) olinadi —
--    public, anon, authenticated VA service_role dan. Nega service_role dan ham xavfsiz: uchala yozuvchi RPC
--    (t2_shartnoma_karta_saqla_v1, t2_grafik_kalendar_saqla_v1, t2_sorov_saqla_v1) SECURITY DEFINER — jadvalga funksiya EGASI nomidan
--    yozadi; service_role ga faqat EXECUTE kerak. FK cascade ham jadval egasi nomidan ishlaydi. Repoda (functions, src, mcp) bu
--    jadvallarga to'g'ridan murojaat yo'q. service_role huquqi Supabase default privileges dan kelgan (20270212012100 faqat SELECT
--    nazarda tutgan — uning ACC4 tekshiruvi shu sabab yiqilgan). SELECT o'zgarmaydi. Migratsiya bu shartlarni o'zi tekshiradi.
-- 3. t2_tolov_yoz_v2(p_actor_id, ...) — t2_tolov_yoz + ichki a'zolik va financial.write. Yozish mantig'i takrorlanmaydi (v1 chaqiriladi).
-- 4. t2_aosr_yoz_v3(p_actor_id, ...) — t2_aosr_yoz_v2 + ichki a'zolik va document.write.
-- 5. Takror (operation_id) qidiruvi endi doirali: t2_tolov_yoz (kompaniya + shartnoma + obyekt), t2_akt_yarat, t2_akt_yarat_v2, t2_aosr_yoz_v2
--    (kompaniya + obyekt). operation_id boshqa doirada band bo'lsa — code OPERATION_ID_BAND, begona hujjat id si QAYTMAYDI.
--    t2_fakt_yoz_v2 / t2_fakt_yoz takrori t2_akt_yarat orqali o'tadi — shu bilan yopiladi.
-- 6. Eski yo'l t2_akt_yarat (tur='f2'): yangi yo'ldagi ikki qoida — F2_OY_HUJJAT_BOR va F2_MANFIY_ORTIQ — 20270212014400 yordamchilari orqali
--    (to_regprocedure; yordamchi yo'q bo'lsa avvalgidek). Eski yo'l storno belgisini saqlamaydi va tekshirmaydi, shuning uchun yukdagi belgi
--    istisno bermaydi. t2_akt_yarat_v2 ichidan chaqirilganda qoida qayta qo'llanmaydi: v2 uni o'zi (storno istisnosi bilan) tekshirgan;
--    chaqiruvchi PG_CONTEXT dan olinadi (20270212013900 dagi usul — PostgREST chaqiruvchisi soxtalashtira olmaydi).
--
-- Usul: 20270212014400 dagi langar usuli. Jonli tana md5 si ma'lum asosga teng bo'lishi SHART (aks holda EXCEPTION):
--     t2_tolov_yoz    75cef3f6af14e9a4ab200a2a86540a0e  (20270212013900)
--     t2_aosr_yoz_v2  c58be09c3fc257377f96f70c15e03ad5  (20270212013900)
--     t2_akt_yarat    aab0d084641a854911e0d0ca1f2bd667  (prod 22.12)
--     t2_akt_yarat_v2 c74359b92bf37a2d80b04148f4517a34  (20270212013900) yoki a92b7e24bc1d1d80a45d1dd67a8ef2fd (20270212014400 dan keyin)
--   Tartib: 20270212014400 bu migratsiyadan OLDIN qo'llanadi (u yamalmagan t2_akt_yarat_v2 ni kutadi).
--   Blok «himoya_2_20270212014500 BOSH» ... «OXIR» orasida; rollback uni olib tashlab md5 asosga qaytganini tekshiradi.
-- Yangi jadval/ustun/indeks yo'q. Ma'lumot yozilmaydi.

begin;

-- 1. Trigger funksiyalari.
revoke execute on function public.t2_ozi_royxat_shaxsiy_trg_v1() from public, anon, authenticated;
revoke execute on function public.t2_shartnoma_bog_izchil_trg() from public, anon, authenticated;

-- 2. Jadvallarga to'g'ridan yozish.
do $jadval$
declare r record; v_f pg_proc;
begin
  for r in select * from (values
      ('public.t2_shartnoma_karta', 'public.t2_shartnoma_karta_saqla_v1(bigint,bigint,bigint,jsonb,integer,uuid)'),
      ('public.t2_grafik_kalendar', 'public.t2_grafik_kalendar_saqla_v1(bigint,bigint,bigint,jsonb,integer,uuid)'),
      ('public.t2_sorov_hujjat',    'public.t2_sorov_saqla_v1(bigint,bigint,text,jsonb,integer)')) t(jadval, yozuvchi)
  loop
    if to_regclass(r.jadval) is null then raise exception 'HIMOYA_2: % jadvali yo''q', r.jadval; end if;
    select p.* into v_f from pg_proc p where p.oid = to_regprocedure(r.yozuvchi);
    if not found then raise exception 'HIMOYA_2: yozuvchi % yo''q', r.yozuvchi; end if;
    if not v_f.prosecdef or pg_get_userbyid(v_f.proowner) in ('service_role', 'anon', 'authenticated') then
      raise exception 'HIMOYA_2: % egasi nomidan yozmaydi — huquq olinmaydi', r.yozuvchi;
    end if;
    execute format('revoke insert, update, delete, truncate on table %s from public, anon, authenticated, service_role', r.jadval);
    if not has_table_privilege(v_f.proowner, r.jadval, 'insert') or not has_table_privilege(v_f.proowner, r.jadval, 'update') then
      raise exception 'HIMOYA_2: % egasi endi % ga yoza olmaydi', r.yozuvchi, r.jadval;
    end if;
  end loop;
end $jadval$;

-- 3. Eski F-2 yo'li uchun qoidalar (rad javobi yoki NULL). Hisob yo'q: yordamchilar 20270212014400 dan.
create or replace function public._t2_f2_eski_yol_rad_v1(p_obyekt_id bigint, p_oy date, p_qatorlar jsonb, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare v jsonb; v_q jsonb;
begin
  if to_regprocedure('public._t2_f2_oy_hujjat_bor_v1(bigint,date,uuid)') is not null then
    -- Lock kaliti t2_akt_yarat_v2 dagi bilan bir xil: ikki yo'l bir vaqtda ikki hujjat yaratmaydi.
    perform pg_advisory_xact_lock(hashtextextended('t2_f2_oy:' || p_obyekt_id || ':' || to_char(p_oy, 'YYYY-MM'), 0));
    v := public._t2_f2_oy_hujjat_bor_v1(p_obyekt_id, p_oy, p_operation_id);
    if v is not null then
      return jsonb_build_object('ok', false, 'code', 'F2_OY_HUJJAT_BOR', 'sabab', 'oy_hujjat',
        'xabar', format('Bu obyektda %s oy uchun F-2 allaqachon bor (akt #%s). Obyekt x oy = bitta F-2: mavjud hujjatni oching va o''sha yerda tahrirlang.', v->>'oy', v->>'akt_id'),
        'mavjud_akt_id', (v->>'akt_id')::bigint, 'mavjud', v);
    end if;
  end if;
  if to_regprocedure('public._t2_f2_manfiy_ortiq_v1(jsonb,bigint)') is not null then
    -- Eski yuk kaliti «hajm»; bitta qator bir necha marta kelsa yig'indisi tekshiriladi. Boshqa kalit (storno belgisi) o'tkazilmaydi.
    select jsonb_agg(jsonb_build_object('qator_id', k.qid, 'certified_quantity', k.h) order by k.n) into v_q
      from (select e.x->>'qator_id' as qid, sum(public.t2_son(e.x->>'hajm')) as h, min(e.n) as n
              from jsonb_array_elements(p_qatorlar) with ordinality e(x, n) group by 1) k;
    v := public._t2_f2_manfiy_ortiq_v1(v_q, p_obyekt_id);
    if v is not null then
      return jsonb_build_object('ok', false, 'code', 'F2_MANFIY_ORTIQ', 'sabab', 'manfiy',
        'xabar', format('Belgisiz minus qator tasdiqlangan hajmdan ko''p kamaytiradi: qator #%s, so''ralgan %s, tasdiqlangan %s (natija 0 dan past bo''lmaydi). Storno qiling yoki minusni kamaytiring.', v->0->>'qator_id', v->0->>'soralgan', v->0->>'mavjud'),
        'qatorlar', v);
    end if;
  end if;
  return null;
end $function$;
revoke all on function public._t2_f2_eski_yol_rad_v1(bigint, date, jsonb, uuid) from public, anon, authenticated;
-- t2_akt_yarat SECURITY INVOKER: service_role (shlyuz, GAS) nomidan ishlaydi.
grant execute on function public._t2_f2_eski_yol_rad_v1(bigint, date, jsonb, uuid) to service_role;
comment on function public._t2_f2_eski_yol_rad_v1(bigint, date, jsonb, uuid) is 'Eski t2_akt_yarat (tur=f2): F2_OY_HUJJAT_BOR / F2_MANFIY_ORTIQ rad javobi yoki NULL. himoya_2_20270212014500';

-- 4. Langar yamoqlari.
create temp table _himoya2_acl on commit drop as
  select p.oid, p.proacl::text as acl, p.proowner, p.prosecdef, p.proconfig::text as cfg, obj_description(p.oid, 'pg_proc') as izoh
    from pg_proc p
   where p.oid in (to_regprocedure('public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)'),
                   to_regprocedure('public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)'),
                   to_regprocedure('public.t2_akt_yarat(bigint,text,date,jsonb,text,uuid,text,text,boolean)'),
                   to_regprocedure('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)'));

do $yamoq$
declare r record; d text; h text; n int; v_langar text;
begin
  for r in select * from (values
    ('public.t2_tolov_yoz(bigint,numeric,text,date,bigint,text,uuid,bigint,text,text)',
     array['75cef3f6af14e9a4ab200a2a86540a0e'],
     $l$  if p_operation_id is not null then
    select id into v_bor from t2_tolov where operation_id = p_operation_id;
$l$,
     $q$  -- himoya_2_20270212014500 BOSH: takror faqat shu kompaniya + shartnoma + obyekt doirasida; begona to'lov id si qaytmaydi.
  if p_operation_id is not null and exists (select 1 from t2_tolov where operation_id = p_operation_id) then
    select s.kompaniya_id into v_sh_komp from t2_shartnoma s where s.id = p_shartnoma_id;
    if v_sh_komp is null or coalesce(p_kompaniya_id, v_sh_komp) <> v_sh_komp
       or not exists (select 1 from t2_tolov t where t.operation_id = p_operation_id and t.kompaniya_id = v_sh_komp
                         and t.shartnoma_id = p_shartnoma_id and t.obyekt_id is not distinct from p_obyekt_id) then
      return jsonb_build_object('ok', false, 'sabab', 'operation_id', 'code', 'OPERATION_ID_BAND',
        'xabar', 'Bu operation_id boshqa yozuvga tegishli — yangi operation_id bilan qayta yuboring');
    end if;
    v_actor := (regexp_match(coalesce(p_kim, ''), '^(?:mcp:)?actor:([0-9]+)$'))[1]::bigint;
    if v_actor is not null then
      perform public.t2_actor_kompaniya_azo_tekshir(v_sh_komp, v_actor);
      perform public.t2_require_permission_v2(v_sh_komp, v_actor, 'financial.write');
    end if;
  end if;
  -- himoya_2_20270212014500 OXIR
$q$),
    ('public.t2_aosr_yoz_v2(bigint,bigint,jsonb,bigint,integer,uuid,text)',
     array['c58be09c3fc257377f96f70c15e03ad5'],
     $l$  select id into v_id from t2_aosr where operation_id = p_operation_id;
$l$,
     $q$  -- himoya_2_20270212014500 BOSH: takror faqat shu kompaniya + obyekt doirasida; begona akt id si qaytmaydi.
  if exists (select 1 from t2_aosr where operation_id = p_operation_id) then
    select a.id into v_id from t2_aosr a
     where a.operation_id = p_operation_id and a.obyekt_id = p_obyekt_id and coalesce(a.kompaniya_id, v_komp) = v_komp
     order by a.id limit 1;
    if v_id is not null then return jsonb_build_object('ok', true, 'id', v_id, 'takror', true); end if;
    return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND',
      'error', 'Bu operation_id boshqa yozuvga tegishli — yangi operation_id bilan qayta yuboring');
  end if;
  -- himoya_2_20270212014500 OXIR
$q$),
    ('public.t2_akt_yarat(bigint,text,date,jsonb,text,uuid,text,text,boolean)',
     array['aab0d084641a854911e0d0ca1f2bd667'],
     $l$    select id into v_bor from t2_akt where operation_id = p_operation_id;
    if found then
$l$,
     $q$    -- himoya_2_20270212014500 BOSH: takror faqat shu kompaniya + obyekt doirasida; begona akt id si qaytmaydi.
    if exists (select 1 from t2_akt a left join t2_obyekt o on o.id = p_obyekt_id
                where a.operation_id = p_operation_id
                  and (a.obyekt_id is distinct from p_obyekt_id
                       or coalesce(a.kompaniya_id, o.kompaniya_id) is distinct from o.kompaniya_id)) then
      return jsonb_build_object('ok', false, 'sabab', 'operation_id', 'code', 'OPERATION_ID_BAND',
        'xabar', 'Bu operation_id boshqa hujjatga tegishli — yangi operation_id bilan qayta yuboring');
    end if;
    -- himoya_2_20270212014500 OXIR
$q$),
    ('public.t2_akt_yarat(bigint,text,date,jsonb,text,uuid,text,text,boolean)',
     null,
     $l$      select id into v_bor from t2_akt where operation_id = p_operation_id;
      if found then
$l$,
     $q$      -- himoya_2_20270212014500 BOSH: poyga zaxirasi ham shu doirada.
      if exists (select 1 from t2_akt a where a.operation_id = p_operation_id
                    and (a.obyekt_id is distinct from p_obyekt_id or coalesce(a.kompaniya_id, v_komp) is distinct from v_komp)) then
        return jsonb_build_object('ok', false, 'sabab', 'operation_id', 'code', 'OPERATION_ID_BAND',
          'xabar', 'Bu operation_id boshqa hujjatga tegishli — yangi operation_id bilan qayta yuboring');
      end if;
      -- himoya_2_20270212014500 OXIR
$q$),
    ('public.t2_akt_yarat(bigint,text,date,jsonb,text,uuid,text,text,boolean)',
     null,
     $l$  v_actor := (regexp_match(coalesce(p_kim,''), '^actor:(\d+)$'))[1]::bigint;
$l$,
     $q$  -- himoya_2_20270212014500 BOSH: eski F-2 yo'li — yangi yo'l qoidalari (t2_akt_yarat_v2 o'zi tekshirgan, qayta tekshirilmaydi).
  if p_tur = 'f2' then
    declare v_ctx text; v_rad jsonb; begin
      get diagnostics v_ctx = pg_context;
      if coalesce((regexp_match(v_ctx, '\nPL/pgSQL function (?:public\.)?([A-Za-z0-9_]+)\('))[1], '') <> 't2_akt_yarat_v2' then
        v_rad := public._t2_f2_eski_yol_rad_v1(p_obyekt_id, p_oy, p_qatorlar, p_operation_id);
        if v_rad is not null then return v_rad; end if;
      end if;
    end;
  end if;
  -- himoya_2_20270212014500 OXIR
$q$),
    ('public.t2_akt_yarat_v2(bigint,date,jsonb,bigint,text,uuid,text)',
     array['c74359b92bf37a2d80b04148f4517a34', 'a92b7e24bc1d1d80a45d1dd67a8ef2fd'],
     $l$  select id into v_bor from public.t2_akt where operation_id = p_operation_id;
$l$,
     $q$  -- himoya_2_20270212014500 BOSH: takror faqat shu kompaniya + obyekt doirasida; begona akt id si qaytmaydi.
  if exists (select 1 from public.t2_akt a where a.operation_id = p_operation_id
                and (a.obyekt_id is distinct from p_obyekt_id or coalesce(a.kompaniya_id, v_komp) is distinct from v_komp)) then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND',
      'xabar', 'Bu operation_id boshqa hujjatga tegishli — yangi operation_id bilan qayta yuboring');
  end if;
  -- himoya_2_20270212014500 OXIR
$q$)) t(sig, asos, langar, qosh)
  loop
    if to_regprocedure(r.sig) is null then raise exception 'HIMOYA_2: % bazada yo''q', r.sig; end if;
    d := pg_get_functiondef(to_regprocedure(r.sig));
    if position(chr(13) in d) > 0 then raise exception 'HIMOYA_2: % tanasida CR bor — langar usuli ishlamaydi', r.sig; end if;
    if r.asos is not null then
      if position('himoya_2_20270212014500' in d) > 0 then raise exception 'HIMOYA_2: % allaqachon yamalgan', r.sig; end if;
      h := md5(regexp_replace(substring(d from '\$[a-z_]*\$(.*)\$[a-z_]*\$'), '\s+', '', 'g'));
      if not (h = any (r.asos)) then
        raise exception 'HIMOYA_2: % jonli tanasi ma''lum asosdan farq qiladi (md5 %, kutilgan %) — migratsiyani yangi tanaga qayta asoslang', r.sig, h, r.asos;
      end if;
    end if;
    -- Langar qator boshidan qidiriladi (chr(10) bilan): boshqa chekinishdagi o'xshash qator tushmaydi.
    v_langar := chr(10) || replace(r.langar, chr(13), '');
    n := (length(d) - length(replace(d, v_langar, ''))) / length(v_langar);
    if n <> 1 then raise exception 'HIMOYA_2: % langari % marta topildi (1 kutilgan): %', r.sig, n, r.langar; end if;
    execute replace(d, v_langar, chr(10) || replace(r.qosh, chr(13), '') || substr(v_langar, 2));
  end loop;
end $yamoq$;

do $tekshir$
declare v_n int;
begin
  select count(*) into v_n from _himoya2_acl o join pg_proc p on p.oid = o.oid
   where p.proacl::text is distinct from o.acl or p.proowner <> o.proowner or p.prosecdef <> o.prosecdef
      or p.proconfig::text is distinct from o.cfg or obj_description(p.oid, 'pg_proc') is distinct from o.izoh;
  if v_n > 0 or (select count(*) from _himoya2_acl) <> 4 then
    raise exception 'HIMOYA_2: ACL/ega/SECURITY/search_path/izoh o''zgardi yoki funksiya yo''q (% ta)', v_n;
  end if;
end $tekshir$;

-- 5. t2_tolov_yoz_v2: aktor ichkarida tekshiriladi, yozish — t2_tolov_yoz (yagona yozuvchi).
create or replace function public.t2_tolov_yoz_v2(p_actor_id bigint, p_shartnoma_id bigint, p_summa numeric, p_tur text default 'tolov',
  p_sana date default null, p_obyekt_id bigint default null, p_izoh text default null, p_operation_id uuid default null,
  p_kompaniya_id bigint default null, p_manba text default 'frontend', p_kim text default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
declare v_komp bigint;
begin
  select s.kompaniya_id into v_komp from public.t2_shartnoma s where s.id = p_shartnoma_id;
  if v_komp is null then
    return jsonb_build_object('ok', false, 'sabab', 'shartnoma', 'code', 'SHARTNOMA_TOPILMADI', 'xabar', 'Shartnoma topilmadi');
  end if;
  if p_kompaniya_id is not null and p_kompaniya_id <> v_komp then
    return jsonb_build_object('ok', false, 'sabab', 'kompaniya', 'code', 'SHARTNOMA_BEGONA', 'xabar', 'Shartnoma bu kompaniyaga tegishli emas');
  end if;
  perform public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  perform public.t2_require_permission_v2(v_komp, p_actor_id, 'financial.write');
  if p_operation_id is null then
    return jsonb_build_object('ok', false, 'sabab', 'operation_id', 'code', 'OPERATION_ID_REQUIRED', 'xabar', 'operation_id majburiy');
  end if;
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = v_komp) then
    return jsonb_build_object('ok', false, 'sabab', 'obyekt', 'code', 'OBYEKT_BEGONA', 'xabar', 'Obyekt bu kompaniyaga tegishli emas');
  end if;
  -- Bir vaqtdagi bir xil so'rov ketma-ket: ikkinchisi unique xato emas, takror javobini oladi.
  perform pg_advisory_xact_lock(hashtextextended('t2_tolov_yoz:' || p_operation_id::text, 0));
  return public.t2_tolov_yoz(p_shartnoma_id, p_summa, p_tur, p_sana, p_obyekt_id, p_izoh, p_operation_id, v_komp, p_manba,
                             coalesce(nullif(btrim(p_kim), ''), 'actor:' || p_actor_id));
end $function$;
revoke all on function public.t2_tolov_yoz_v2(bigint, bigint, numeric, text, date, bigint, text, uuid, bigint, text, text) from public, anon, authenticated;
grant execute on function public.t2_tolov_yoz_v2(bigint, bigint, numeric, text, date, bigint, text, uuid, bigint, text, text) to service_role;
comment on function public.t2_tolov_yoz_v2(bigint, bigint, numeric, text, date, bigint, text, uuid, bigint, text, text) is
  't2_tolov_yoz + ichki aktor tekshiruvi (a''zolik, financial.write). himoya_2_20270212014500';

-- 6. t2_aosr_yoz_v3: aktor ichkarida tekshiriladi, yozish — t2_aosr_yoz_v2.
create or replace function public.t2_aosr_yoz_v3(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_malumot jsonb,
  p_id bigint default null, p_kutilgan_versiya integer default null, p_operation_id uuid default null, p_kim text default null)
returns jsonb language plpgsql security definer set search_path to 'public', 'pg_temp' as $function$
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  -- Obyekt shu kompaniyanikimi — t2_aosr_yoz_v2 tekshiradi (OBYEKT_BEGONA).
  return public.t2_aosr_yoz_v2(p_kompaniya_id, p_obyekt_id, p_malumot, p_id, p_kutilgan_versiya, p_operation_id,
                               coalesce(nullif(btrim(p_kim), ''), 'actor:' || p_actor_id));
end $function$;
revoke all on function public.t2_aosr_yoz_v3(bigint, bigint, bigint, jsonb, bigint, integer, uuid, text) from public, anon, authenticated;
grant execute on function public.t2_aosr_yoz_v3(bigint, bigint, bigint, jsonb, bigint, integer, uuid, text) to service_role;
comment on function public.t2_aosr_yoz_v3(bigint, bigint, bigint, jsonb, bigint, integer, uuid, text) is
  't2_aosr_yoz_v2 + ichki aktor tekshiruvi (a''zolik, document.write). himoya_2_20270212014500';

commit;
