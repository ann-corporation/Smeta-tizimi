-- F3-TASDIQLANGAN-F2-20261208: t2_forma3.bajarilgan_f2_summa FAQAT bog'langan TASDIQLANGAN F-2 lardan.
-- Ildiz sabab (PTO hisoboti 2026-12-08, kompaniya 123, F-3 id 58): t2_forma3_yarat_v1 bog'langan BARCHA (bekor emas) F-2 summasini
-- (qoralama ham) qo'shgan va F-2 holati o'zgarganda summa hech qachon qayta hisoblanmagan (t2_forma3_f2_eskirgan_trg faqat hujjatni
-- "eskirgan" deb belgilaydi); t2_forma3_qayta_hisobla_v1 ham barcha bog'langan aktlarni yadroga bergan (16 akt, ~8 s).
-- Yangi: (1) _t2_forma3_f2_tasdiq_hisob_v1 - tasdiqlangan aktlar to'plami + YADRO (_t2_summa_paket_v1/_jam_v1) natijasi; pul arifmetikasi
--   FAQAT yadroda, bu yerda yangi formula yo'q. (2) _t2_forma3_f2_summa_yangila_v1 - qoralama F-3 ni avtomatik qayta yozadi.
-- (3) triggerlar: t2_akt holat/lifecycle o'zgarishi va t2_forma3_akt bog'lash/uzish (statement-level, bir marta). (4) yarat va qayta_hisobla
--   tasdiqlangan bilan cheklanadi. (5) mavjud qoralama F-3 lar bir marta qayta hisoblanadi. Orqaga qaytarish: .rollback.sql.
begin;

create or replace function public._t2_forma3_f2_tasdiq_hisob_v1(p_forma3_id bigint, p_kompaniya_id bigint)
returns jsonb
language plpgsql stable
set search_path to 'public', 'pg_temp'
as $fn$
declare
  v_aktlar bigint[];
  v_obyektlar bigint[];
  v_core jsonb;
  v_bog integer;
  v_yaroqsiz integer;
