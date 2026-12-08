-- 20270203000800 - AOSR <-> fakt <-> F-2 izlanuvchanligi, remark sikli, texnadzor stoli (extend, parallel jadval YO'Q).
-- Mavjud mexanizmlar qayta ishlatiladi:
--   * АОСР <-> smeta qatori bog'i (ko'p-ko'pga, hajm bilan) = t2_aosr_bog (20261218200000 ustun `hajm`); fakt va F-2 qatorlari shu qator_id orqali bog'lanadi.
--   * Remark = t2_tomon_murojaat (turi remark | predpisaniya, ochiq -> bajarildi -> yopildi/qayta_ochish, raund, o'zgarmas jurnal t2_tomon_hodisa).
--   * Tuzatish va qayta yuborish = t2_tomon_taqdim (tuzatish -> yangi taqdim, oldingi_taqdim_id zanjiri).
-- Yangi: t2_tomon_murojaat.aosr_id/taqdim_id (remark АОСР ga bog'lanadi), qorovul (ochiq remark bilan АОСР tasdiqlanmaydi),
-- F-2 qamrov hisoboti (null-xavfsiz: noma'lum != qoplangan), АОСР dalil (teskari), remarklar ro'yxati, texnadzor stoli.
-- Pul qiymatlari YO'Q (faqat hajm va holat) - pul raqami o'zgarmaydi. Jadval hajmi o'zgarmaydi (2 ustun, nullable).
begin;

alter table public.t2_tomon_murojaat
  add column if not exists aosr_id bigint references public.t2_aosr(id),
  add column if not exists taqdim_id bigint references public.t2_tomon_taqdim(id);
create index if not exists t2_tomon_murojaat_aosr_idx on public.t2_tomon_murojaat (aosr_id, holat) where aosr_id is not null;

-- Qorovul: ochiq (ochiq | bajarildi=tekshiruv kutilmoqda) remark bilan АОСР "tasdiqlangan" bo'lmaydi.
create or replace function public._t2_aosr_tasdiq_qorovul() returns trigger
language plpgsql as $$
begin
  if new.holat = 'tasdiqlangan' and (tg_op = 'INSERT' or old.holat is distinct from 'tasdiqlangan') then
    if coalesce(current_setting('t2.aosr_tasdiq', true), '') <> '1' then
      raise exception 'AOSR_TASDIQ_BOSHQA_TOMON: tasdiqlangan holatni faqat qarshi tomon qarori o''rnatadi (qog''ozda imzolangan bo''lsa - qogoz)'
        using errcode = '42501';
    end if;
    if exists (select 1 from public.t2_tomon_murojaat m where m.aosr_id = new.id and m.holat in ('ochiq', 'bajarildi')) then
      raise exception 'AOSR_REMARK_OCHIQ: akt bo''yicha yopilmagan remark bor - avval remarklarni yoping';
    end if;
  end if;
  return new;
end $$;

-- АОСР asos holati (pudratchi nuqtai nazaridan): tasdiqlangan | qogoz | ichki | kutilmoqda | tuzatish | rad | qoralama.
create or replace function public._t2_aosr_asos_holat_v1(p_aosr_id bigint, p_kompaniya_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select case when a.holat = 'tasdiqlangan' and coalesce(to_jsonb(t.*)->>'nazorat_turi', '') = 'ichki' then 'ichki'
              when a.holat = 'tasdiqlangan' then 'tasdiqlangan'
              when a.holat = 'qogoz' then 'qogoz'
              when t.holat in ('yuborilgan', 'ko_rilmoqda') then 'kutilmoqda'
              when t.holat in ('tuzatish', 'rad') then t.holat
              else 'qoralama' end
    from public.t2_aosr a
    left join lateral (select t0.* from public.t2_tomon_taqdim t0 where t0.manba_jadval = 't2_aosr' and t0.manba_id = a.id
                        and t0.taqdim_etuvchi_kompaniya_id = p_kompaniya_id order by t0.id desc limit 1) t on true
   where a.id = p_aosr_id and a.holat <> 'bekor'
$$;

-- 1. F-2 qamrov hisoboti: har F-2 qatori uchun АОСР qoplamasi. Egasi yoki taqdim qabul qiluvchisi (fakt faqat grant bilan).
create or replace function public.t2_f2_aosr_qamrov_v1(p_actor_id bigint, p_kompaniya_id bigint, p_akt_id bigint, p_taqdim_id bigint default null)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare q public.t2_tomon_taqdim; v_akt bigint; v_egasi bigint; v_obyekt bigint; v_fakt boolean; v_qatorlar jsonb; v_sum jsonb; v_jami integer;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if p_taqdim_id is not null then
    select * into q from public.t2_tomon_taqdim where id = p_taqdim_id;
    if not found or q.resurs <> 'f2' or q.manba_jadval <> 't2_akt' or (q.taqdim_etuvchi_kompaniya_id <> p_kompaniya_id and q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id) then
      return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'F2 taqdimi topilmadi');
    end if;
    v_akt := q.manba_id; v_egasi := q.taqdim_etuvchi_kompaniya_id; v_obyekt := q.obyekt_id;
  else
    select a.id, a.kompaniya_id, a.obyekt_id into v_akt, v_egasi, v_obyekt from public.t2_akt a where a.id = p_akt_id and a.kompaniya_id = p_kompaniya_id and a.tur = 'f2';
    if v_akt is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'F2 topilmadi'); end if;
  end if;
  v_fakt := v_egasi = p_kompaniya_id or public.t2_tomon_ruxsat_bor(p_kompaniya_id, v_egasi, 'fakt', 'korish', v_obyekt);

  with ln as (
    select aq.id as akt_qator_id, aq.qator_id, qq.tur, qq.kod, qq.nom, qq.birlik,
           coalesce(aq.certified_quantity, aq.hajm) as f2_hajm,
           (qq.tur in ('rs', 'mat', 'ob') and pq.tur = 'bl') as resurs,
           case when qq.nom is null or btrim(qq.nom) = '' then null
                when qq.tur not in ('bl', 'mat', 'ob') then false
                else public.t2_yashirin_mi(qq.nom) end as yashirin
      from public.t2_akt_qator aq
      join public.t2_qator qq on qq.id = aq.qator_id
      left join public.t2_qator pq on pq.id = qq.ota_id
     where aq.akt_id = v_akt),
  ax as (
    select a.id, public._t2_aosr_asos_holat_v1(a.id, v_egasi) as asos
      from public.t2_aosr a where a.kompaniya_id = v_egasi and a.obyekt_id = v_obyekt and a.holat <> 'bekor'),
  cv as (
    select l.akt_qator_id,
           count(ax.id) as bog_soni,
           count(ax.id) filter (where ax.asos in ('tasdiqlangan', 'qogoz')) as tasdiq_soni,
           count(ax.id) filter (where ax.asos in ('tasdiqlangan', 'qogoz') and b.hajm is null) as tasdiq_hajmsiz,
           sum(b.hajm) filter (where ax.asos in ('tasdiqlangan', 'qogoz')) as tasdiq_hajm,
           coalesce(jsonb_agg(jsonb_build_object('aosr_id', ax.id, 'asos', ax.asos, 'hajm', b.hajm) order by ax.id) filter (where ax.id is not null), '[]'::jsonb) as aosrlar
      from ln l
      left join public.t2_aosr_bog b on b.qator_id = l.qator_id and not l.resurs
      left join ax on ax.id = b.aosr_id
     group by l.akt_qator_id),
  r as (
    select l.*, c.bog_soni, c.tasdiq_hajm, c.aosrlar,
           case when l.resurs then 'resurs_qatori'
                when c.tasdiq_soni > 0 then
                  case when l.f2_hajm is null or (c.tasdiq_hajm is null) then 'hajm_nomalum'
                       when c.tasdiq_hajm >= l.f2_hajm - 0.0005 then 'qoplangan'
                       when c.tasdiq_hajmsiz > 0 then 'hajm_nomalum'
                       else 'qisman' end
                when c.bog_soni > 0 then 'kutmoqda'
                when l.yashirin is true then 'yoq'
                when l.yashirin is false then 'kerak_emas'
                else 'nomalum' end as holat,
           h.fakt_hajm
      from ln l join cv c using (akt_qator_id)
      left join public.t2_qator_holat h on h.qator_id = l.qator_id)
  select jsonb_build_object(
           'jami_qator', count(*),
           'resurs_qatori', count(*) filter (where holat = 'resurs_qatori'),
           'qoplangan', count(*) filter (where holat = 'qoplangan'),
           'qisman', count(*) filter (where holat = 'qisman'),
           'hajm_nomalum', count(*) filter (where holat = 'hajm_nomalum'),
           'kutmoqda', count(*) filter (where holat = 'kutmoqda'),
           'yoq', count(*) filter (where holat = 'yoq'),
           'nomalum', count(*) filter (where holat = 'nomalum'),
           'kerak_emas', count(*) filter (where holat = 'kerak_emas'),
           'ochiq_soni', count(*) filter (where holat in ('qisman', 'hajm_nomalum', 'kutmoqda', 'yoq', 'nomalum')),
           'fakt_korinadi', v_fakt),
         (select coalesce(jsonb_agg(jsonb_build_object('akt_qator_id', z.akt_qator_id, 'qator_id', z.qator_id, 'kod', z.kod, 'nom', z.nom, 'birlik', z.birlik,
                 'f2_hajm', z.f2_hajm, 'fakt_hajm', case when v_fakt then z.fakt_hajm end, 'yashirin', z.yashirin, 'holat', z.holat,
                 'tasdiq_hajm', z.tasdiq_hajm, 'aosrlar', z.aosrlar) order by z.akt_qator_id), '[]'::jsonb)
            from (select * from r order by akt_qator_id limit 1000) z),
         count(*)::integer
    into v_sum, v_qatorlar, v_jami from r;
  return jsonb_build_object('ok', true, 'akt_id', v_akt, 'xulosa', v_sum, 'qatorlar', v_qatorlar, 'qisqartirilgan', v_jami > 1000);
end $$;

-- 2. Teskari ko'rinish: АОСР qaysi qatorlarni (hajm bilan), qaysi F-2 qatorlarini va faktni tasdiqlaydi. Egasi to'liq; qabul qiluvchi faqat qator/hajm.
create or replace function public.t2_aosr_dalil_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.t2_aosr; v_egasi boolean;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  select * into a from public.t2_aosr where id = p_aosr_id;
  v_egasi := found and a.kompaniya_id = p_kompaniya_id;
  if not found or not (v_egasi or exists (select 1 from public.t2_tomon_taqdim t where t.manba_jadval = 't2_aosr' and t.manba_id = a.id and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id)) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi');
  end if;
  return jsonb_build_object('ok', true, 'aosr_id', a.id, 'holat', a.holat, 'egasi', v_egasi,
    'qatorlar', coalesce((select jsonb_agg(jsonb_build_object('qator_id', b.qator_id, 'kod', qq.kod, 'nom', qq.nom, 'birlik', qq.birlik, 'hajm', b.hajm,
         'fakt_hajm', case when v_egasi then (select h.fakt_hajm from public.t2_qator_holat h where h.qator_id = b.qator_id) end,
         'f2_qatorlar', case when v_egasi then coalesce((select jsonb_agg(jsonb_build_object('akt_id', fa.id, 'raqam', fa.raqam, 'oy', fa.oy, 'akt_qator_id', fq.id,
                 'f2_hajm', coalesce(fq.certified_quantity, fq.hajm)) order by fa.id, fq.id)
               from public.t2_akt_qator fq join public.t2_akt fa on fa.id = fq.akt_id and fa.tur = 'f2' and fa.kompaniya_id = a.kompaniya_id and fa.holat is distinct from 'bekor'
              where fq.qator_id = b.qator_id), '[]'::jsonb) end) order by b.qator_id)
       from public.t2_aosr_bog b join public.t2_qator qq on qq.id = b.qator_id where b.aosr_id = a.id), '[]'::jsonb));
end $$;

-- 3. Remark: qabul qiluvchi (texnadzor/buyurtmachi) yuborilgan АОСР ga remark yozadi; taqdim "tuzatish" ga o'tadi (mavjud qaror yo'li).
create or replace function public.t2_aosr_remark_yoz_v1(p_actor_id bigint, p_kompaniya_id bigint, p_taqdim_id bigint, p_turi text, p_sarlavha text, p_matn text,
  p_muhimlik text, p_muddat date, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare q public.t2_tomon_taqdim; v_old public.t2_tomon_murojaat; v_id bigint; r jsonb; v_muh text := coalesce(nullif(p_muhimlik, ''), 'oddiy'); v_turi text := coalesce(nullif(p_turi, ''), 'remark');
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'murojaat');
  if p_operation_id is not null then
    select * into v_old from public.t2_tomon_murojaat where beruvchi_kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
    if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'holat', v_old.holat, 'qayta', true); end if;
  end if;
  select * into q from public.t2_tomon_taqdim where id = p_taqdim_id for update;
  if not found or q.resurs <> 'aosr' or q.manba_jadval <> 't2_aosr' or q.qabul_qiluvchi_kompaniya_id <> p_kompaniya_id then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'АОСР taqdimi topilmadi');
  end if;
  if q.holat not in ('yuborilgan', 'ko_rilmoqda', 'tuzatish') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Bu taqdim bo''yicha remark yozib bo''lmaydi'); end if;
  if v_turi not in ('remark', 'predpisaniya') then return jsonb_build_object('ok', false, 'code', 'TUR_YOQ', 'error', 'turi: remark | predpisaniya'); end if;
  if v_muh not in ('past', 'oddiy', 'yuqori', 'kritik') then return jsonb_build_object('ok', false, 'code', 'MUHIMLIK', 'error', 'Muhimlik noto''g''ri'); end if;
  if length(btrim(coalesce(p_sarlavha, ''))) < 3 then return jsonb_build_object('ok', false, 'code', 'SARLAVHA_KERAK', 'error', 'Sarlavha kamida 3 belgi'); end if;
  if not exists (select 1 from public.t2_tomon_aloqa where id = q.aloqa_id and holat = 'faol') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'error', 'Aloqa faol emas'); end if;
  if q.holat <> 'tuzatish' then
    r := public.t2_tomon_qaror_v1(p_actor_id, p_kompaniya_id, q.id, 'tuzatish', btrim(p_sarlavha));
    if coalesce((r->>'ok')::boolean, false) is not true then return r; end if;
  end if;
  insert into public.t2_tomon_murojaat (aloqa_id, turi, beruvchi_kompaniya_id, ijrochi_kompaniya_id, obyekt_id, sarlavha, matn, muhimlik, muddat, beruvchi_actor_id, operation_id, aosr_id, taqdim_id)
  values (q.aloqa_id, v_turi, p_kompaniya_id, q.taqdim_etuvchi_kompaniya_id, q.obyekt_id, btrim(p_sarlavha), nullif(btrim(coalesce(p_matn, '')), ''), v_muh, p_muddat, p_actor_id, p_operation_id, q.manba_id, q.id)
  returning id into v_id;
  insert into public.t2_tomon_hodisa (aloqa_id, taqdim_id, murojaat_id, kompaniya_id, actor_id, tur, matn, meta)
  values (q.aloqa_id, q.id, v_id, p_kompaniya_id, p_actor_id, 'murojaat', btrim(p_sarlavha), jsonb_build_object('turi', v_turi, 'aosr_id', q.manba_id, 'muhimlik', v_muh));
  return jsonb_build_object('ok', true, 'id', v_id, 'holat', 'ochiq', 'taqdim_holat', 'tuzatish');
