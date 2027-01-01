-- HAMKOR YOZISHNI OCHISHGA TAYYORLASH (tekshiruv 14: 1, 7 va 8-bandlar). Yozish HAMON YOPIQ (frontend/wrangler.toml HAMKOR_YOZISH = "0"): bu fayl uni ochmaydi.
--  1. Imzochi roli faqat SHU obyektni ochgan aloqadan olinadi: bir obyektda subpudratchi, boshqasida buyurtmachi bo'lgan firma birinchisiga "buyurtmachi imzochisi" qo'yolmaydi.
--     Hamkor o'zi yozgan imzochini u hamkorligida turganda boshqa hech kim o'zgartirmaydi (egasining qoidasi, 2026-10-26: har tomon o'z odamini tanlaydi). Aloqa yopilsa yoki shu
--     obyekt undan olinsa, yozuv egasiz qoladi: obyekt egasi yoki shu roldagi yangi tomon uni almashtiradi. Auditda eski qiymat qoladi.
--  2. To'lov xabari: to'lovchi kompaniyada ham a'zo odam uni o'zi tasdiqlamaydi (F-2 dagi OZ_F2_QABUL qoidasining o'zi). Rad etish hammaga ochiq.
--  3. Kunlik chek, bitta aloqada bir tomon uchun: 100 murojaat (predpisaniya va remark shu ichida), 30 to'lov xabari. Kun Toshkent vaqti bilan. Takror operation_id hisobga kirmaydi.
-- Funksiya tanalari ko'chirilmaydi: aniq satr yamaladi, topilmasa to'xtaydi. Jadval, ustun, huquq o'zgarmaydi. Asos: 20270303180000 (_t2_tomon_aloqa_obyekt_v1).

begin;
set local lock_timeout = '3s';

do $pre$ begin
  if to_regprocedure('public._t2_tomon_aloqa_obyekt_v1(bigint,bigint,bigint)') is null then raise exception 'HAMKOR-TAYYOR: avval 20270303180000'; end if;
end $pre$;

-- Hamkor ('ozi') yozuvining egasi hali shu obyektda shu roldami. Yo'q bo'lsa yozuv egasiz.
create or replace function public._t2_imzochi_egasiz_v1(q public.t2_obyekt_imzochi)
returns boolean language sql stable security definer set search_path = public, pg_temp as $fn$
  select q.manba = 'ozi' and not exists (
    select 1 from public.t2_obyekt o cross join lateral public._t2_imzochi_kontekst(q.tomon_kompaniya_id, o.id) k
     where k.o_tomon = q.rol and case when q.daraja = 'loyiha' then o.loyiha_id = q.loyiha_id else o.id = q.obyekt_id end)
$fn$;

-- NULL - tasdiqlasa bo'ladi; aks holda rad javobi va kim tasdiqlay olishi.
create or replace function public._t2_tomon_oz_tolov_rad_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tolovchi bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $fn$
  select jsonb_build_object('ok', false, 'code', 'OZ_TOLOV_TASDIQ', 'kim_tasdiqlaydi', to_jsonb(x.kim), 'error',
      'Siz bu to''lovni yuborgan kompaniyada ham a''zosiz, shuning uchun uni o''zingiz tasdiqlay olmaysiz. '
      || case when cardinality(x.kim) = 0 then 'Hozir boshqa tasdiqlay oladigan a''zo yo''q: kompaniyangizga rahbar qo''shing'
              else 'Tasdiqlay oladi: ' || array_to_string(x.kim[1:5], ', ') || case when cardinality(x.kim) > 5 then ' va yana ' || (cardinality(x.kim) - 5) || ' kishi' else '' end end)
    from (select coalesce(array_agg(coalesce(nullif(btrim(f.ism), ''), 'ismi yozilmagan a''zo') order by f.ism, f.id), '{}'::text[]) as kim
            from public.t2_azolik z join public.t2_foydalanuvchi f on f.id = z.foydalanuvchi_id and f.holat = 'faol'
           where z.kompaniya_id = p_kompaniya_id and z.holat = 'faol' and public._t2_tomon_rol_ok(z.rol, 'boshqarish')
             and not exists (select 1 from public.t2_azolik y where y.kompaniya_id = p_tolovchi and y.foydalanuvchi_id = z.foydalanuvchi_id and y.holat = 'faol')) x
   where exists (select 1 from public.t2_azolik y where y.kompaniya_id = p_tolovchi and y.foydalanuvchi_id = p_actor_id and y.holat = 'faol')
$fn$;

-- NULL - yozsa bo'ladi; aks holda KUNLIK_CHEK javobi.
create or replace function public._t2_tomon_kunlik_chek_v1(p_aloqa_id bigint, p_kompaniya_id bigint, p_tur text)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $fn$
declare v_bosh timestamptz := date_trunc('day', now() at time zone 'Asia/Tashkent') at time zone 'Asia/Tashkent'; v_soni integer; v_chek integer;
begin
  if p_tur = 'tolov' then
    v_chek := 30; select count(*) into v_soni from public.t2_tomon_tolov where aloqa_id = p_aloqa_id and tolovchi_kompaniya_id = p_kompaniya_id and yaratildi >= v_bosh;
  else
    v_chek := 100; select count(*) into v_soni from public.t2_tomon_murojaat where aloqa_id = p_aloqa_id and beruvchi_kompaniya_id = p_kompaniya_id and yaratildi >= v_bosh;
  end if;
  if v_soni < v_chek then return null; end if;
  return jsonb_build_object('ok', false, 'code', 'KUNLIK_CHEK', 'chek', v_chek, 'error',
    format('Bu hamkorga bugun %s ta %s yuborilgan, bir kunlik chegara shu. Qolganini ertaga yuboring yoki bittasiga jamlang', v_chek, case when p_tur = 'tolov' then 'to''lov xabari' else 'murojaat' end));
end $fn$;

do $mig$
declare x record; d text; n integer;
begin
  for x in select * from (values
    (1, 'public._t2_imzochi_kontekst(bigint,bigint)', $q$       and public._t2_imzochi_rol_norm(case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol else a.qabul_rol end) is not null$q$, $q$       and public._t2_tomon_aloqa_obyekt_v1(a.id, p_kompaniya_id, p_obyekt_id)
       and public._t2_imzochi_rol_norm(case when a.taklif_kompaniya_id = p_kompaniya_id then a.taklif_rol else a.qabul_rol end) is not null$q$),
    (2, 'public._t2_imzochi_yozish_sabab(bigint,boolean,text,text,public.t2_obyekt_imzochi)', $q$ IMMUTABLE$q$, $q$ STABLE$q$),
    (3, 'public._t2_imzochi_yozish_sabab(bigint,boolean,text,text,public.t2_obyekt_imzochi)', $q$p_qator.tomon_kompaniya_id is distinct from p_kompaniya_id then return 'ROL_BAND'; end if;$q$, $q$p_qator.tomon_kompaniya_id is distinct from p_kompaniya_id and not public._t2_imzochi_egasiz_v1(p_qator) then return 'ROL_BAND'; end if;$q$),
    (4, 'public._t2_imzochi_yozish_sabab(bigint,boolean,text,text,public.t2_obyekt_imzochi)', $q$p_qator.tomon_kompaniya_id is distinct from p_kompaniya_id then return 'NOT_YOUR_SIDE'; end if;$q$, $q$p_qator.tomon_kompaniya_id is distinct from p_kompaniya_id and not public._t2_imzochi_egasiz_v1(p_qator) then return 'NOT_YOUR_SIDE'; end if;$q$),
    (5, 'public.t2_obyekt_imzochi_saqla_v1(bigint,bigint,bigint,text,text,bigint,text,text,text,uuid)', $q$v_amal, p_kompaniya_id), 'actor:' || p_actor_id, null);$q$, $q$v_amal, p_kompaniya_id)
      || case when v_q.id is null then '' else format('; avval: %s, %s, %s (%s, kompaniya %s)', coalesce(v_q.tashkilot, '-'), coalesce(v_q.lavozim, '-'), coalesce(v_q.fio, '-'), v_q.manba, coalesce(v_q.tomon_kompaniya_id, v_q.kiritgan_kompaniya_id)) end,
    'actor:' || p_actor_id, null);$q$),
    (6, 'public.t2_tomon_tolov_qaror_v1(bigint,bigint,bigint,text,text)', $q$  if p_qaror = 'tasdiq' then
$q$, $q$  if p_qaror = 'tasdiq' then
    v_g := public._t2_tomon_oz_tolov_rad_v1(p_actor_id, p_kompaniya_id, t.tolovchi_kompaniya_id);
    if v_g is not null then return v_g; end if;
$q$),
    (7, 'public.t2_tomon_murojaat_yarat_v1(bigint,bigint,bigint,text,text,text,text,date,bigint,text,uuid)', $q$  insert into public.t2_tomon_murojaat (aloqa_id, turi,$q$, $q$  if public._t2_tomon_kunlik_chek_v1(a.id, p_kompaniya_id, 'murojaat') is not null then return public._t2_tomon_kunlik_chek_v1(a.id, p_kompaniya_id, 'murojaat'); end if;
  insert into public.t2_tomon_murojaat (aloqa_id, turi,$q$),
    (8, 'public.t2_zakazchik_tolov_yoz_v1(bigint,bigint,bigint,bigint,numeric,date,text,text,uuid)', $q$  insert into public.t2_tomon_tolov ($q$, $q$  v_g := public._t2_tomon_kunlik_chek_v1(v_a.id, p_kompaniya_id, 'tolov');
  if v_g is not null then return v_g; end if;
  insert into public.t2_tomon_tolov ($q$)
  ) as v(tartib, imzo, eski, yangi) order by tartib loop
    d := pg_get_functiondef(x.imzo::regprocedure);
    continue when position(x.yangi in d) > 0;
    n := (length(d) - length(replace(d, x.eski, ''))) / length(x.eski);
    if n <> 1 then raise exception 'HAMKOR-TAYYOR: % drift - kutilgan satr 1 marta, topildi % (%)', x.imzo, n, x.tartib; end if;
    execute replace(d, x.eski, x.yangi);
  end loop;
end $mig$;

do $g$
declare f text;
begin
  foreach f in array array['_t2_imzochi_egasiz_v1(public.t2_obyekt_imzochi)', '_t2_tomon_oz_tolov_rad_v1(bigint,bigint,bigint)', '_t2_tomon_kunlik_chek_v1(bigint,bigint,text)'] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $g$;

commit;