begin
  select count(*), count(*) filter (where a.id is null or a.tur <> 'f2')
    into v_bog, v_yaroqsiz
    from public.t2_forma3_akt b
    left join public.t2_akt a on a.id = b.akt_id and a.kompaniya_id = p_kompaniya_id
   where b.forma3_id = p_forma3_id;
  select array_agg(a.id order by a.id), array_agg(distinct a.obyekt_id) into v_aktlar, v_obyektlar
    from public.t2_forma3_akt b
    join public.t2_akt a on a.id = b.akt_id and a.kompaniya_id = p_kompaniya_id
   where b.forma3_id = p_forma3_id and a.tur = 'f2' and a.holat = 'tasdiqlangan'
     and coalesce(a.lifecycle_status, '') not in ('cancelled', 'superseded');
  if v_aktlar is not null then
    select public._t2_summa_paket_jam_v1(jsonb_agg(s.paket)) into v_core
      from public._t2_summa_paket_v1(v_obyektlar, 'aktlar', v_aktlar) s
    having count(*) = cardinality(v_obyektlar) and bool_and(s.paket->>'ustamasiz' is not null);
  end if;
  return jsonb_build_object(
    'bog_soni', v_bog,
    'yaroqsiz_soni', v_yaroqsiz,
    'akt_ids', to_jsonb(coalesce(v_aktlar, '{}'::bigint[])),
    'tasdiqlangan_soni', coalesce(cardinality(v_aktlar), 0),
    'yadro', v_core,
    -- tasdiqlangan akt yo'q = tasdiqlangan bajarilgan ish yo'q (0 emas-noma'lum: yozuv bor, hisob toliq); yadro to'liq emas = null
    'toliq', (v_aktlar is null or v_core is not null),
    'ustamasiz', case when v_aktlar is null then 0 else (v_core->>'ustamasiz')::numeric end,
    'versiyalar', public._t2_forma3_f2_versiya_v1(p_forma3_id, p_kompaniya_id));
end $fn$;

create or replace function public._t2_forma3_f2_summa_yangila_v1(p_forma3_id bigint)
returns jsonb
language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare
  f public.t2_forma3%rowtype;
  h jsonb;
begin
  select * into f from public.t2_forma3 where id = p_forma3_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'FORMA3_TOPILMADI'); end if;
  if f.holat is distinct from 'qoralama' or coalesce(f.esf_holat, '') in ('yuborildi', 'qabul') then
    return jsonb_build_object('ok', false, 'code', 'FORMA3_MUZLAGAN');
  end if;
  h := public._t2_forma3_f2_tasdiq_hisob_v1(f.id, f.kompaniya_id);
  if (h->>'yaroqsiz_soni')::int > 0 then return jsonb_build_object('ok', false, 'code', 'FORMA3_AKT_INVALID'); end if;
  if (h->>'toliq')::boolean is not true then return jsonb_build_object('ok', false, 'code', 'FORMA3_HISOB_TOLIQ_EMAS'); end if;
  if f.bajarilgan_f2_summa is not distinct from (h->>'ustamasiz')::numeric
     and f.f2_manba_versiya is not distinct from h->'versiyalar' then
    return jsonb_build_object('ok', true, 'takror', true);
  end if;
  update public.t2_forma3
     set bajarilgan_f2_summa = (h->>'ustamasiz')::numeric, f2_manba_versiya = h->'versiyalar',
         versiya = versiya + 1, yangilandi = now()
   where id = f.id and kompaniya_id = f.kompaniya_id and holat = 'qoralama';
  perform public.t2_audit_yoz(f.kompaniya_id, 'forma3_f2_summa_avto', 'smeta', f.obyekt_id,
    format('forma3_id=%s versiya=%s tasdiqlangan_aktlar=%s bog=%s', f.id, f.versiya + 1, h->>'tasdiqlangan_soni', h->>'bog_soni'),
    'tizim:f2_holat', null);
  return jsonb_build_object('ok', true, 'takror', false, 'forma3_id', f.id, 'versiya', f.versiya + 1);
end $fn$;

-- F-2 holati/lifecycle o'zgarsa - unga bog'langan qoralama F-3 lar jami qayta yoziladi.
create or replace function public.t2_forma3_f2_summa_trg()
returns trigger
language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare r record;
begin
  if new.tur is distinct from 'f2' then return null; end if;
  for r in select distinct b.forma3_id from public.t2_forma3_akt b
             join public.t2_forma3 d on d.id = b.forma3_id
            where b.akt_id = new.id and d.kompaniya_id = new.kompaniya_id and d.holat = 'qoralama'
            order by b.forma3_id
  loop
    perform public._t2_forma3_f2_summa_yangila_v1(r.forma3_id);
  end loop;
  return null;
end $fn$;

-- F-2 ni F-3 ga bog'lash/uzish (har qanday yo'l: yarat, f2_bog, forma3_bog) - statement-level, har F-3 uchun bir marta.
create or replace function public.t2_forma3_akt_summa_trg()
returns trigger
language plpgsql security definer
set search_path to 'public', 'pg_temp'
as $fn$
declare r record;
begin
  if tg_op = 'INSERT' then
    for r in select distinct forma3_id from yangi order by 1 loop perform public._t2_forma3_f2_summa_yangila_v1(r.forma3_id); end loop;
  else
    for r in select distinct forma3_id from eski order by 1 loop perform public._t2_forma3_f2_summa_yangila_v1(r.forma3_id); end loop;
  end if;
  return null;
end $fn$;

drop trigger if exists t2_forma3_f2_summa_trg on public.t2_akt;
create trigger t2_forma3_f2_summa_trg after update of holat, lifecycle_status on public.t2_akt
  for each row when (old.holat is distinct from new.holat or old.lifecycle_status is distinct from new.lifecycle_status)
  execute function public.t2_forma3_f2_summa_trg();