end $$;

-- 4. Qayta yuborish: tuzatilgan АОСР ni yangi taqdim sifatida (zanjir) yuboradi; ochiq remark qolsa yuborilmaydi.
create or replace function public.t2_aosr_qayta_yubor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint, p_izoh text, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare a public.t2_aosr; q public.t2_tomon_taqdim; v_ochiq integer; r jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'taqdim');
  select * into a from public.t2_aosr where id = p_aosr_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Akt topilmadi'); end if;
  select * into q from public.t2_tomon_taqdim where manba_jadval = 't2_aosr' and manba_id = a.id and taqdim_etuvchi_kompaniya_id = p_kompaniya_id order by id desc limit 1;
  if not found or q.holat <> 'tuzatish' then return jsonb_build_object('ok', false, 'code', 'TUZATISH_YOQ', 'error', 'Akt tuzatishga qaytarilmagan'); end if;
  select count(*) into v_ochiq from public.t2_tomon_murojaat m where m.aosr_id = a.id and m.holat = 'ochiq';
  if v_ochiq > 0 then return jsonb_build_object('ok', false, 'code', 'REMARK_OCHIQ', 'error', 'Avval barcha remarklarga javob bering', 'ochiq_soni', v_ochiq); end if;
  r := public.t2_tomon_taqdim_yarat_v1(p_actor_id, p_kompaniya_id, q.aloqa_id, 'aosr', a.id, p_izoh, p_operation_id);
  if coalesce((r->>'ok')::boolean, false) is not true then return r; end if;
  return r || jsonb_build_object('oldingi_taqdim_id', q.id);
