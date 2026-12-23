-- 20270212017100 - QR HOLATI: qog'ozdagi QR skaner qilinganda HAQIQIY HOZIRGI holatni aytadi (docs/HUJJAT_ISHONCH.md).
-- Muammo: nashr (t2_nashr) faqat «shu fayl nomli yangiroq nashr bormi» ni bilardi; bekor qilingan, almashtirilgan yoki keyin o'zgartirilgan
-- hujjat ham «joriy tahriri» deb ko'rinardi. Bu yerda:
--   * t2_nashr_manba (faqat qo'shiladi): nashr -> tizimdagi MANBA yozuv (F-2, АОСР, F-3, subpudrat akti) + nashr PAYTIDAGI mazmun xeshlari;
--   * t2_nashr_manba_v1: bog'lash (kompaniya a'zosi; manba shu kompaniyaniki bo'lishi shart; takror chaqiruv yangi qator ochmaydi);
--   * t2_nashr_holat_v1: YAGONA o'qish - xulosa + dalil + ochayotgan odamga mos holat + undan kutilayotgan amal.
-- Mavjud ma'lumotga TEGILMAYDI: hech qaysi hujjat jadvali o'zgarmaydi, hisob yo'q. Summa hech bir javobda QAYTMAYDI.
-- Migratsiyani EGASI qo'llaydi. Rollback: .rollback.sql. Qabul: .acceptance.sql.
begin;

create table if not exists public.t2_nashr_manba (
  id bigint generated always as identity primary key,
  nashr_id bigint not null references public.t2_nashr(id),
  manba_jadval text check (manba_jadval in ('t2_akt', 't2_aosr', 't2_forma3', 't2_sub_akt')),
  manba_id bigint check (manba_id > 0),
  surat jsonb not null default '{}'::jsonb check (jsonb_typeof(surat) = 'object'),
  qismlar jsonb not null default '{}'::jsonb check (jsonb_typeof(qismlar) = 'object'),
  actor_id bigint not null references public.t2_foydalanuvchi(id),
  vaqt timestamptz not null default now(),
  check ((manba_jadval is null) = (manba_id is null))
);
create index if not exists t2_nashr_manba_nashr_ix on public.t2_nashr_manba (nashr_id, id desc);
create index if not exists t2_nashr_manba_manba_ix on public.t2_nashr_manba (manba_jadval, manba_id, id desc) where manba_id is not null;
alter table public.t2_nashr_manba enable row level security;
revoke all on table public.t2_nashr_manba from public, anon, authenticated;
comment on table public.t2_nashr_manba is
  'Nashr (QR) qaysi yozuvdan chiqqan va o''sha paytdagi mazmun xeshlari (qismlar: summa EMAS, sha256). manba NULL = shu mazmun qayta chiqarildi. Faqat qo''shiladi.';

create or replace function public._t2_nashr_manba_himoya_trg() returns trigger language plpgsql set search_path = public, pg_temp as $$
begin
  raise exception 'NASHR_MANBA_OZGARMAS: yozuv o''zgartirilmaydi va o''chirilmaydi' using errcode = '42501';
end $$;
drop trigger if exists t2_nashr_manba_himoya on public.t2_nashr_manba;
create trigger t2_nashr_manba_himoya before update or delete on public.t2_nashr_manba for each row execute function public._t2_nashr_manba_himoya_trg();
drop trigger if exists t2_nashr_manba_himoya_truncate on public.t2_nashr_manba;
create trigger t2_nashr_manba_himoya_truncate before truncate on public.t2_nashr_manba for each statement execute function public._t2_nashr_manba_himoya_trg();

create or replace function public._t2_nashr_xesh_v1(p text) returns text language sql immutable set search_path = public, pg_temp as $$
  select encode(sha256(convert_to(p, 'UTF8')), 'hex')
$$;

-- Manba yozuvning HOZIRGI holati. holat: qoralama | amalda | bekor | almashtirilgan. NULL = yozuv topilmadi.
-- surat - qog'ozda bosiladigan raqam/sana (summa emas); qismlar - mazmun xeshlari. Qism NULL = qiymat hali yo'q (keyin to'ldirilsa «o'zgardi» hisoblanmaydi).
create or replace function public._t2_nashr_manba_holat_v1(p_jadval text, p_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare a public.t2_akt%rowtype; o public.t2_aosr%rowtype; f public.t2_forma3%rowtype; s public.t2_sub_akt%rowtype;
        v_qator text; v_narx text; v_podval text; v_yangi bigint; v_sabab text; v_vaqt timestamptz; v_aktlar text;
begin
  if p_jadval = 't2_akt' then
    select * into a from public.t2_akt where id = p_id and tur = 'f2';
    if not found then return null; end if;
    select public._t2_nashr_xesh_v1(string_agg(jsonb_build_array(q.qator_id, trim_scale(coalesce(q.certified_quantity, q.hajm))::text)::text, E'\n'
             order by q.qator_id, coalesce(q.certified_quantity, q.hajm), q.id)),
           case when bool_and(coalesce(q.certified_unit_price, q.narx) is not null) then public._t2_nashr_xesh_v1(string_agg(jsonb_build_array(q.qator_id,
             trim_scale(coalesce(q.certified_unit_price, q.narx))::text, trim_scale(round(coalesce(q.certified_amount, q.summa), 2))::text)::text, E'\n'
             order by q.qator_id, coalesce(q.certified_quantity, q.hajm), q.id)) end
      into v_qator, v_narx from public.t2_akt_qator q where q.akt_id = a.id;
    select public._t2_nashr_xesh_v1(string_agg(jsonb_build_array(p.blok, trim_scale(p.itogo1)::text, trim_scale(p.itogo2)::text, trim_scale(p.itogo3)::text,
             trim_scale(p.itogo4)::text, trim_scale(p.nds_foiz)::text)::text, E'\n' order by p.blok))
      into v_podval from public.t2_akt_podval p where p.akt_id = a.id;
    select l.replacement_akt_id into v_yangi from public.t2_akt_correction_link l where l.original_akt_id = a.id order by l.id desc limit 1;
    if a.holat = 'bekor' or a.lifecycle_status in ('cancelled', 'superseded') then
      select h.reason, h.created_at into v_sabab, v_vaqt from public.t2_akt_holat_tarix h
       where h.akt_id = a.id and h.to_status in ('cancelled', 'superseded') order by h.id desc limit 1;
    end if;
    return jsonb_build_object('kompaniya_id', a.kompaniya_id, 'obyekt_id', a.obyekt_id, 'shartnoma_id', a.shartnoma_id,
      'holat', case when a.lifecycle_status = 'superseded' then 'almashtirilgan' when a.holat = 'bekor' or a.lifecycle_status = 'cancelled' then 'bekor'
                    when a.holat = 'tasdiqlangan' then 'amalda' else 'qoralama' end,
      'ichki_holat', a.lifecycle_status, 'holat_vaqti', v_vaqt, 'sabab', v_sabab, 'yangi_id', v_yangi,
      'surat', jsonb_build_object('raqam', nullif(btrim(a.raqam), ''), 'oy', a.oy),
      'qismlar', jsonb_build_object('qatorlar', v_qator, 'narxlar', v_narx, 'ustama', v_podval));
  elsif p_jadval = 't2_aosr' then
    select * into o from public.t2_aosr where id = p_id;
    if not found then return null; end if;
    return jsonb_build_object('kompaniya_id', o.kompaniya_id, 'obyekt_id', o.obyekt_id, 'shartnoma_id', null,
      'holat', case o.holat when 'bekor' then 'bekor' when 'yangi' then 'qoralama' else 'amalda' end,
      'ichki_holat', o.holat, 'holat_vaqti', null, 'sabab', null, 'yangi_id', null,
      'surat', jsonb_build_object('raqam', nullif(btrim(o.raqam), ''), 'sana', o.sana),
      'qismlar', jsonb_build_object('ish', public._t2_nashr_xesh_v1(jsonb_build_array(o.tur, btrim(coalesce(o.ish_nomi, '')), btrim(coalesce(o.ish_tavsifi, '')),
          btrim(coalesce(o.loyiha_hujjati, '')), btrim(coalesce(o.materiallar, '')), btrim(coalesce(o.chetlanishlar, '')), btrim(coalesce(o.keyingi_ishlar, '')))::text),
        'muddat', case when o.boshlanish_sana is not null and o.tugash_sana is not null then public._t2_nashr_xesh_v1(jsonb_build_array(o.boshlanish_sana, o.tugash_sana)::text) end,
        'komissiya', case when jsonb_array_length(o.komissiya) > 0 then public._t2_nashr_xesh_v1(o.komissiya::text) end));
  elsif p_jadval = 't2_forma3' then
    select * into f from public.t2_forma3 where id = p_id;
    if not found then return null; end if;
    select string_agg(x.akt_id::text, ',' order by x.akt_id) into v_aktlar from public.t2_forma3_akt x where x.forma3_id = f.id;
    return jsonb_build_object('kompaniya_id', f.kompaniya_id, 'obyekt_id', f.obyekt_id, 'shartnoma_id', f.shartnoma_id,
      'holat', case f.holat when 'bekor' then 'bekor' when 'qoralama' then 'qoralama' else 'amalda' end,
      'ichki_holat', f.holat, 'holat_vaqti', null, 'sabab', null, 'yangi_id', null,
      'surat', jsonb_build_object('raqam', nullif(btrim(f.raqam), ''), 'sana', f.sotuv_sana, 'oy', f.davr_boshi),
      'qismlar', jsonb_build_object('davr', public._t2_nashr_xesh_v1(jsonb_build_array(f.davr_boshi, f.davr_oxiri)::text),
        'summalar', public._t2_nashr_xesh_v1(jsonb_build_array(f.manba, trim_scale(case when f.manba = 'sotuv' then f.sotuv_summa else f.bajarilgan_f2_summa end)::text,
          trim_scale(f.nds_foiz)::text)::text),
        'aktlar', case when v_aktlar is not null then public._t2_nashr_xesh_v1(v_aktlar) end));
  elsif p_jadval = 't2_sub_akt' then
    select * into s from public.t2_sub_akt where id = p_id;
    if not found then return null; end if;
    select public._t2_nashr_xesh_v1(string_agg(jsonb_build_array(q.topshiriq_id, trim_scale(q.hajm)::text)::text, E'\n' order by q.topshiriq_id)),
           case when bool_and(q.narx is not null) then public._t2_nashr_xesh_v1(string_agg(jsonb_build_array(q.topshiriq_id, trim_scale(q.narx)::text)::text, E'\n' order by q.topshiriq_id)) end
      into v_qator, v_narx from public.t2_sub_akt_qator q where q.sub_akt_id = s.id;
    return jsonb_build_object('kompaniya_id', s.sub_kompaniya_id, 'boshqa_kompaniya_id', s.kompaniya_id, 'obyekt_id', s.obyekt_id, 'shartnoma_id', null,
      'holat', case s.holat when 'bekor' then 'bekor' when 'qabul' then 'amalda' else 'qoralama' end,
      'ichki_holat', s.holat, 'holat_vaqti', null, 'sabab', null, 'yangi_id', null,
      'surat', jsonb_build_object('raqam', nullif(btrim(s.raqam), ''), 'oy', s.oy),
      'qismlar', jsonb_build_object('qatorlar', v_qator, 'narxlar', v_narx));
  end if;
  return null;
end $$;

-- Nashrdagi (qog'ozdagi) va hozirgi qiymatlar farqi: faqat NIMA o'zgargani (nom), qiymatlar emas. Nashr paytida bo'sh bo'lgan maydon hisobga olinmaydi.
create or replace function public._t2_nashr_farq_v1(p_eski_surat jsonb, p_eski_qism jsonb, p_yangi jsonb) returns jsonb
language sql immutable set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(k order by k), '[]'::jsonb) from (
    select e.key k from jsonb_each_text(p_eski_surat) e where e.value is not null and e.value is distinct from (p_yangi->'surat'->>e.key)
    union all
    select e.key from jsonb_each_text(p_eski_qism) e where e.value is not null and e.value is distinct from (p_yangi->'qismlar'->>e.key)) x
$$;

-- Nashrni manba yozuvga bog'lash. Faqat nashr kompaniyasi a'zosi; manba ham shu kompaniyaniki. Oxirgi yozuv bir xil bo'lsa yangi qator ochilmaydi.
create or replace function public.t2_nashr_manba_v1(p_actor_id bigint, p_token text, p_jadval text, p_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare n public.t2_nashr%rowtype; m jsonb; x public.t2_nashr_manba%rowtype;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{22}$' or p_id is null or p_id <= 0
     or p_jadval is null or p_jadval not in ('t2_akt', 't2_aosr', 't2_forma3', 't2_sub_akt') then
    return jsonb_build_object('ok', false, 'code', 'TALAB_NOTOGRI');
  end if;
  select * into n from public.t2_nashr where token = p_token for update;   -- parallel bog'lash navbatga turadi
  if not found or p_actor_id is null or not exists (select 1 from public.t2_azolik z where z.kompaniya_id = n.kompaniya_id and z.foydalanuvchi_id = p_actor_id and z.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ');
  end if;
  m := public._t2_nashr_manba_holat_v1(p_jadval, p_id);
  if m is null or (m->>'kompaniya_id')::bigint is distinct from n.kompaniya_id then return jsonb_build_object('ok', false, 'code', 'MANBA_TOPILMADI'); end if;
  select * into x from public.t2_nashr_manba where nashr_id = n.id order by id desc limit 1;
  if found and x.manba_jadval is not distinct from p_jadval and x.manba_id is not distinct from p_id and x.surat = m->'surat' and x.qismlar = m->'qismlar'
     and not exists (select 1 from public.t2_nashr_manba y where y.manba_jadval = p_jadval and y.manba_id = p_id and y.id > x.id) then
    return jsonb_build_object('ok', true, 'yangi', false);
  end if;
  insert into public.t2_nashr_manba (nashr_id, manba_jadval, manba_id, surat, qismlar, actor_id) values (n.id, p_jadval, p_id, m->'surat', m->'qismlar', p_actor_id);
  return jsonb_build_object('ok', true, 'yangi', true);
end $$;

-- A -> B -> A: eski mazmun QAYTA chiqarilsa u yana joriy bo'ladi. Avval nashr id si bo'yicha hukm qilinardi va joriy qog'oz «eskirgan» deb ko'rinardi.
create or replace function public._t2_nashr_oxirgi_v1(p_nashr_id bigint, p_vaqt timestamptz) returns timestamptz language sql stable set search_path = public, pg_temp as $$
  select greatest(p_vaqt, (select m.vaqt from public.t2_nashr_manba m where m.nashr_id = p_nashr_id order by m.id desc limit 1))
$$;
create or replace function public._t2_nashr_joriy_v1(n public.t2_nashr) returns jsonb language sql stable set search_path = public, pg_temp as $$
  select coalesce((select jsonb_build_object('joriy', false, 'joriy_token', x.token) from (
      select y.id, y.token, public._t2_nashr_oxirgi_v1(y.id, y.vaqt) v from public.t2_nashr y
       where y.kompaniya_id = n.kompaniya_id and y.turi = n.turi and y.atama = n.atama and y.obyekt_id is not distinct from n.obyekt_id and y.id <> n.id
       order by y.id desc limit 50) x
    where (x.v, x.id) > (public._t2_nashr_oxirgi_v1(n.id, n.vaqt), n.id) order by x.v desc, x.id desc limit 1), jsonb_build_object('joriy', true, 'joriy_token', null))
$$;

-- Imzo va javob shakli o'zgarmaydi (20261218000000): faqat «shu mazmun qayta chiqarildi» qaydi qo'shildi (yangiroq nashr bor bo'lsagina - bitta qator).
create or replace function public.t2_nashr_tayyor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_obyekt_id bigint, p_turi text, p_atama text, p_xesh text, p_token text)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare n public.t2_nashr%rowtype;
begin
  if p_actor_id is null or p_kompaniya_id is null or not exists (select 1 from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ');
  end if;
  if length(btrim(coalesce(p_turi, ''))) not between 1 and 60 or p_xesh is null or p_xesh !~ '^[0-9a-f]{64}$' or p_token is null or p_token !~ '^[A-Za-z0-9_-]{22}$'
     or length(coalesce(p_atama, '')) > 160 then
    return jsonb_build_object('ok', false, 'code', 'TALAB_NOTOGRI');
  end if;
  if p_obyekt_id is not null and not exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ');
  end if;
  insert into public.t2_nashr (token, kompaniya_id, obyekt_id, turi, atama, mazmun_xesh, chiqargan_id)
  values (p_token, p_kompaniya_id, p_obyekt_id, btrim(p_turi), nullif(btrim(coalesce(p_atama, '')), ''), p_xesh, p_actor_id)
  on conflict (kompaniya_id, turi, mazmun_xesh) do nothing returning * into n;
  if found then return jsonb_build_object('ok', true, 'token', n.token, 'yangi', true, 'hujjat_id', null); end if;
  select * into n from public.t2_nashr where kompaniya_id = p_kompaniya_id and turi = btrim(p_turi) and mazmun_xesh = p_xesh for update;
  if (public._t2_nashr_joriy_v1(n)->>'joriy')::boolean is false then
    insert into public.t2_nashr_manba (nashr_id, manba_jadval, manba_id, surat, qismlar, actor_id, vaqt)
    select n.id, m.manba_jadval, m.manba_id, coalesce(m.surat, '{}'::jsonb), coalesce(m.qismlar, '{}'::jsonb), p_actor_id, clock_timestamp()
      from (select 1) b left join lateral (select * from public.t2_nashr_manba y where y.nashr_id = n.id order by y.id desc limit 1) m on true;
  end if;
  return jsonb_build_object('ok', true, 'token', n.token, 'yangi', false, 'hujjat_id', n.hujjat_id);
end $$;

-- Ochayotgan odam kim: 'ochiq' (kirmagan) | 'begona' | 'cheklangan' (kompaniyasi hujjati, lekin ko'rish huquqi yo'q) | 'tomon'.
-- kompaniya_id - u qaysi kompaniya nomidan ko'radi; egasi - hujjatni chiqargan kompaniya xodimimi.
create or replace function public._t2_nashr_korish_v1(p_actor bigint, n public.t2_nashr, p_jadval text, p_id bigint, m jsonb, p_bog_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_k bigint; v_perm text; v_ob bigint := coalesce((m->>'obyekt_id')::bigint, n.obyekt_id);
begin
  if p_actor is null or not exists (select 1 from public.t2_foydalanuvchi u where u.id = p_actor and u.holat = 'faol') then return jsonb_build_object('daraja', 'ochiq'); end if;
  v_perm := case p_jadval when 't2_akt' then 'f2.read' when 't2_forma3' then 'financial.read' else 'document.read' end;
  if exists (select 1 from public.t2_azolik z where z.kompaniya_id = n.kompaniya_id and z.foydalanuvchi_id = p_actor and z.holat = 'faol') then
    if coalesce(public.t2_permission_allowed_v2(n.kompaniya_id, p_actor, v_perm), false) and coalesce(public._t2_obyekt_doira_ok(p_actor, n.kompaniya_id, v_ob), false) then
      return jsonb_build_object('daraja', 'tomon', 'egasi', true, 'kompaniya_id', n.kompaniya_id);
    end if;
    return jsonb_build_object('daraja', 'cheklangan', 'egasi', true, 'kompaniya_id', n.kompaniya_id);
  end if;
  -- Boshqa tomon: hujjatda ANIQ qatnashgan kompaniya a'zosi (subpudrat aktining ikkinchi tomoni, yo'l qadami, taqdim, shartnoma buyurtmachisi).
  if p_jadval is not null then
    select z.kompaniya_id into v_k from public.t2_azolik z
     where z.foydalanuvchi_id = p_actor and z.holat = 'faol' and (
           z.kompaniya_id = (m->>'boshqa_kompaniya_id')::bigint
        or exists (select 1 from public.t2_hujjat_zanjir h join public.t2_hujjat_zanjir_qadam q on q.zanjir_id = h.id
                    where h.manba_jadval = p_jadval and h.manba_id = p_id and h.holat <> 'bekor' and h.kompaniya_id = n.kompaniya_id and q.kompaniya_id = z.kompaniya_id)
        or exists (select 1 from public.t2_tomon_taqdim t join public.t2_tomon_aloqa l on l.id = t.aloqa_id and l.holat = 'faol'
                    where t.manba_jadval = p_jadval and t.manba_id = p_id and t.holat <> 'qaytarilgan' and t.taqdim_etuvchi_kompaniya_id = n.kompaniya_id
                      and t.qabul_qiluvchi_kompaniya_id = z.kompaniya_id)
        or exists (select 1 from public.t2_shartnoma s where s.id = (m->>'shartnoma_id')::bigint and s.kompaniya_id = n.kompaniya_id and s.holat <> 'bekor'
                      and s.zakazchik_kompaniya_id = z.kompaniya_id))
     order by z.kompaniya_id limit 1;
  end if;
  if v_k is null and v_ob is not null and coalesce(public._t2_imzo_grant_v1(p_actor, n.kompaniya_id, v_ob), false) then
    select z.kompaniya_id into v_k from public.t2_azolik z where z.foydalanuvchi_id = p_actor and z.holat = 'faol' and z.kompaniya_id <> n.kompaniya_id
      and public.t2_tomon_ruxsat_bor(z.kompaniya_id, n.kompaniya_id, 'hujjat', 'korish', v_ob) order by z.kompaniya_id limit 1;
  end if;
  if v_k is not null then
    return jsonb_build_object('daraja', case when coalesce(public.t2_permission_allowed_v2(v_k, p_actor, 'document.read'), false) then 'tomon' else 'cheklangan' end, 'egasi', false, 'kompaniya_id', v_k);
  end if;
  -- PTO bergan bir martalik kod bilan kirgan texnadzor (kompaniyasiz bo'lishi mumkin)
  if p_bog_id is not null and public._t2_f2_tekshiruv_rol_v1(p_actor, p_bog_id) = 'tekshiruvchi' then
    return jsonb_build_object('daraja', 'tomon', 'egasi', false, 'kompaniya_id', null);
  end if;
  return jsonb_build_object('daraja', 'begona');
end $$;

-- YAGONA o'qish: xulosa, dalil, ko'ruvchiga mos holat, kutilayotgan amal. p_actor_id NULL = kirmagan odam.
-- Kirmagan/begona odamga: xulosa, tur, qog'ozdagi raqam/sana, tomon nomlari, mazmun xeshi. Summa, obyekt, odam ismi, sabab matni, ichki id QAYTMAYDI.
create or replace function public.t2_nashr_holat_v1(p_token text, p_actor_id bigint default null) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare n public.t2_nashr%rowtype; b public.t2_f2_tekshiruv_bog%rowtype; x record; m jsonb; v_m jsonb; v_farq jsonb; v_mos boolean; v_topildi boolean := false;
        v_xulosa text; v_sabab text; v_joriy text; v_j jsonb; k jsonb; v_tomon jsonb; v_kt bigint; v_egasi boolean; v_komp text; v_ikki text; v_jadval text; v_id bigint; v_surat jsonb;
        v_rol text; v_amal jsonb := '[]'::jsonb; v_yetmaydi jsonb := '[]'::jsonb; v_zanjir jsonb; v_bogliq jsonb := '[]'::jsonb; v_tek jsonb; z record; r record; v_kim text; v_versiya integer;
begin
  if p_token is null or p_token !~ '^[A-Za-z0-9_-]{22}$' then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select * into n from public.t2_nashr where token = p_token;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select nom into v_komp from public.t2_kompaniya where id = n.kompaniya_id;

  -- 1) Manba: bir xil mazmunli qog'oz bir necha yozuvdan chiqqan bo'lishi mumkin (bekor qilinib, aynan o'zi qayta yaratilgan) - amaldagisi ustun.
  for x in select * from (select distinct on (y.manba_jadval, y.manba_id) y.* from public.t2_nashr_manba y
             where y.nashr_id = n.id and y.manba_id is not null order by y.manba_jadval, y.manba_id, y.id desc) t order by t.id desc limit 5 loop
    m := public._t2_nashr_manba_holat_v1(x.manba_jadval, x.manba_id);
    if m is not null and (m->>'kompaniya_id')::bigint is distinct from n.kompaniya_id then m := null; end if;
    if not v_topildi or (m->>'holat' = 'amalda' and public._t2_nashr_farq_v1(x.surat, x.qismlar, m) = '[]'::jsonb) then
      v_topildi := true; v_m := m; v_jadval := x.manba_jadval; v_id := x.manba_id; v_surat := x.surat;
      v_farq := case when m is null then '[]'::jsonb else public._t2_nashr_farq_v1(x.surat, x.qismlar, m) end;
    end if;
    exit when v_m->>'holat' = 'amalda' and v_farq = '[]'::jsonb;
  end loop;
  select * into b from public.t2_f2_tekshiruv_bog where nashr_id = n.id;
  if not v_topildi and b.id is not null then          -- eski nashr: mazmun xeshi yo'q, faqat akt versiyasi
    v_topildi := true; v_jadval := 't2_akt'; v_id := b.akt_id; v_m := public._t2_nashr_manba_holat_v1('t2_akt', b.akt_id);
    if v_m is not null and (v_m->>'kompaniya_id')::bigint is distinct from n.kompaniya_id then v_m := null; end if;
    select versiya into v_versiya from public.t2_akt where id = b.akt_id;
    v_farq := case when v_versiya = b.akt_versiya then '[]'::jsonb end; v_surat := v_m->'surat';
  end if;

  -- 2) Xulosa
  if v_topildi then
    select y.token into v_joriy from public.t2_nashr_manba q join public.t2_nashr y on y.id = q.nashr_id
     where q.manba_jadval = v_jadval and q.manba_id = coalesce((v_m->>'yangi_id')::bigint, v_id) and q.nashr_id <> n.id and y.kompaniya_id = n.kompaniya_id
       and (v_m->>'yangi_id' is not null or public._t2_nashr_farq_v1(q.surat, q.qismlar, v_m) = '[]'::jsonb) order by q.id desc limit 1;
    v_mos := case when v_m is null or v_farq is null then null else v_farq = '[]'::jsonb end;
    if v_m is null then v_xulosa := 'bekor'; v_sabab := 'yozuv_ochirilgan';
    elsif v_m->>'holat' = 'almashtirilgan' then v_xulosa := 'yangi_tahrir'; v_sabab := 'almashtirilgan';
    elsif v_m->>'holat' = 'bekor' then v_xulosa := 'bekor'; v_sabab := 'bekor_qilingan';
    elsif v_mos is null then v_xulosa := 'kuzatilmaydi'; v_sabab := 'eski_nashr_yangilangan';
    elsif not v_mos and v_joriy is not null then v_xulosa := 'yangi_tahrir'; v_sabab := 'yangi_nashr';
    elsif not v_mos then v_xulosa := 'ozgargan'; v_sabab := 'mazmun_ozgargan';
    elsif v_m->>'holat' = 'qoralama' then v_xulosa := 'qoralama'; v_sabab := 'tasdiqlanmagan';
    else v_xulosa := 'amalda'; v_sabab := 'mos'; end if;
    if v_xulosa in ('amalda', 'qoralama', 'kuzatilmaydi') then v_joriy := null; end if;
  else
    v_j := public._t2_nashr_joriy_v1(n);
    if n.atama is null then v_xulosa := 'kuzatilmaydi'; v_sabab := 'eski_nashr';
    elsif (v_j->>'joriy')::boolean is false then v_xulosa := 'yangi_tahrir'; v_sabab := 'yangi_nashr'; v_joriy := v_j->>'joriy_token';
    else v_xulosa := 'kuzatilmaydi'; v_sabab := 'manba_boglanmagan'; end if;
  end if;

  -- 3) Ikkinchi tomon nomi (qog'ozda baribir yozilgan)
  if v_m->>'boshqa_kompaniya_id' is not null then select nom into v_ikki from public.t2_kompaniya where id = (v_m->>'boshqa_kompaniya_id')::bigint;
  elsif v_m->>'shartnoma_id' is not null then
    select coalesce(nullif(btrim(s.taraf), ''), c.nom) into v_ikki from public.t2_shartnoma s left join public.t2_kompaniya c on c.id = s.zakazchik_kompaniya_id
     where s.id = (v_m->>'shartnoma_id')::bigint and s.kompaniya_id = n.kompaniya_id;
  end if;

  k := public._t2_nashr_korish_v1(p_actor_id, n, v_jadval, v_id, v_m, b.id);

  -- 4) Tomon qismi
  if k->>'daraja' = 'tomon' then
    v_egasi := (k->>'egasi')::boolean; v_kt := (k->>'kompaniya_id')::bigint;
    select a.rol into v_rol from public.t2_azolik a where a.kompaniya_id = v_kt and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol';
    select left(coalesce(nullif(btrim(u.ism), ''), u.login), 120) into v_kim from public.t2_foydalanuvchi u where u.id = n.chiqargan_id;

    -- 4a) Tasdiqlash yo'li: eng oxirgi zanjir
    select h.* into z from public.t2_hujjat_zanjir h where h.kompaniya_id = n.kompaniya_id and h.holat <> 'bekor'
       and ((v_jadval is not null and h.manba_jadval = v_jadval and h.manba_id = v_id) or (n.hujjat_id is not null and h.document_id = n.hujjat_id)) order by h.id desc limit 1;
    if z.id is not null and (v_egasi or exists (select 1 from public.t2_hujjat_zanjir_qadam q where q.zanjir_id = z.id and q.kompaniya_id = v_kt)) then
      select jsonb_build_object('holat', z.holat, 'raund', z.raund, 'qadamlar', coalesce(jsonb_agg(jsonb_build_object('tartib', q.tartib, 'rol', q.rol, 'kompaniya', c.nom,
               'holat', q.holat, 'muddat', q.muddat, 'vaqt', q.qaror_vaqti, 'kim', case when q.actor_id is not null then left(coalesce(nullif(btrim(u.ism), ''), u.login), 120) end,
               'sizniki', q.kompaniya_id = v_kt and q.holat = 'navbat') order by q.tartib), '[]'::jsonb)) into v_zanjir
        from public.t2_hujjat_zanjir_qadam q join public.t2_kompaniya c on c.id = q.kompaniya_id left join public.t2_foydalanuvchi u on u.id = q.actor_id where q.zanjir_id = z.id;
    end if;

    -- 4b) Texnadzor tekshiruvi (F-2): egasi hammasini, tekshiruvchi faqat o'zinikini ko'radi
    if v_jadval = 't2_akt' then
      select jsonb_agg(jsonb_build_object('holat', t.holat, 'vaqt', t.yangilandi, 'kim', left(coalesce(nullif(btrim(u.ism), ''), u.login), 120), 'meniki', t.tekshiruvchi_id = p_actor_id,
               'ochiq_taklif', (select count(*) from public.t2_f2_tekshiruv_taklif g where g.tekshiruv_id = t.id and g.qaror = 'kutilmoqda')) order by t.id) into v_tek
        from public.t2_f2_tekshiruv t join public.t2_f2_tekshiruv_bog g on g.id = t.bog_id join public.t2_foydalanuvchi u on u.id = t.tekshiruvchi_id
       where g.akt_id = v_id and (v_egasi or t.tekshiruvchi_id = p_actor_id);
    end if;

    -- 4c) Yetishmayotgani va bog'liq hujjatlar
    if v_egasi and v_xulosa in ('amalda', 'qoralama') then
      if v_surat->>'raqam' is null then v_yetmaydi := v_yetmaydi || '["raqam"]'::jsonb; end if;
      if v_jadval = 't2_akt' then
        select r1.imzo_sana, r1.skan_ref into r from (select 1) d left join public.t2_akt_rekvizit r1 on r1.akt_id = v_id;
        if r.imzo_sana is null then v_yetmaydi := v_yetmaydi || '["imzo_sana"]'::jsonb; end if;
        if nullif(btrim(coalesce(r.skan_ref, '')), '') is null then v_yetmaydi := v_yetmaydi || '["skan"]'::jsonb; end if;
      elsif v_jadval = 't2_aosr' then
        if v_surat->>'sana' is null then v_yetmaydi := v_yetmaydi || '["sana"]'::jsonb; end if;
        if not exists (select 1 from public.t2_aosr_fayl g where g.aosr_id = v_id and g.imzolangan) then v_yetmaydi := v_yetmaydi || '["skan"]'::jsonb; end if;
      end if;
    end if;
    if v_jadval = 't2_akt' and (v_egasi and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'financial.read')
         or exists (select 1 from public.t2_shartnoma s where s.id = (v_m->>'shartnoma_id')::bigint and s.zakazchik_kompaniya_id = v_kt)) then
      select v_bogliq || coalesce(jsonb_agg(jsonb_build_object('tur', 'forma3', 'raqam', g.raqam, 'sana', g.sotuv_sana, 'holat', g.holat) order by g.id), '[]'::jsonb) into v_bogliq
        from public.t2_forma3 g where g.holat <> 'bekor' and g.kompaniya_id = n.kompaniya_id
         and (exists (select 1 from public.t2_forma3_akt c where c.forma3_id = g.id and c.akt_id = v_id) or g.id = (select c.forma3_id from public.t2_akt c where c.id = v_id));
      select v_bogliq || coalesce(jsonb_agg(jsonb_build_object('tur', 'tolov', 'raqam', g.hujjat_raqam, 'sana', g.sana, 'holat', g.holat) order by g.id), '[]'::jsonb) into v_bogliq
        from (select * from public.t2_tolov t where t.akt_id = v_id and t.holat <> 'bekor' order by t.id limit 20) g;
    elsif v_jadval = 't2_forma3' then
      select v_bogliq || coalesce(jsonb_agg(jsonb_build_object('tur', 'f2', 'raqam', g.raqam, 'sana', g.oy, 'holat', g.holat) order by g.id), '[]'::jsonb) into v_bogliq
        from (select c.* from public.t2_akt c join public.t2_forma3_akt q on q.akt_id = c.id where q.forma3_id = v_id order by c.id limit 50) g;
    elsif v_jadval = 't2_sub_akt' then
      select v_bogliq || coalesce(jsonb_agg(jsonb_build_object('tur', 'tolov', 'raqam', g.hujjat_raqam, 'sana', g.sana, 'holat', g.holat) order by g.id), '[]'::jsonb) into v_bogliq
        from (select * from public.t2_tolov t where t.sub_akt_id = v_id and t.holat <> 'bekor' order by t.id limit 20) g;
    end if;

    -- 4d) Shu odamdan kutilayotgan amal (birinchisi - asosiy). Eskirgan/o'zgargan/bekor qog'oz bo'yicha QAROR taklif qilinmaydi.
    if v_xulosa in ('amalda', 'qoralama') then
      if z.id is not null and z.holat = 'jarayonda' and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'buyurtmachi', 'inspektor')
         and exists (select 1 from public.t2_hujjat_zanjir_qadam q where q.zanjir_id = z.id and q.holat = 'navbat' and q.kompaniya_id = v_kt) then
        v_amal := v_amal || jsonb_build_array(jsonb_build_object('kalit', 'zanjir_qaror', 'id', z.id));
      end if;
      if not v_egasi and v_kt is not null and v_rol in ('superadmin', 'admin', 'boss', 'rahbar', 'director', 'pto', 'buyurtmachi', 'inspektor') then
        select t.id into r from public.t2_tomon_taqdim t where t.manba_jadval = v_jadval and t.manba_id = v_id and t.taqdim_etuvchi_kompaniya_id = n.kompaniya_id
           and t.qabul_qiluvchi_kompaniya_id = v_kt and t.holat in ('yuborilgan', 'ko_rilmoqda') order by t.id desc limit 1;
        if found then v_amal := v_amal || jsonb_build_array(jsonb_build_object('kalit', 'taqdim_qaror', 'id', r.id)); end if;
      end if;
      if v_jadval = 't2_akt' then
        if not v_egasi and b.id is not null and public._t2_f2_tekshiruv_rol_v1(p_actor_id, b.id) = 'tekshiruvchi'
           and not exists (select 1 from public.t2_f2_tekshiruv t where t.bog_id = b.id and t.tekshiruvchi_id = p_actor_id and t.holat <> 'qoralama') then
          v_amal := v_amal || '[{"kalit":"f2_tekshir"}]'::jsonb;
        end if;
        if v_egasi then
          if public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'f2.prepare') then
            if b.id is not null and exists (select 1 from public.t2_f2_tekshiruv t join public.t2_f2_tekshiruv_taklif g on g.tekshiruv_id = t.id where t.bog_id = b.id and g.qaror = 'kutilmoqda') then
              v_amal := v_amal || '[{"kalit":"taklif_korish"}]'::jsonb;
            end if;
            if v_m->>'ichki_holat' in ('draft', 'rejected') then v_amal := v_amal || '[{"kalit":"f2_yakunla"}]'::jsonb; end if;
          end if;
          if v_m->>'ichki_holat' in ('submitted', 'checked') and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'f2.approve') then v_amal := v_amal || '[{"kalit":"f2_tasdiqla"}]'::jsonb; end if;
          if v_xulosa = 'amalda' and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'financial.write') then
            if not exists (select 1 from jsonb_array_elements(v_bogliq) g where g->>'tur' = 'forma3') then v_amal := v_amal || '[{"kalit":"f3_yoz"}]'::jsonb;
            elsif not exists (select 1 from jsonb_array_elements(v_bogliq) g where g->>'tur' = 'tolov') then v_amal := v_amal || '[{"kalit":"tolov_yoz"}]'::jsonb; end if;
          end if;
        end if;
      elsif v_jadval = 't2_aosr' and v_egasi and v_xulosa = 'qoralama' and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'document.write') then
        v_amal := v_amal || '[{"kalit":"aosr_yakunla"}]'::jsonb;
      elsif v_jadval = 't2_sub_akt' and v_egasi and v_m->>'ichki_holat' in ('qoralama', 'tuzatish') then
        v_amal := v_amal || '[{"kalit":"sub_akt_tuzat"}]'::jsonb;
      elsif v_jadval = 't2_forma3' and v_egasi and v_xulosa = 'amalda' and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, 'financial.write')
         and not exists (select 1 from public.t2_tolov t join public.t2_forma3_akt q on q.akt_id = t.akt_id where q.forma3_id = v_id and t.holat <> 'bekor') then
        v_amal := v_amal || '[{"kalit":"tolov_yoz"}]'::jsonb;
      end if;
      -- Qog'ozda imzolangan + skan: alohida dalil turi. Skan rekvizit yozuvi (t2_akt_rekvizit) moliya ruxsatini, АОСР fayli hujjat ruxsatini talab qiladi.
      if v_egasi and v_xulosa = 'amalda' and v_yetmaydi ? 'skan'
         and public.t2_permission_allowed_v2(n.kompaniya_id, p_actor_id, case v_jadval when 't2_akt' then 'financial.write' else 'document.write' end) then
        v_amal := v_amal || '[{"kalit":"skan_biriktir"}]'::jsonb;
      end if;
    elsif v_xulosa = 'ozgargan' and v_egasi and v_jadval in ('t2_akt', 't2_aosr') then
      v_amal := v_amal || '[{"kalit":"qayta_chiqar"}]'::jsonb;
    end if;
    v_tomon := jsonb_build_object('egasi', v_egasi, 'rol', v_rol, 'chiqargan', v_kim, 'ichki_holat', v_m->>'ichki_holat',
      'holat_vaqti', v_m->'holat_vaqti', 'sabab', case when v_egasi then v_m->>'sabab' end,
      'zanjir', v_zanjir, 'tekshiruvlar', coalesce(v_tek, '[]'::jsonb), 'yetishmaydi', v_yetmaydi, 'bogliq', v_bogliq,
      'nusxa_bor', n.hujjat_id is not null, 'amallar', v_amal,
      'manba', jsonb_build_object('jadval', v_jadval, 'id', v_id, 'obyekt_id', coalesce((v_m->>'obyekt_id')::bigint, n.obyekt_id)));
  end if;

  return jsonb_build_object('ok', true, 'xulosa', v_xulosa, 'sabab', v_sabab, 'joriy_token', v_joriy,
    'hujjat', jsonb_build_object('turi', case v_jadval when 't2_akt' then 'f2' when 't2_aosr' then 'aosr' when 't2_forma3' then 'forma3' when 't2_sub_akt' then 'sub_akt' else n.turi end,
      'raqam', v_surat->>'raqam', 'sana', v_surat->>'sana', 'oy', v_surat->>'oy', 'kompaniya', v_komp, 'ikkinchi_tomon', v_ikki, 'chiqarilgan', public._t2_nashr_oxirgi_v1(n.id, n.vaqt)),
    'dalil', jsonb_build_object('mazmun_xesh', n.mazmun_xesh, 'manba_mos', v_mos, 'ozgargan', case when v_xulosa in ('ozgargan', 'yangi_tahrir') then coalesce(v_farq, '[]'::jsonb) else '[]'::jsonb end, 'tekshirildi', now()),
    'korish', k->>'daraja', 'tomon', v_tomon);
end $$;

-- Imzo (t2_imzo) QR i: shu hujjat nusxasi nashr bo'lsa - o'sha nashr tokeni (holat yuqoridagi o'qishdan olinadi), aks holda NULL. Faqat shlyuz ichida ishlatiladi.
create or replace function public.t2_nashr_imzodan_v1(p_token text) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select jsonb_build_object('ok', true, 'nashr_token', (select n.token from public.t2_imzo i join public.t2_nashr n on n.hujjat_id = i.hujjat_id
    where i.token = p_token and p_token ~ '^[A-Za-z0-9_-]{22}$' order by n.id desc limit 1))
$$;

do $g$
declare f record;
begin
  for f in select p.oid::regprocedure as sig from pg_proc p where p.pronamespace = 'public'::regnamespace
     and (p.proname like 't2\_nashr\_%' or p.proname like '\_t2\_nashr\_%') loop
    execute format('revoke all on function %s from public, anon, authenticated', f.sig);
    execute format('grant execute on function %s to service_role', f.sig);
  end loop;
end $g$;
commit;
