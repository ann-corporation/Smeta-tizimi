-- T2-BUXGALTERIYA-S11 - Ish haqi chuqurlashtirish: to'lov hujjati, avans/zachet, ushlab qolish (garov), taqsimlash holati.
-- Reja: docs/architecture/BUXGALTERIYA_YOL_XARITASI.md (S11). Mavjud t2_bux_* daftarini KENGAYTIRADI (parallel daftar yo'q): provodka t2_bux_provodka ga
-- manba_tur='ish_haqi_hujjat' bilan yoziladi; HR (t2_hr_oylik, t2_hr_sozlama) o'zgarmaydi. Prodga qo'llanmaydi (egasi qarori).
-- Pul qoidalari: numeric(18,2); sof NULL (INPS/NDFL stavkasi kiritilmagan) bo'lsa to'lov/zachet/ushlanma RAD (NULL != 0); to'lov+zachet+ushlanma+bank <= sof (ortiqcha rad).
-- Hisob kodlari (T - bosh buxgalter tasdiqlasin): ish_haqi.avans 4220/5110 va ish_haqi.zachet 6710/4220 (BHMS 21: 4220 «Xodimlarga berilgan avanslar»; 4310 - yetkazuvchi avansi, ishlatilmaydi),
-- ish_haqi.ushlanma 6710/NULL (Kt kiritilmaguncha o'chirilgan - taxminiy hisob yo'q). 4220 hisob rejasi seed'ida yo'q edi: qo'shiladi (T) va Balans A5 («berilgan avanslar») ga kiritiladi.
begin;

create table if not exists public.t2_bux_ish_haqi_hujjat (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  kadr_id bigint not null,
  oy date not null check (oy = date_trunc('month', oy)::date),
  oylik_id bigint,
  tur text not null check (tur in ('tolov', 'avans', 'zachet', 'ushlanma')),
  sana date not null,
  summa numeric(18, 2) not null check (summa > 0),
  dt_kod text not null check (dt_kod ~ '^[0-9]{4}$'),
  kt_kod text not null check (kt_kod ~ '^[0-9]{4}$'),
  izoh text,
  holat text not null default 'faol' check (holat in ('faol', 'bekor')),
  provodka_id bigint,
  aktor_id bigint,
  yaratildi timestamptz not null default now(),
  check ((tur = 'avans') or oylik_id is not null)
);
comment on table public.t2_bux_ish_haqi_hujjat is 'Ish haqi to''lov/avans/zachet/ushlanma hujjatlari (S11). Provodka manba_tur=ish_haqi_hujjat. oylik_id t2_hr_oylik ga mantiqiy bog''lanish (avans: oldindan, NULL bo''lishi mumkin).';
create index if not exists t2_bux_ish_haqi_hujjat_oy_idx on public.t2_bux_ish_haqi_hujjat (kompaniya_id, oy);
create index if not exists t2_bux_ish_haqi_hujjat_kadr_idx on public.t2_bux_ish_haqi_hujjat (kompaniya_id, kadr_id, tur) where holat = 'faol';
alter table public.t2_bux_ish_haqi_hujjat enable row level security;
revoke all on public.t2_bux_ish_haqi_hujjat from anon, authenticated;
revoke all on sequence public.t2_bux_ish_haqi_hujjat_id_seq from anon, authenticated;

-- Qoidalar (barcha shablonlarga; mavjud kompaniyalarga _t2_bux_qoida_kafolat runtime da ko'chiradi)
insert into public.t2_bux_shablon(shablon, kalit, dt_kod, kt_kod, qiymat, izoh)
select s.shablon, r.kalit, r.dt_kod, r.kt_kod, null, r.izoh
  from (select distinct shablon from public.t2_bux_shablon) s
  cross join (values
    ('ish_haqi.avans', '4220', '5110', 'Xodimga avans berildi (4220 Xodimlarga berilgan avanslar). T - tekshirilsin'),
    ('ish_haqi.zachet', '6710', '4220', 'Avansni oylikka zachet qilish. T - avans hisobi (4220) bilan bir xil bo''lsin'),
    ('ish_haqi.ushlanma', '6710', null, 'Ish haqidan ushlab qolish (garov va h.k.). Kt hisobi kiritilmaguncha o''chirilgan. T')
  ) as r(kalit, dt_kod, kt_kod, izoh)
on conflict (shablon, kalit) do nothing;

-- 4220 «Xodimlarga berilgan avanslar»: hisob rejasida yo'q edi. Hisob qo'shilgan kompaniyalarga (tekshirilsin=T), Balans A5 ga, va yangi kompaniyalar seed'iga.
insert into public.t2_bux_hisob(kompaniya_id, kod, nom_uz, nom_ru, tur, kontragent_analitika, standart, tekshirilsin)
select z.kompaniya_id, '4220', 'Xodimlarga berilgan avanslar', 'Авансы, выданные работникам', 'aktiv', false, true, true
  from (select distinct kompaniya_id from public.t2_bux_hisob) z
on conflict (kompaniya_id, kod) do nothing;
update public.t2_bux_hisobot_qator set hisoblar = array_append(hisoblar, '4220')
 where forma = 'balans' and kod = 'A5' and '4310' = any(hisoblar) and not ('4220' = any(hisoblar));
do $seed$
declare v_def text; v_old text := E'(''5010'', ''Kassa (so''''m)'','; v_new text;
begin
  v_def := pg_get_functiondef('public._t2_bux_hisob_seed(bigint)'::regprocedure);
  if v_def like '%BUX_ISH_HAQI_4220_V1%' then return; end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then raise exception 'BUX_ISH_HAQI: _t2_bux_hisob_seed kutilgan moslik topilmadi'; end if;
  v_new := replace(v_def, v_old, E'(''4220'', ''Xodimlarga berilgan avanslar'', ''Авансы, выданные работникам'', ''aktiv'', false), /* BUX_ISH_HAQI_4220_V1 */\n      ' || v_old);
  execute v_new;
end
$seed$;

-- ICHKI: oylik bo'yicha to'lanishi mumkin bo'lgan qoldiq (sof - bank - to'lov - zachet - ushlanma). sof NULL -> NULL (0 emas).
create or replace function public._t2_bux_ish_haqi_qoldiq(p_kompaniya_id bigint, p_oylik_id bigint) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  select y.sof
         - coalesce((select sum(b.summa) from public.t2_bux_bank_qator b where b.kompaniya_id = y.kompaniya_id and b.oylik_id = y.id and b.holat = 'qabul'), 0)
         - coalesce((select sum(h.summa) from public.t2_bux_ish_haqi_hujjat h where h.kompaniya_id = y.kompaniya_id and h.oylik_id = y.id and h.holat = 'faol' and h.tur in ('tolov', 'zachet', 'ushlanma')), 0)
    from public.t2_hr_oylik y where y.id = p_oylik_id and y.kompaniya_id = p_kompaniya_id
$$;

-- ICHKI: xodimning zachet qilinmagan avansi
create or replace function public._t2_bux_ish_haqi_avans_qoldiq(p_kompaniya_id bigint, p_kadr_id bigint) returns numeric
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(sum(case h.tur when 'avans' then h.summa when 'zachet' then -h.summa else 0 end), 0)
    from public.t2_bux_ish_haqi_hujjat h where h.kompaniya_id = p_kompaniya_id and h.kadr_id = p_kadr_id and h.holat = 'faol' and h.tur in ('avans', 'zachet')
$$;

-- YOZISH 1: to'lov / avans / zachet / ushlanma hujjati + provodka (bir tranzaksiya, idempotent)
create or replace function public.t2_bux_ish_haqi_hujjat_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_tur text, p_kadr_id bigint, p_oy date, p_sana date, p_summa numeric,
                                                                 p_hisob text, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_kalit text; v_dt text; v_kt text; y public.t2_hr_oylik%rowtype; v_sum numeric; v_qol numeric; v_id bigint; v_pid bigint; v_res jsonb; v_oid bigint;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'payroll.write');
  if p_tur is null or p_tur not in ('tolov', 'avans', 'zachet', 'ushlanma') or p_sana is null or p_oy is null or p_oy <> date_trunc('month', p_oy)::date
     or p_summa is null or p_summa <= 0 then return jsonb_build_object('ok', false, 'code', 'HUJJAT_MAYDON'); end if;
  -- pul kiritishni yaxlitlamaymiz: 2 xonadan ortiq kasr rad etiladi (100.005 jimgina 100.01 bo'lmaydi)
  if p_summa <> trunc(p_summa, 2) then return jsonb_build_object('ok', false, 'code', 'SUMMA_XONA'); end if;
  v_sum := p_summa;
  if p_kadr_id is null or not exists (select 1 from public.t2_kadr_mustaqil k where k.id = p_kadr_id and k.kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'KADR_YOQ'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_ish_haqi:' || p_kompaniya_id, 0));
  v_kalit := 'ish_haqi.' || case p_tur when 'tolov' then 'tolash' else p_tur end;
  perform public._t2_bux_qoida_kafolat(p_kompaniya_id, v_kalit);
  select m.dt_kod, m.kt_kod into v_dt, v_kt from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = v_kalit;
  -- to'lov/avans: pul hisobini (kassa 50xx / bank 51xx) tanlash mumkin; qolganlarida hisob qoidadan
  if p_tur in ('tolov', 'avans') and p_hisob is not null then
    if p_hisob !~ '^5[01][0-9]{2}$' then return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI', 'xabar', 'Pul hisobi kassa (50xx) yoki bank (51xx) bo''lishi kerak.'); end if;
    v_kt := p_hisob;
  end if;
  if v_dt is null or v_kt is null then return jsonb_build_object('ok', false, 'code', 'QOIDA_OCHIRILGAN', 'xabar', v_kalit || ' qoidasida hisob kiritilmagan (T - buxgalter kiritadi).'); end if;
  if v_dt = v_kt or (select count(*) from public.t2_bux_hisob h where h.kompaniya_id = p_kompaniya_id and h.faol and h.kod in (v_dt, v_kt)) <> 2 then return jsonb_build_object('ok', false, 'code', 'HISOB_NOTOGRI'); end if;
  if coalesce((select s.davr_blok from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), true)
     and exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', p_sana)::date) then
    return jsonb_build_object('ok', false, 'code', 'DAVR_YOPIQ');
  end if;
  if p_tur <> 'avans' then
    select * into y from public.t2_hr_oylik where kompaniya_id = p_kompaniya_id and kadr_id = p_kadr_id and oy = p_oy and holat = 'tasdiqlangan';
    if not found then return jsonb_build_object('ok', false, 'code', 'OYLIK_TASDIQLANMAGAN'); end if;
    if y.sof is null then return jsonb_build_object('ok', false, 'code', 'SOF_NOMALUM', 'xabar', 'Sof ish haqi noma''lum (NDFL/INPS stavkasi kiritilmagan) - 0 deb olinmaydi.'); end if;
    v_oid := y.id;
    v_qol := public._t2_bux_ish_haqi_qoldiq(p_kompaniya_id, y.id);
    if v_sum > v_qol then return jsonb_build_object('ok', false, 'code', 'ORTIQCHA_SUMMA', 'qoldiq', v_qol); end if;
    if p_tur = 'zachet' and v_sum > public._t2_bux_ish_haqi_avans_qoldiq(p_kompaniya_id, p_kadr_id) then
      return jsonb_build_object('ok', false, 'code', 'AVANS_YETMAYDI', 'avans_qoldiq', public._t2_bux_ish_haqi_avans_qoldiq(p_kompaniya_id, p_kadr_id));
    end if;
  else
    select y2.id into v_oid from public.t2_hr_oylik y2 where y2.kompaniya_id = p_kompaniya_id and y2.kadr_id = p_kadr_id and y2.oy = p_oy;
  end if;
  insert into public.t2_bux_ish_haqi_hujjat(kompaniya_id, kadr_id, oy, oylik_id, tur, sana, summa, dt_kod, kt_kod, izoh, aktor_id)
  values (p_kompaniya_id, p_kadr_id, p_oy, v_oid, p_tur, p_sana, v_sum, v_dt, v_kt, nullif(left(btrim(coalesce(p_izoh, '')), 300), ''), p_actor_id) returning id into v_id;
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, manba_tur, manba_id, qism, tur, izoh, aktor_id)
  values (p_kompaniya_id, p_sana, v_dt, v_kt, v_sum, 'ish_haqi_hujjat', v_id, 'asosiy', 'qolda', 'Ish haqi: ' || p_tur, p_actor_id) returning id into v_pid;
  update public.t2_bux_ish_haqi_hujjat set provodka_id = v_pid where id = v_id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_ish_haqi_hujjat_yoz', 'buxgalteriya', null, format('hujjat=%s %s kadr=%s oy=%s', v_id, p_tur, p_kadr_id, p_oy), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'id', v_id, 'tur', p_tur, 'provodka_id', v_pid, 'oylik_id', v_oid,
                              'qoldiq', case when p_tur = 'avans' or v_oid is null then null else public._t2_bux_ish_haqi_qoldiq(p_kompaniya_id, v_oid) end,
                              'avans_qoldiq', public._t2_bux_ish_haqi_avans_qoldiq(p_kompaniya_id, p_kadr_id));
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_ish_haqi_hujjat_yoz_v1', v_res);
  return v_res;
end $$;

-- YOZISH 2: hujjatni bekor qilish (storno; jurnal o'zgarmas). Zachetda turgan avansni bekor qilib bo'lmaydi.
create or replace function public.t2_bux_ish_haqi_hujjat_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_hujjat_id bigint, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; h public.t2_bux_ish_haqi_hujjat%rowtype; v_n integer; v_res jsonb;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select natija into v_prev from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then return v_prev; end if;
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.write');
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'payroll.write');
  perform pg_advisory_xact_lock(hashtextextended('t2_bux_ish_haqi:' || p_kompaniya_id, 0));
  select * into h from public.t2_bux_ish_haqi_hujjat where id = p_hujjat_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'HUJJAT_YOQ'); end if;
  if h.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON_BEKOR'); end if;
  if h.tur = 'avans' and public._t2_bux_ish_haqi_avans_qoldiq(p_kompaniya_id, h.kadr_id) < h.summa then return jsonb_build_object('ok', false, 'code', 'AVANS_ZACHETDA'); end if;
  if coalesce((select s.davr_blok from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), true)
     and exists (select 1 from public.t2_bux_davr z where z.kompaniya_id = p_kompaniya_id and z.holat = 'yopiq' and z.oy = date_trunc('month', h.sana)::date) then
    return jsonb_build_object('ok', false, 'code', 'DAVR_YOPIQ');
  end if;
  insert into public.t2_bux_provodka(kompaniya_id, sana, dt_kod, kt_kod, summa, manba_tur, manba_id, qism, tur, storno_id, izoh, aktor_id)
  select p.kompaniya_id, p.sana, p.dt_kod, p.kt_kod, -p.summa, p.manba_tur, p.manba_id, p.qism, 'storno', p.id, 'Ish haqi hujjati bekor', p_actor_id
    from public.t2_bux_provodka p where p.kompaniya_id = p_kompaniya_id and p.manba_tur = 'ish_haqi_hujjat' and p.manba_id = h.id and p.tur = 'qolda'
     and not exists (select 1 from public.t2_bux_provodka s where s.storno_id = p.id);
  get diagnostics v_n = row_count;
  update public.t2_bux_ish_haqi_hujjat set holat = 'bekor' where id = h.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bux_ish_haqi_hujjat_bekor', 'buxgalteriya', null, format('hujjat=%s', h.id), 'actor:' || p_actor_id, null);
  v_res := jsonb_build_object('ok', true, 'storno', v_n);
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bux_ish_haqi_hujjat_bekor_v1', v_res);
  return v_res;
end $$;

-- O'QISH (p_dan = oy ichidagi istalgan sana; /api/sb umumiy 'dan' filtri): oy bo'yicha xodimlar holati (hisoblangan/ushlangan/sof/to'langan/qoldiq/avans), taqsimlash, stavka sozlamasi (T) va hujjatlar. Chegara: 500 xodim, 300 hujjat.
create or replace function public.t2_bux_ish_haqi_holat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_dan date)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_oy date := date_trunc('month', coalesce(p_dan, current_date))::date; v_x jsonb; v_h jsonb; v_soz jsonb; v_q jsonb; v_yetmaydi text[] := '{}'; v_ndfl numeric; v_inps numeric; v_ib numeric; v_sozor boolean; v_j jsonb;
begin
  perform public._t2_bux_ruxsat(p_kompaniya_id, p_actor_id, 'accounting.read');
  select z.ndfl_foiz, z.inps_foiz into v_ndfl, v_inps from public.t2_hr_sozlama z where z.kompaniya_id = p_kompaniya_id;
  select m.qiymat into v_ib from public.t2_bux_moslik m where m.kompaniya_id = p_kompaniya_id and m.kalit = 'param.ish_beruvchi_foiz';
  if v_ndfl is null then v_yetmaydi := array_append(v_yetmaydi, 'ndfl_foiz'::text); end if;
  if v_inps is null then v_yetmaydi := array_append(v_yetmaydi, 'inps_foiz'::text); end if;
  if v_ib is null then v_yetmaydi := array_append(v_yetmaydi, 'ish_beruvchi_foiz'::text); end if;
  v_soz := jsonb_build_object('ndfl_foiz', v_ndfl, 'inps_foiz', v_inps, 'ish_beruvchi_foiz', v_ib, 'yetishmaydi', to_jsonb(v_yetmaydi), 'belgi', 'T');
  select coalesce(jsonb_object_agg(r.kalit, case when m.kalit is not null then m.dt_kod is not null and m.kt_kod is not null else h.dt_kod is not null and h.kt_kod is not null end), '{}'::jsonb) into v_q
    from (values ('ish_haqi.tolash'), ('ish_haqi.avans'), ('ish_haqi.zachet'), ('ish_haqi.ushlanma')) r(kalit)
    left join public.t2_bux_moslik m on m.kompaniya_id = p_kompaniya_id and m.kalit = r.kalit
    left join public.t2_bux_shablon h on m.kalit is null and h.kalit = r.kalit
         and h.shablon = coalesce((select s.shablon from public.t2_bux_sozlama s where s.kompaniya_id = p_kompaniya_id), 'pudratchi');
  select coalesce(jsonb_agg(row_to_json(t)::jsonb order by t.ism, t.kadr_id), '[]'::jsonb) into v_x from (
    select kk.kadr_id, k.ism_sharif as ism, y.id as oylik_id, y.holat, y.hisoblangan, y.ndfl, y.inps, y.sof,
           (select sum(b.summa) from public.t2_bux_bank_qator b where y.id is not null and b.kompaniya_id = p_kompaniya_id and b.oylik_id = y.id and b.holat = 'qabul') as bank,
           (select sum(h.summa) from public.t2_bux_ish_haqi_hujjat h where h.kompaniya_id = p_kompaniya_id and h.oylik_id = y.id and h.holat = 'faol' and h.tur = 'tolov') as tolov,
           (select sum(h.summa) from public.t2_bux_ish_haqi_hujjat h where h.kompaniya_id = p_kompaniya_id and h.oylik_id = y.id and h.holat = 'faol' and h.tur = 'zachet') as zachet,
           (select sum(h.summa) from public.t2_bux_ish_haqi_hujjat h where h.kompaniya_id = p_kompaniya_id and h.oylik_id = y.id and h.holat = 'faol' and h.tur = 'ushlanma') as ushlanma,
           (select sum(h.summa) from public.t2_bux_ish_haqi_hujjat h where h.kompaniya_id = p_kompaniya_id and h.kadr_id = kk.kadr_id and h.oy = v_oy and h.holat = 'faol' and h.tur = 'avans') as avans_oy,
           public._t2_bux_ish_haqi_avans_qoldiq(p_kompaniya_id, kk.kadr_id) as avans_qoldiq,
           case when y.id is null then null else public._t2_bux_ish_haqi_qoldiq(p_kompaniya_id, y.id) end as qoldiq,
           (select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', s.obyekt_id, 'ulush', s.ulush) order by s.obyekt_id), '[]'::jsonb) from public.t2_bux_ish_haqi_taqsim s where s.kompaniya_id = p_kompaniya_id and s.kadr_id = kk.kadr_id) as taqsim,
           (select 100 - coalesce(sum(s.ulush), 0) from public.t2_bux_ish_haqi_taqsim s where s.kompaniya_id = p_kompaniya_id and s.kadr_id = kk.kadr_id) as taqsimlanmagan
      from (select y0.kadr_id from public.t2_hr_oylik y0 where y0.kompaniya_id = p_kompaniya_id and y0.oy = v_oy
            union select h0.kadr_id from public.t2_bux_ish_haqi_hujjat h0 where h0.kompaniya_id = p_kompaniya_id and h0.oy = v_oy and h0.holat = 'faol') kk
      left join public.t2_hr_oylik y on y.kompaniya_id = p_kompaniya_id and y.kadr_id = kk.kadr_id and y.oy = v_oy
      left join public.t2_kadr_mustaqil k on k.id = kk.kadr_id and k.kompaniya_id = p_kompaniya_id
     order by k.ism_sharif, kk.kadr_id limit 500) t;
  select coalesce(jsonb_agg(jsonb_build_object('id', h.id, 'kadr_id', h.kadr_id, 'tur', h.tur, 'sana', h.sana, 'summa', h.summa, 'dt', h.dt_kod, 'kt', h.kt_kod, 'izoh', h.izoh, 'holat', h.holat) order by h.sana desc, h.id desc), '[]'::jsonb) into v_h
    from (select * from public.t2_bux_ish_haqi_hujjat x where x.kompaniya_id = p_kompaniya_id and x.oy = v_oy order by x.sana desc, x.id desc limit 300) h;
  -- jami: faqat ma'lum qiymatlar; noma'lum sof soni alohida (0 deb yig'ilmaydi)
  select jsonb_build_object('xodim', count(*), 'sof_nomalum', count(*) filter (where e ->> 'oylik_id' is not null and e ->> 'sof' is null),
           'oylik_yoq', count(*) filter (where e ->> 'oylik_id' is null),
           'sof', sum((e ->> 'sof')::numeric), 'qoldiq', sum((e ->> 'qoldiq')::numeric),
           'ortiqcha', count(*) filter (where (e ->> 'qoldiq')::numeric < 0)) into v_j
    from jsonb_array_elements(v_x) e;
  return jsonb_build_object('ok', true, 'oy', v_oy, 'sozlama', v_soz, 'qoidalar', v_q, 'xodimlar', v_x, 'hujjatlar', v_h, 'jami', v_j);
end $$;

-- Mavjud bank yo'li (t2_bux_bank_qabul_v1, P4): oylikka hujjat orqali to'lov/zachet/ushlanma bo'lsa, bank ko'chirmasi bilan ikkinchi marta to'lanmasin.
-- pg_get_functiondef + marker (S0 usuli); faqat OYLIK_TOLANGAN tekshiruvidan keyin qo'shimcha tekshiruv. Hujjat yo'q bo'lsa xatti-harakat o'zgarmaydi.
do $mig$
declare v_def text; v_old text; v_new text;
begin
  v_def := pg_get_functiondef('public.t2_bux_bank_qabul_v1(bigint, bigint, bigint, bigint, bigint, uuid)'::regprocedure);
  if v_def like '%BUX_ISH_HAQI_V1%' then return; end if;
  v_old := '''OYLIK_TOLANGAN''); end if;';
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then
    raise exception 'BUX_ISH_HAQI: kutilgan bitta moslik topilmadi (t2_bux_bank_qabul_v1 ta''rifi o''zgargan)';
  end if;
  v_new := replace(v_def, v_old, v_old || E'\n    if exists (select 1 from public.t2_bux_ish_haqi_hujjat hh where hh.kompaniya_id = p_kompaniya_id and hh.oylik_id = y.id and hh.holat = ''faol'' and hh.tur in (''tolov'', ''zachet'', ''ushlanma'')) then return jsonb_build_object(''ok'', false, ''code'', ''OYLIK_HUJJATDA_TOLANGAN''); end if; /* BUX_ISH_HAQI_V1 */');
  execute v_new;
end
$mig$;

-- Bank takliflari (t2_bux_bank_taklif_v1): hujjat orqali to'lov/zachet/ushlanma bor oylik nomzod sifatida taklif qilinmasin (qabul baribir rad etadi). Marker usuli; hujjat yo'q bo'lsa natija o'zgarmaydi.
do $mig2$
declare v_def text; v_old text := 'b2.oylik_id = y.id and b2.holat = ''qabul'');'; v_new text;
begin
  v_def := pg_get_functiondef('public.t2_bux_bank_taklif_v1(bigint, bigint, integer)'::regprocedure);
  if v_def like '%BUX_ISH_HAQI_TAKLIF_V1%' then return; end if;
  if (length(v_def) - length(replace(v_def, v_old, ''))) <> length(v_old) then raise exception 'BUX_ISH_HAQI: t2_bux_bank_taklif_v1 kutilgan moslik topilmadi'; end if;
  v_new := replace(v_def, v_old, 'b2.oylik_id = y.id and b2.holat = ''qabul'')' || E'\n       and not exists (select 1 from public.t2_bux_ish_haqi_hujjat hh where hh.kompaniya_id = p_kompaniya_id and hh.oylik_id = y.id and hh.holat = ''faol'' and hh.tur in (''tolov'', ''zachet'', ''ushlanma'')); /* BUX_ISH_HAQI_TAKLIF_V1 */');
  execute v_new;
end
$mig2$;

revoke all on function public._t2_bux_ish_haqi_qoldiq(bigint, bigint), public._t2_bux_ish_haqi_avans_qoldiq(bigint, bigint) from public, anon, authenticated;
revoke all on function public.t2_bux_ish_haqi_hujjat_yoz_v1(bigint, bigint, text, bigint, date, date, numeric, text, text, uuid),
  public.t2_bux_ish_haqi_hujjat_bekor_v1(bigint, bigint, bigint, uuid), public.t2_bux_ish_haqi_holat_v1(bigint, bigint, date) from public, anon, authenticated;
grant execute on function public.t2_bux_ish_haqi_hujjat_yoz_v1(bigint, bigint, text, bigint, date, date, numeric, text, text, uuid),
  public.t2_bux_ish_haqi_hujjat_bekor_v1(bigint, bigint, bigint, uuid), public.t2_bux_ish_haqi_holat_v1(bigint, bigint, date) to service_role;

commit;