drop trigger if exists t2_forma3_akt_summa_ins_trg on public.t2_forma3_akt;
create trigger t2_forma3_akt_summa_ins_trg after insert on public.t2_forma3_akt
  referencing new table as yangi for each statement execute function public.t2_forma3_akt_summa_trg();
drop trigger if exists t2_forma3_akt_summa_del_trg on public.t2_forma3_akt;
create trigger t2_forma3_akt_summa_del_trg after delete on public.t2_forma3_akt
  referencing old table as eski for each statement execute function public.t2_forma3_akt_summa_trg();

create or replace function public.t2_forma3_qayta_hisobla_v1(p_forma3_id bigint, p_kompaniya_id bigint, p_actor_id bigint, p_kutilgan_versiya integer DEFAULT NULL::integer, p_manba_xesh text DEFAULT NULL::text, p_yoz boolean DEFAULT false)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare
  f public.t2_forma3%rowtype;
  h jsonb;
  v_core jsonb;
  v_summa numeric;
  v_xesh text;
  v_natija jsonb;
begin
  if public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id) not in ('boss','superadmin','rahbar','bugalter') then
    return jsonb_build_object('ok', false, 'code', 'FORMA3_DENIED');
  end if;
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'f2.read');
  if p_yoz is true then
    select * into f from public.t2_forma3 where id = p_forma3_id and kompaniya_id = p_kompaniya_id for update;
  else
    select * into f from public.t2_forma3 where id = p_forma3_id and kompaniya_id = p_kompaniya_id;
  end if;
  if not found then return jsonb_build_object('ok', false, 'code', 'FORMA3_TOPILMADI'); end if;
  if f.holat is distinct from 'qoralama' or coalesce(f.esf_holat, '') in ('yuborildi', 'qabul') then
    return jsonb_build_object('ok', false, 'code', 'FORMA3_MUZLAGAN');
  end if;

  if p_yoz is true then
    perform a.id from public.t2_forma3_akt b join public.t2_akt a on a.id = b.akt_id and a.kompaniya_id = f.kompaniya_id
      where b.forma3_id = f.id order by a.id for share of a;
  end if;
  -- 20270212000300: faqat TASDIQLANGAN F-2 lar yadroga beriladi; qoralama/bekor bog'langan aktlar hisobga kirmaydi.
  h := public._t2_forma3_f2_tasdiq_hisob_v1(f.id, f.kompaniya_id);
  if (h->>'yaroqsiz_soni')::int > 0 then return jsonb_build_object('ok', false, 'code', 'FORMA3_AKT_INVALID'); end if;
  if (h->>'toliq')::boolean is not true then return jsonb_build_object('ok', false, 'code', 'FORMA3_HISOB_TOLIQ_EMAS'); end if;
  v_core := h->'yadro';
  v_summa := (h->>'ustamasiz')::numeric;
  v_xesh := md5((h->'versiyalar')::text || jsonb_build_array(v_core->'ustamasiz', v_core->'ustamali', v_core->'qqs', v_core->'qqs_bilan')::text);
  if p_yoz is true and p_manba_xesh is distinct from v_xesh then
    return jsonb_build_object('ok', false, 'code', 'FORMA3_MANBA_ESKIRGAN', 'versiya', f.versiya);
  end if;
  v_natija := jsonb_build_object('ok', true, 'forma3_id', f.id, 'versiya', f.versiya,
    'aktlar', (h->>'tasdiqlangan_soni')::int, 'bog_aktlar', (h->>'bog_soni')::int,
    'oldingi_ustamasiz', f.bajarilgan_f2_summa, 'yadro', v_core, 'manba_xesh', v_xesh, 'dry_run', p_yoz is not true);
  if p_yoz is not true then return v_natija; end if;
  if f.f2_manba_versiya is not distinct from (h->'versiyalar') and f.bajarilgan_f2_summa is not distinct from v_summa then
    return v_natija || jsonb_build_object('takror', true);
  end if;
  if p_kutilgan_versiya is distinct from f.versiya then
    return jsonb_build_object('ok', false, 'code', 'FORMA3_VERSIYA_ESKIRGAN', 'versiya', f.versiya);
  end if;
  update public.t2_forma3 set bajarilgan_f2_summa = v_summa, f2_manba_versiya = h->'versiyalar',
    versiya = versiya + 1, yangilandi = now() where id = f.id and kompaniya_id = f.kompaniya_id and holat = 'qoralama';
  perform public.t2_audit_yoz(f.kompaniya_id, 'forma3_qayta_hisobla', 'smeta', f.obyekt_id,
    format('forma3_id=%s versiya=%s aktlar=%s', f.id, f.versiya + 1, h->>'tasdiqlangan_soni'), 'actor:'||p_actor_id, null);
  return v_natija || jsonb_build_object('versiya', f.versiya + 1, 'takror', false);