end $$;

-- 5. АОСР remarklari (ikkala tomon): holat, raund, javob; hisoblagichlar.
create or replace function public.t2_aosr_remarklar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_aosr_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  return jsonb_build_object('ok', true, 'aosr_id', p_aosr_id,
    'remarklar', coalesce((select jsonb_agg(jsonb_build_object('id', m.id, 'turi', m.turi, 'sarlavha', m.sarlavha, 'matn', m.matn, 'muhimlik', m.muhimlik, 'muddat', m.muddat,
        'holat', m.holat, 'raund', m.raund, 'taqdim_id', m.taqdim_id, 'javob_matn', m.javob_matn, 'yopish_izoh', m.yopish_izoh, 'yaratildi', m.yaratildi,
        'menga', m.ijrochi_kompaniya_id = p_kompaniya_id, 'kechikkan', m.muddat is not null and m.muddat < current_date and m.holat = 'ochiq') order by m.id)
      from public.t2_tomon_murojaat m where m.aosr_id = p_aosr_id and (m.beruvchi_kompaniya_id = p_kompaniya_id or m.ijrochi_kompaniya_id = p_kompaniya_id)), '[]'::jsonb),
    'ochiq', (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = p_aosr_id and m.holat = 'ochiq' and (m.beruvchi_kompaniya_id = p_kompaniya_id or m.ijrochi_kompaniya_id = p_kompaniya_id)),
    'tekshirishda', (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = p_aosr_id and m.holat = 'bajarildi' and (m.beruvchi_kompaniya_id = p_kompaniya_id or m.ijrochi_kompaniya_id = p_kompaniya_id)));