end $function$;

create or replace function public.t2_forma3_yarat_v1(p_actor_id bigint, p_loyiha_id bigint, p_obyekt_id bigint, p_shartnoma_id bigint, p_davr_boshi date, p_davr_oxiri date, p_akt_ids bigint[], p_raqam text, p_operation_id uuid)
 RETURNS jsonb
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_komp bigint; v_rol text; v_id bigint; v_summa numeric := 0; v_n integer := 0; v_nom integer := 0; v_band bigint[]; v_ogoh jsonb := '[]'::jsonb;
        v_shartnoma_rejim boolean := (p_obyekt_id is null and p_shartnoma_id is not null);
        v_sh_loyiha bigint; v_sh_komp bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok',false,'code','OPERATION_ID_REQUIRED'); end if;
  select id into v_id from public.t2_forma3 where operation_id = p_operation_id;
  if found then return jsonb_build_object('ok',true,'takror',true,'forma3_id',v_id); end if;

  if v_shartnoma_rejim then
    -- Shartnoma rejimi: kompaniya shartnomadan; loyiha — shartnomadagi (bo'lsa).
    select kompaniya_id, loyiha_id into v_sh_komp, v_sh_loyiha
      from public.t2_shartnoma where id = p_shartnoma_id and holat <> 'bekor';
    if v_sh_komp is null then return jsonb_build_object('ok',false,'code','SCOPE_NOT_FOUND'); end if;
    v_komp := v_sh_komp;
    p_loyiha_id := coalesce(p_loyiha_id, v_sh_loyiha);
  elsif p_loyiha_id is not null then
    select kompaniya_id into v_komp from public.t2_loyiha where id = p_loyiha_id;
  elsif p_obyekt_id is not null then
    select kompaniya_id, loyiha_id into v_komp, p_loyiha_id from public.t2_obyekt where id = p_obyekt_id;
  end if;
  if v_komp is null then return jsonb_build_object('ok',false,'code','SCOPE_NOT_FOUND'); end if;
  v_rol := public.t2_actor_kompaniya_azo_tekshir(v_komp, p_actor_id);
  if v_rol not in ('boss','superadmin','rahbar','bugalter') then
    return jsonb_build_object('ok',false,'code','FORMA3_DENIED');
  end if;
  if p_akt_ids is null or array_length(p_akt_ids,1) is null then
    return jsonb_build_object('ok',false,'code','FORMA3_AKT_REQUIRED');
  end if;
  -- Qattiq (texnik) shart: akt mavjud, F2 turi, bekor emas, shu kompaniya.
  if exists (
    select 1 from unnest(p_akt_ids) aid
    left join public.t2_akt a on a.id = aid
    where a.id is null or a.tur <> 'f2' or a.kompaniya_id <> v_komp or a.holat = 'bekor'
  ) then
    return jsonb_build_object('ok',false,'code','FORMA3_AKT_INVALID',
      'xato','Har akt: mavjud, bekor qilinmagan Ф2 va shu kompaniyaniki bo''lishi kerak');
  end if;
  -- egasi 2026-11-22: tasdiqlanmagan F2, scope/davr tashqarisi — zanjir uzilmaydi, alohida ogohlantirish ro'yxati.
  select coalesce(jsonb_agg(jsonb_build_object('code', x.code, 'akt_id', x.id, 'raqam', x.raqam, 'obyekt_id', x.obyekt_id, 'oy', x.oy, 'holat', x.holat) order by x.id, x.code), '[]'::jsonb)
    into v_ogoh
    from (
      select a.id, a.raqam, a.obyekt_id, a.oy, a.holat, c.code
        from public.t2_akt a
        cross join lateral (values
          (case when a.holat <> 'tasdiqlangan' then 'F2_TASDIQLANMAGAN' end),
          (case when (p_obyekt_id is not null and a.obyekt_id <> p_obyekt_id)
                  or (v_shartnoma_rejim and not exists (select 1 from public.t2_shartnoma_bog b
                        where b.shartnoma_id = p_shartnoma_id and b.obyekt_id = a.obyekt_id and b.holat = 'faol'))
                then 'SCOPE_TASHQARI' end),
          (case when a.oy < date_trunc('month', p_davr_boshi) or a.oy > date_trunc('month', p_davr_oxiri) then 'DAVR_TASHQARI' end)
        ) c(code)
       where a.id = any(p_akt_ids) and c.code is not null
    ) x;

  -- bitta_f2_qoidasi_20270116: obyekt x oy da bekor qilinmagan >1 F-2 (korrektirovkadan tashqari) bo'lsa Forma 3 yaratilmaydi.
  if public._t2_f2_oy_takror_v1(null, null, p_akt_ids) <> '[]'::jsonb then
    return jsonb_build_object('ok',false,'code','FORMA3_F2_TAKROR',
      'xato','Bu obyekt/oy uchun bir nechta F-2 bor (taxminiy qoralama bo''lishi mumkin). Avval ortiqcha F-2 ni bekor qiling',
      'takrorlar', public._t2_f2_oy_takror_v1(null, null, p_akt_ids));
  end if;
  -- 20270212000300: F3 jami = FAQAT tasdiqlangan F2 (qoralama/bekor F2 summasi kirmaydi; ogohlantirish ro'yxati o'zgarmadi).
  -- 20261211000000: bitta F2 ikki marta Forma 3 ga kirmaydi.
  select array_agg(distinct a.id) into v_band
    from public.t2_akt a
   where a.id = any(p_akt_ids)
     and (a.forma3_id is not null
          or exists (select 1 from public.t2_forma3_akt x join public.t2_forma3 f on f.id = x.forma3_id
                      where x.akt_id = a.id and coalesce(f.holat,'') <> 'bekor'));
  if v_band is not null then
    return jsonb_build_object('ok',false,'code','FORMA3_AKT_BAND',
      'xato','Bu F2 aktlar allaqachon boshqa Forma 3 ga kiritilgan', 'akt_ids', to_jsonb(v_band));
  end if;

  select coalesce(sum(coalesce(aq.certified_amount, aq.summa)),0), count(distinct a.id),
         count(*) filter (where q.tur not in ('rz','bl') and coalesce(q.nom,'') !~* 'ЗАТРАТЫ\s+ТРУДА\s+МАШИНИСТ' and coalesce(aq.certified_amount, aq.summa) is null and coalesce(aq.certified_quantity, aq.hajm, 0) <> 0)
    into v_summa, v_n, v_nom
  from public.t2_akt a join public.t2_akt_qator aq on aq.akt_id = a.id
  join public.t2_qator q on q.id = aq.qator_id
  where a.id = any(p_akt_ids)
    and a.tur = 'f2' and a.holat = 'tasdiqlangan'
    and coalesce(a.lifecycle_status, '') not in ('cancelled', 'superseded');

  insert into public.t2_forma3
    (kompaniya_id, loyiha_id, obyekt_id, shartnoma_id, raqam, davr_boshi, davr_oxiri,
     holat, bajarilgan_f2_summa, qoida_holat, qoida_manba, operation_id, actor_id)
  values (v_komp, p_loyiha_id, p_obyekt_id, p_shartnoma_id, p_raqam, p_davr_boshi, p_davr_oxiri,
     'qoralama', v_summa, 'FORMA3_RULE_MAPPED',
     'EGA_QAROR_B_NAKRUTKA_KASKAD_V1: ВСЕГО К ОПЛАТЕ = nakrutka kaskadi (t2_nakrutka_hisob_v1 bilan aynan: ИТОГО-4 × (1+НДС)); davr ustunlari faqat holat=tasdiqlangan F2 dan; qamrov — loyiha (shartnoma) darajasida; avans kirmaydi; hisob — frontend lib/forma3-export.ts jonli formulalar bilan (tiyingacha nazorat).',
     p_operation_id, p_actor_id)
  returning id into v_id;

  insert into public.t2_forma3_akt (forma3_id, akt_id) select v_id, unnest(p_akt_ids);
  -- Tor istisno: guard faqat forma3_id NULL → qiymatga shu tranzaksiya ichida ruxsat beradi.
  perform set_config('t2.forma3.boglash', '1', true);
  update public.t2_akt set forma3_id = v_id where id = any(p_akt_ids) and forma3_id is null;
  perform set_config('t2.forma3.boglash', '', true);

  perform public.t2_audit_yoz(v_komp, 'forma3_yarat', 'smeta', p_obyekt_id,
    format('forma3_id=%s rejim=%s shartnoma=%s davr=%s..%s aktlar=%s f2_summa=%s nomalum_qator=%s ogoh=%s qoida=EGA_QAROR_B_NAKRUTKA_KASKAD_V1',
           v_id, case when v_shartnoma_rejim then 'shartnoma' else 'obyekt' end, p_shartnoma_id,
           p_davr_boshi, p_davr_oxiri, v_n, round(v_summa,2), v_nom, jsonb_array_length(v_ogoh)),
    'actor:'||p_actor_id, null);

  return jsonb_build_object('ok',true,'takror',false,'forma3_id',v_id,
    'rejim', case when v_shartnoma_rejim then 'shartnoma' else 'obyekt' end,
    'bajarilgan_f2_summa',v_summa,'f2_summa_nomalum',v_nom,'aktlar',v_n,
    'qoida_holat','FORMA3_RULE_MAPPED', 'ogohlantirishlar', v_ogoh,
    'qoida_manba','EGA_QAROR_B_NAKRUTKA_KASKAD_V1',
    'izoh','F3 jami qoidasi eganing B qarori bilan MAPPED: nakrutka kaskadi, ВСЕГО К ОПЛАТЕ = F2 к оплате jamisi (tiyingacha). Hisob hujjat-yozuvchida (lib/forma3-export.ts) jonli formulalar bilan.');
end $function$;

comment on function public.t2_forma3_yarat_v1(bigint,bigint,bigint,bigint,date,date,bigint[],text,uuid) is $c$Forma 3 yaratish; biznes tekshiruvlari ogohlantirish (egasi 2026-11-22). Jami faqat tasdiqlangan F2. versiya: tarix — F2 akt qatorlari (tarixiy hujjat) bo'yicha t2_qator turi o'qiladi.$c$;

revoke all on function public._t2_forma3_f2_tasdiq_hisob_v1(bigint,bigint), public._t2_forma3_f2_summa_yangila_v1(bigint),
  public.t2_forma3_f2_summa_trg(), public.t2_forma3_akt_summa_trg() from public, anon, authenticated;

-- Bir martalik tuzatish: mavjud QORALAMA F-3 lar (esf yuborilmagan) tasdiqlangan F-2 asosida qayta yoziladi.
do $do$
declare r record;
begin
  for r in select id from public.t2_forma3 where holat = 'qoralama' and coalesce(esf_holat, '') not in ('yuborildi', 'qabul') order by id loop
    perform public._t2_forma3_f2_summa_yangila_v1(r.id);
  end loop;
end $do$;

commit;