end $$;

-- 6. Texnadzor stoli: menga kelgan АОСР taqdimlari (oxirgi taqdim har aktga), remark hisoblagichlari bilan.
-- filtr: kutayotgan (qaror kutilmoqda) | remarkli (yopilmagan remark bor) | hammasi (kutayotgan + tuzatishda).
create or replace function public.t2_nazorat_aosr_stol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint default null, p_filtr text default 'kutayotgan', p_limit integer default 100)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_lim integer := least(greatest(coalesce(p_limit, 100), 1), 300); v_f text := coalesce(nullif(p_filtr, ''), 'kutayotgan'); v jsonb;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if v_f not in ('kutayotgan', 'remarkli', 'hammasi') then return jsonb_build_object('ok', false, 'code', 'FILTR', 'error', 'filtr: kutayotgan | remarkli | hammasi'); end if;
  with son as (
    select t.id, t.aloqa_id, t.manba_id as aosr_id, t.nom, t.obyekt_id, t.holat, t.taqdim_vaqti, t.oldingi_taqdim_id,
           (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = t.manba_id and m.holat = 'ochiq' and m.beruvchi_kompaniya_id = p_kompaniya_id) as ochiq_remark,
           (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = t.manba_id and m.holat = 'bajarildi' and m.beruvchi_kompaniya_id = p_kompaniya_id) as tekshirishda,
           (select count(*) from public.t2_tomon_murojaat m where m.aosr_id = t.manba_id and m.holat = 'ochiq' and m.beruvchi_kompaniya_id = p_kompaniya_id and m.muddat is not null and m.muddat < current_date) as kechikkan,
           (select count(*) from public.t2_aosr_bog b where b.aosr_id = t.manba_id) as bog_soni
      from public.t2_tomon_taqdim t
     where t.resurs = 'aosr' and t.manba_jadval = 't2_aosr' and t.qabul_qiluvchi_kompaniya_id = p_kompaniya_id
       and (p_obyekt_id is null or t.obyekt_id = p_obyekt_id)
       and t.id = (select max(t2.id) from public.t2_tomon_taqdim t2 where t2.manba_jadval = 't2_aosr' and t2.manba_id = t.manba_id and t2.qabul_qiluvchi_kompaniya_id = p_kompaniya_id))
  select jsonb_build_object('ok', true, 'filtr', v_f,
           'jami', jsonb_build_object('kutayotgan', count(*) filter (where holat in ('yuborilgan', 'ko_rilmoqda')), 'ochiq_remark', coalesce(sum(ochiq_remark), 0),
                                      'tekshirishda', coalesce(sum(tekshirishda), 0), 'tuzatishda', count(*) filter (where holat = 'tuzatish')),
           'qatorlar', coalesce(jsonb_agg(jsonb_build_object('taqdim_id', s.id, 'aloqa_id', s.aloqa_id, 'aosr_id', s.aosr_id, 'nom', s.nom, 'obyekt_id', s.obyekt_id,
              'obyekt_nom', (select o.nom from public.t2_obyekt o where o.id = s.obyekt_id), 'holat', s.holat, 'taqdim_vaqti', s.taqdim_vaqti, 'qayta', s.oldingi_taqdim_id is not null,
              'ochiq_remark', s.ochiq_remark, 'tekshirishda', s.tekshirishda, 'kechikkan', s.kechikkan, 'bog_soni', s.bog_soni) order by s.taqdim_vaqti desc, s.id desc)
             filter (where (v_f = 'kutayotgan' and s.holat in ('yuborilgan', 'ko_rilmoqda'))
                        or (v_f = 'remarkli' and (s.ochiq_remark + s.tekshirishda) > 0)
                        or (v_f = 'hammasi' and s.holat in ('yuborilgan', 'ko_rilmoqda', 'tuzatish'))), '[]'::jsonb))
    into v from son s;
  return v;
end $$;

do $$
declare f text;
begin
  foreach f in array array[
    '_t2_aosr_asos_holat_v1(bigint,bigint)', 't2_f2_aosr_qamrov_v1(bigint,bigint,bigint,bigint)', 't2_aosr_dalil_v1(bigint,bigint,bigint)',
    't2_aosr_remark_yoz_v1(bigint,bigint,bigint,text,text,text,text,date,uuid)', 't2_aosr_qayta_yubor_v1(bigint,bigint,bigint,text,uuid)',
    't2_aosr_remarklar_v1(bigint,bigint,bigint)', 't2_nazorat_aosr_stol_v1(bigint,bigint,bigint,text,integer)'
  ] loop
    execute format('revoke all on function public.%s from public, anon, authenticated', f);
    execute format('grant execute on function public.%s to service_role', f);
  end loop;
end $$;

comment on function public.t2_f2_aosr_qamrov_v1(bigint, bigint, bigint, bigint) is 'F-2 akt qatorlarining АОСР qamrovi. Smeta qatori faqat akt_qator.qator_id orqali (F-2 tarixi qatori) o''qiladi. versiya: tarix (F-2 akt tarixi, faol/almashtirilgan farqsiz).';
comment on function public.t2_aosr_dalil_v1(bigint, bigint, bigint) is 'АОСР dalil: bog''langan qator nomi/ota bo''limi (t2_aosr_bog.qator_id bo''yicha nuqtaviy). versiya: tarix (АОСР bog''i tarixiy qatorga ishora qiladi).';

commit;
