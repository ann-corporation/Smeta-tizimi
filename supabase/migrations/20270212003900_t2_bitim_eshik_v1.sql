-- T2-BITIM-ESHIK-V1 (F7 yadro: ikkinchi tomon eshigi + «Yangi bitim» + bitim suhbati kartalari; egasi 08.12 qarorlari).
-- Hujjat: docs/architecture/ekotizim/E10_BITIM_ESHIK.md. QO'LLANMAYDI (egasi tasdiqlaydi). Prodga yozuv YO'Q — faqat sxema + RPC.
--
-- NIMA QO'SHILADI (mavjud t2_bitim reestri ustiga; pul, token, kompaniya 17 qoidalari TEGILMAYDI):
--   t2_bitim.nom + manba_jadval='mustaqil'  — «Yangi bitim» (manba shartnoma/aloqa yo'q, tashqi tomon hali tizimda yo'q). Obyektlar: t2_bitim_obyekt.
--   t2_bitim_taklif   — imzolangan (HMAC) havola/telegram taklifi: bazada FAQAT sha256 xesh, muddatli, tomon o'rniga bitta faol.
--   t2_bitim_mehmon   — hisobsiz mehmon (taklif orqali kirgan odam): faqat shu bitimning shu tomoni; sessiya — xesh. Keyin kompaniya bilan da'vo.
--   t2_bitim_karta    — bitim suhbati KARTALARI (xabar/hujjat/imzo/yuklama/javob): matn, summa YO'Q. Chat xabarlari (Suhbat DO) bu yerga yozilmaydi.
--
-- KO'RINISH: mehmon faqat o'z bitimini ko'radi (nom, tomonlar, holat chizig'i, kartalar). Summa HECH QACHON (mehmon) — t2_bitim_ol_v1 qoidasi o'zgarmadi.
-- PUL: ikkinchi tomon amallari (imzo, javob, ko'rish, o'z ma'lumotini yuklash) BEPUL — token yechilmaydi, token jadvallari tegilmaydi.
-- Idempotent yozuvlar: karta_qosh / yangi / taklif — operation_id (unique indeks); karta_amal — holat mashinasi (takror = o'sha natija).
-- Faqat service_role (shlyuzlar /api/bitim va /api/bitim-eshik). t2_qator o'quvchisi YO'Q (versiya: texnik).
set local statement_timeout = '120s';

-- ───────────── 1. t2_bitim kengaytmasi: mustaqil bitim ─────────────
create sequence if not exists public.t2_bitim_mustaqil_seq;
revoke all on sequence public.t2_bitim_mustaqil_seq from public, anon, authenticated;
alter table public.t2_bitim add column if not exists nom text;
do $$ begin
  if not exists (select 1 from pg_constraint where conrelid = 'public.t2_bitim'::regclass and conname = 't2_bitim_nom_check') then
    alter table public.t2_bitim add constraint t2_bitim_nom_check check (nom is null or length(btrim(nom)) between 2 and 200);
  end if;
  alter table public.t2_bitim drop constraint if exists t2_bitim_manba_jadval_check;
  alter table public.t2_bitim add constraint t2_bitim_manba_jadval_check
    check (manba_jadval in ('t2_shartnoma','t2_tomon_aloqa','t2_buyurtma','t2_lab_sinov_sorov','t2_sotuv_bitim','mustaqil'));
  if not exists (select 1 from pg_constraint where conrelid = 'public.t2_bitim'::regclass and conname = 't2_bitim_mustaqil_nom_check') then
    alter table public.t2_bitim add constraint t2_bitim_mustaqil_nom_check check (manba_jadval <> 'mustaqil' or nom is not null);
  end if;
end $$;
create unique index if not exists t2_bitim_mustaqil_op_uidx on public.t2_bitim (operation_id) where manba_jadval = 'mustaqil' and operation_id is not null;

create table if not exists public.t2_bitim_obyekt (
  bitim_id bigint not null references public.t2_bitim(id) on delete cascade,
  obyekt_id bigint not null references public.t2_obyekt(id),
  primary key (bitim_id, obyekt_id)
);
create index if not exists t2_bitim_obyekt_obyekt_idx on public.t2_bitim_obyekt (obyekt_id);
alter table public.t2_bitim_obyekt enable row level security;
revoke all on public.t2_bitim_obyekt from anon, authenticated;

-- ───────────── 2. Taklif, mehmon, karta ─────────────
create table if not exists public.t2_bitim_taklif (
  id bigint generated always as identity primary key,
  bitim_id bigint not null references public.t2_bitim(id) on delete cascade,
  tomon_id bigint not null references public.t2_bitim_tomon(id) on delete cascade,
  token_xesh text not null check (token_xesh ~ '^[0-9a-f]{64}$'),
  kirish_usuli text not null references public.t2_bitim_kirish_usul(kalit),
  holat text not null default 'faol' check (holat in ('faol','almashtirildi','bekor','ishlatildi')),
  muddat timestamptz not null,
  yaratdi_actor_id bigint references public.t2_foydalanuvchi(id),
  operation_id uuid,
  yaratildi timestamptz not null default now()
);
create unique index if not exists t2_bitim_taklif_token_uidx on public.t2_bitim_taklif (token_xesh);
create unique index if not exists t2_bitim_taklif_faol_uidx on public.t2_bitim_taklif (tomon_id) where holat = 'faol';
create unique index if not exists t2_bitim_taklif_op_uidx on public.t2_bitim_taklif (bitim_id, operation_id) where operation_id is not null;
alter table public.t2_bitim_taklif enable row level security;
revoke all on public.t2_bitim_taklif from anon, authenticated;

create table if not exists public.t2_bitim_mehmon (
  id bigint generated always as identity primary key,
  bitim_id bigint not null references public.t2_bitim(id) on delete cascade,
  tomon_id bigint not null references public.t2_bitim_tomon(id) on delete cascade,
  taklif_id bigint references public.t2_bitim_taklif(id) on delete set null,
  ism text not null check (length(btrim(ism)) between 2 and 80),
  sessiya_xesh text not null check (sessiya_xesh ~ '^[0-9a-f]{64}$'),
  telegram_user_id bigint,
  telegram_chat_id bigint,
  holat text not null default 'faol' check (holat in ('faol','chiqgan')),
  sessiya_tugaydi timestamptz not null default now() + interval '90 days',
  kompaniya_id bigint references public.t2_kompaniya(id),
  talab_actor_id bigint references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now()
);
create unique index if not exists t2_bitim_mehmon_sessiya_uidx on public.t2_bitim_mehmon (sessiya_xesh);
create unique index if not exists t2_bitim_mehmon_tg_uidx on public.t2_bitim_mehmon (tomon_id, telegram_user_id) where telegram_user_id is not null and holat = 'faol';
create index if not exists t2_bitim_mehmon_tomon_idx on public.t2_bitim_mehmon (tomon_id) where holat = 'faol';
alter table public.t2_bitim_mehmon enable row level security;
revoke all on public.t2_bitim_mehmon from anon, authenticated;

create table if not exists public.t2_bitim_karta (
  id bigint generated always as identity primary key,
  bitim_id bigint not null references public.t2_bitim(id) on delete cascade,
  qadam text not null check (qadam in ('kelishuv','ijro','topshirish','tolov')),
  turi text not null check (turi in ('xabar','hujjat','imzo','yuklama','javob')),
  sarlavha text not null check (length(btrim(sarlavha)) between 1 and 200),
  matn text check (matn is null or length(matn) <= 4000),
  malumot jsonb check (malumot is null or (jsonb_typeof(malumot) = 'object' and pg_column_size(malumot) <= 8192)),
  muallif_rol text not null check (muallif_rol in ('buyurtmachi','ijrochi','nazoratchi','vakil')),
  muallif_kompaniya_id bigint references public.t2_kompaniya(id),
  muallif_actor_id bigint references public.t2_foydalanuvchi(id),
  muallif_mehmon_id bigint references public.t2_bitim_mehmon(id),
  muallif_nom text not null,
  kutilgan_rol text check (kutilgan_rol is null or kutilgan_rol in ('buyurtmachi','ijrochi','nazoratchi')),
  ota_karta_id bigint references public.t2_bitim_karta(id),
  holat text not null default 'ochiq' check (holat in ('ochiq','bajarildi','bekor')),
  bajardi_rol text,
  bajardi_nom text,
  bajarildi timestamptz,
  bajardi_usul text check (bajardi_usul is null or bajardi_usul in ('hisob','havola')), -- 'havola' = hisobsiz mehmon (TASDIQLANMAGAN, yuridik imzo emas)
  operation_id uuid,
  yaratildi timestamptz not null default now(),
  check (muallif_actor_id is null or muallif_mehmon_id is null),
  check (turi <> 'imzo' or kutilgan_rol is not null)
);
create index if not exists t2_bitim_karta_bitim_idx on public.t2_bitim_karta (bitim_id, id);
create unique index if not exists t2_bitim_karta_op_uidx on public.t2_bitim_karta (bitim_id, operation_id) where operation_id is not null;
alter table public.t2_bitim_karta enable row level security;
revoke all on public.t2_bitim_karta from anon, authenticated;

-- ───────────── 3. Mavjud yordamchilarni mustaqil bitimga o'rgatish (qolgan xatti-harakat o'zgarmagan) ─────────────
create or replace function public._t2_bitim_obyektlar_v1(p_bitim_id bigint) returns bigint[]
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(case b.manba_jadval
      when 't2_shartnoma' then
        (select array_agg(g.obyekt_id order by g.obyekt_id) from public.t2_shartnoma_bog g
          where g.shartnoma_id = b.manba_id and g.holat = 'faol')
      when 't2_tomon_aloqa' then
        (select array_agg(distinct x.oid order by x.oid) from (
           select g.obyekt_id as oid from public.t2_tomon_grant g
            where g.aloqa_id = b.manba_id and g.holat = 'faol' and g.obyekt_id is not null
           union
           select o.id from public.t2_tomon_grant g join public.t2_obyekt o on o.loyiha_id = g.loyiha_id and o.kompaniya_id = g.beruvchi_kompaniya_id
            where g.aloqa_id = b.manba_id and g.holat = 'faol' and g.obyekt_id is null and g.loyiha_id is not null) x)
      when 't2_buyurtma' then (select array[x.obyekt_id] from public.t2_buyurtma x where x.id = b.manba_id and x.obyekt_id is not null)
      when 't2_lab_sinov_sorov' then (select array[x.obyekt_id] from public.t2_lab_sinov_sorov x where x.murojaat_id = b.manba_id and x.obyekt_id is not null)
      when 'mustaqil' then (select array_agg(x.obyekt_id order by x.obyekt_id) from public.t2_bitim_obyekt x where x.bitim_id = b.id)
    end, '{}'::bigint[])
    from public.t2_bitim b where b.id = p_bitim_id
$$;

create or replace function public._t2_bitim_nom_v1(p_bitim_id bigint) returns text
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(
    case b.manba_jadval
      when 't2_shartnoma' then (select concat_ws(' — ', s.raqam, s.nom) from public.t2_shartnoma s where s.id = b.manba_id)
      when 't2_tomon_aloqa' then (select coalesce(nullif(btrim(a.nom), ''), a.taklif_rol || ' ↔ ' || a.qabul_rol) from public.t2_tomon_aloqa a where a.id = b.manba_id)
      when 'mustaqil' then b.nom
    end, t.nom)
    from public.t2_bitim b join public.t2_bitim_turi t on t.kalit = b.turi
   where b.id = p_bitim_id
$$;

-- Holat chizig'i: mustaqil bitimda qadam «imzo» kartasi bajarilganda yopiladi (pul/hujjat manbasi yo'q — faqat tomonlar tasdig'i).
create or replace function public._t2_bitim_holat_v1(p_bitim_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare b public.t2_bitim; v_obs bigint[]; v_k boolean := false; v_i boolean := false; v_t boolean := false; v_p boolean := false;
        a public.t2_tomon_aloqa; s public.t2_shartnoma; v_qadam text[] := array['kelishuv','ijro','topshirish','tolov']; v_holat boolean[]; v_joriy text;
begin
  select * into b from public.t2_bitim where id = p_bitim_id;
  if not found then return null; end if;
  v_obs := public._t2_bitim_obyektlar_v1(p_bitim_id);
  if b.manba_jadval = 'mustaqil' then
    v_k := exists (select 1 from public.t2_bitim_karta x where x.bitim_id = b.id and x.turi = 'imzo' and x.holat = 'bajarildi' and x.bajardi_usul = 'hisob' and x.qadam = 'kelishuv');
    v_i := exists (select 1 from public.t2_bitim_karta x where x.bitim_id = b.id and x.turi = 'imzo' and x.holat = 'bajarildi' and x.bajardi_usul = 'hisob' and x.qadam = 'ijro');
    v_t := exists (select 1 from public.t2_bitim_karta x where x.bitim_id = b.id and x.turi = 'imzo' and x.holat = 'bajarildi' and x.bajardi_usul = 'hisob' and x.qadam = 'topshirish');
    v_p := exists (select 1 from public.t2_bitim_karta x where x.bitim_id = b.id and x.turi = 'imzo' and x.holat = 'bajarildi' and x.bajardi_usul = 'hisob' and x.qadam = 'tolov');
  elsif b.manba_jadval = 't2_shartnoma' then
    select * into s from public.t2_shartnoma where id = b.manba_id;
    if found then
      v_k := s.holat in ('faol', 'yopilgan');
      v_i := exists (select 1 from public.t2_akt x where x.kompaniya_id = s.kompaniya_id and x.holat <> 'bekor'
                       and (x.shartnoma_id = s.id or (x.shartnoma_id is null and x.obyekt_id = any (v_obs))));
      v_t := exists (select 1 from public.t2_akt x where x.kompaniya_id = s.kompaniya_id and x.tur = 'f2' and x.holat = 'tasdiqlangan'
                       and (x.shartnoma_id = s.id or (x.shartnoma_id is null and x.obyekt_id = any (v_obs))));
      v_p := exists (select 1 from public.t2_tolov x where x.shartnoma_id = s.id and x.holat = 'faol');
    end if;
  elsif b.manba_jadval = 't2_tomon_aloqa' then
    select * into a from public.t2_tomon_aloqa where id = b.manba_id;
    if found then
      v_k := a.holat in ('faol', 'toxtatilgan', 'yopilgan');
      v_p := exists (select 1 from public.t2_tomon_tolov x where x.aloqa_id = a.id and x.holat = 'tasdiqlangan');
      if b.turi = 'subpudrat' then
        v_i := exists (select 1 from public.t2_sub_topshiriq x where x.aloqa_id = a.id and x.holat = 'faol')
            or exists (select 1 from public.t2_sub_akt x where x.aloqa_id = a.id and x.holat <> 'bekor');
        v_t := exists (select 1 from public.t2_sub_akt x where x.aloqa_id = a.id and x.holat = 'qabul');
      elsif b.turi = 'yetkazib_berish' then
        v_i := exists (select 1 from public.t2_buyurtma x where x.aloqa_id = a.id
                         and x.holat in ('bajarilmoqda','tayyor','topshirildi','qabul_qilindi_yakuniy','qisman'));
        v_t := exists (select 1 from public.t2_buyurtma x where x.aloqa_id = a.id
                         and x.holat in ('topshirildi','qabul_qilindi_yakuniy','qisman'));
      elsif b.turi = 'laboratoriya' then
        v_i := exists (select 1 from public.t2_lab_sinov_sorov x
                        where x.kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and x.lab_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id));
        v_t := exists (select 1 from public.t2_lab_sinov_sorov x
                        where x.kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id) and x.lab_kompaniya_id in (a.taklif_kompaniya_id, a.qabul_kompaniya_id)
                          and (x.natija in ('mos','mos_emas') or x.protokol_raqam is not null));
      end if;
    end if;
  end if;
  v_holat := array[v_k, v_i, v_t, v_p];
  for i in 1..4 loop
    if not v_holat[i] then v_joriy := v_qadam[i]; exit; end if;
  end loop;
  return jsonb_build_object('joriy', v_joriy, 'qadamlar', jsonb_build_array(
    jsonb_build_object('kalit', 'kelishuv', 'bajarildi', v_k), jsonb_build_object('kalit', 'ijro', 'bajarildi', v_i),
    jsonb_build_object('kalit', 'topshirish', 'bajarildi', v_t), jsonb_build_object('kalit', 'tolov', 'bajarildi', v_p)));
end $$;

-- ───────────── 4. Ichki yordamchilar ─────────────
-- Faol mehmon sessiyasi (xesh bo'yicha): taklif/bitim/tomon holati ham tekshiriladi. Yaroqsiz -> bo'sh.
create or replace function public._t2_bitim_mehmon_v1(p_sessiya_xesh text) returns public.t2_bitim_mehmon
language sql stable security definer set search_path = public, pg_temp as $$
  select m.* from public.t2_bitim_mehmon m
    join public.t2_bitim b on b.id = m.bitim_id and b.holat <> 'bekor'
    join public.t2_bitim_tomon t on t.id = m.tomon_id and t.holat in ('kutilmoqda', 'faol')
    join public.t2_bitim_taklif k on k.id = m.taklif_id and k.holat = 'faol' and k.muddat > now()
   where m.sessiya_xesh = p_sessiya_xesh and m.holat = 'faol' and m.sessiya_tugaydi > now()
$$;

-- Kartalar (eng so'nggi p_limit ta, eskidan yangiga). Summa yo'q.
create or replace function public._t2_bitim_kartalar_v1(p_bitim_id bigint, p_limit integer default 100) returns jsonb
language sql stable security definer set search_path = public, pg_temp as $$
  select coalesce(jsonb_agg(jsonb_build_object(
           'id', x.id, 'qadam', x.qadam, 'turi', x.turi, 'sarlavha', x.sarlavha, 'matn', x.matn, 'malumot', x.malumot,
           'muallif_rol', x.muallif_rol, 'muallif_nom', x.muallif_nom, 'kutilgan_rol', x.kutilgan_rol, 'ota_karta_id', x.ota_karta_id,
           'holat', x.holat, 'bajardi_rol', x.bajardi_rol, 'bajardi_nom', x.bajardi_nom, 'bajarildi', x.bajarildi, 'bajardi_usul', x.bajardi_usul, 'yaratildi', x.yaratildi) order by x.id), '[]'::jsonb)
    from (select * from public.t2_bitim_karta where bitim_id = p_bitim_id order by id desc limit greatest(1, least(coalesce(p_limit, 100), 300))) x
$$;

-- Karta yozish (ichki; chaqiruvchi huquqni tekshirgan). Idempotent: (bitim_id, operation_id).
create or replace function public._t2_bitim_karta_yoz_v1(p_bitim_id bigint, p_qadam text, p_turi text, p_sarlavha text, p_matn text, p_malumot jsonb,
  p_rol text, p_kompaniya_id bigint, p_actor_id bigint, p_mehmon_id bigint, p_nom text, p_kutilgan_rol text, p_ota bigint, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_id bigint; v_ota public.t2_bitim_karta;
begin
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_qadam not in ('kelishuv','ijro','topshirish','tolov') or p_turi not in ('xabar','hujjat','imzo','yuklama','javob') then
    return jsonb_build_object('ok', false, 'code', 'NOTOGRI');
  end if;
  if length(btrim(coalesce(p_sarlavha, ''))) not between 1 and 200 or length(coalesce(p_matn, '')) > 4000 then return jsonb_build_object('ok', false, 'code', 'NOTOGRI'); end if;
  if p_malumot is not null and (jsonb_typeof(p_malumot) <> 'object' or pg_column_size(p_malumot) > 8192) then return jsonb_build_object('ok', false, 'code', 'NOTOGRI'); end if;
  if p_kutilgan_rol is not null and p_kutilgan_rol not in ('buyurtmachi','ijrochi','nazoratchi') then return jsonb_build_object('ok', false, 'code', 'NOTOGRI'); end if;
  if p_turi = 'imzo' and p_kutilgan_rol is null then return jsonb_build_object('ok', false, 'code', 'IMZO_KIMDAN'); end if;
  if p_turi = 'javob' then
    select * into v_ota from public.t2_bitim_karta where id = p_ota and bitim_id = p_bitim_id;
    if not found then return jsonb_build_object('ok', false, 'code', 'OTA_YOQ'); end if;
  elsif p_ota is not null then return jsonb_build_object('ok', false, 'code', 'NOTOGRI');
  end if;
  select id into v_id from public.t2_bitim_karta where bitim_id = p_bitim_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'karta_id', v_id, 'takror', true); end if;
  -- Kvota: mehmon - FAQAT o'zi (soatiga 60); bitim bo'yicha umumiy 300 faqat a'zolar kartalarini sanaydi (bitta mehmon butun bitimni to'ldira olmaydi).
  if p_mehmon_id is not null then
    if (select count(*) from public.t2_bitim_karta where muallif_mehmon_id = p_mehmon_id and yaratildi > now() - interval '1 hour') >= 60 then
      return jsonb_build_object('ok', false, 'code', 'LIMIT');
    end if;
  elsif (select count(*) from public.t2_bitim_karta where bitim_id = p_bitim_id and muallif_mehmon_id is null and yaratildi > now() - interval '1 hour') >= 300 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT');
  end if;
  insert into public.t2_bitim_karta (bitim_id, qadam, turi, sarlavha, matn, malumot, muallif_rol, muallif_kompaniya_id, muallif_actor_id, muallif_mehmon_id,
                                     muallif_nom, kutilgan_rol, ota_karta_id, operation_id)
  values (p_bitim_id, p_qadam, p_turi, btrim(p_sarlavha), nullif(btrim(coalesce(p_matn, '')), ''), p_malumot, p_rol, p_kompaniya_id, p_actor_id, p_mehmon_id,
          left(btrim(p_nom), 200), p_kutilgan_rol, p_ota, p_operation_id)
  returning id into v_id;
  -- Javob: unga javob kutilgan karta (xabar/hujjat/yuklama) yopiladi. Imzo kartasi faqat imzolanganda yopiladi.
  if p_turi = 'javob' then
    update public.t2_bitim_karta set holat = 'bajarildi', bajardi_rol = p_rol, bajardi_nom = left(btrim(p_nom), 200), bajarildi = now(),
         bajardi_usul = case when p_mehmon_id is not null then 'havola' else 'hisob' end
     where id = p_ota and holat = 'ochiq' and turi in ('xabar', 'hujjat', 'yuklama')
       and kutilgan_rol = case p_rol when 'vakil' then 'buyurtmachi' else p_rol end;
  end if;
  return jsonb_build_object('ok', true, 'karta_id', v_id);
end $$;

-- Kartada amal (ichki; huquq chaqiruvchida): imzola / korildi / (javob alohida karta). Holat mashinasi: takror = o'sha natija.
create or replace function public._t2_bitim_karta_amal_v1(p_bitim_id bigint, p_karta_id bigint, p_amal text, p_rol text, p_nom text, p_mehmon boolean default false) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare k public.t2_bitim_karta; v_ammo text := case p_rol when 'vakil' then 'buyurtmachi' else p_rol end;
begin
  if p_amal not in ('imzola', 'korildi') then return jsonb_build_object('ok', false, 'code', 'NOTOGRI'); end if;
  select * into k from public.t2_bitim_karta where id = p_karta_id and bitim_id = p_bitim_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if k.kutilgan_rol is distinct from v_ammo then return jsonb_build_object('ok', false, 'code', 'SIZ_EMAS'); end if;
  if p_amal = 'imzola' and k.turi <> 'imzo' then return jsonb_build_object('ok', false, 'code', 'IMZO_EMAS'); end if;
  if p_amal = 'korildi' and k.turi = 'imzo' then return jsonb_build_object('ok', false, 'code', 'IMZO_KERAK'); end if;
  if k.holat = 'bajarildi' then return jsonb_build_object('ok', true, 'karta_id', k.id, 'takror', true, 'bajardi_nom', k.bajardi_nom); end if;
  if k.holat <> 'ochiq' then return jsonb_build_object('ok', false, 'code', 'YOPIQ'); end if;
  update public.t2_bitim_karta set holat = 'bajarildi', bajardi_rol = p_rol, bajardi_nom = left(btrim(p_nom), 200), bajarildi = now(),
         bajardi_usul = case when coalesce(p_mehmon, false) then 'havola' else 'hisob' end where id = k.id;
  return jsonb_build_object('ok', true, 'karta_id', k.id);
end $$;

-- ───────────── 5. «Yangi bitim» ─────────────
-- Egasi (kompaniya a'zosi, company.member.manage) yangi bitim ochadi: yo mavjud shartnomadan (pudrat), yo mustaqil (nom + obyektlar).
-- Qarshi tomon tizimda yo'q: «kutilmoqda» o'rni (nom = tashqi_nom), havola/telegram bilan to'ldiriladi — kompaniya biz tomondan yaratilmaydi.
create or replace function public.t2_bitim_yangi_v1(p_actor_id bigint, p_kompaniya_id bigint, p_turi text, p_nom text, p_qarshi_nom text,
  p_obyektlar bigint[], p_shartnoma_id bigint, p_kirish_usuli text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare bt public.t2_bitim_turi; v_id bigint; v_manba text; v_mid bigint; v_nom text := nullif(btrim(coalesce(p_nom, '')), '');
        v_qnom text := nullif(btrim(coalesce(p_qarshi_nom, '')), ''); v_mrol text; v_qrol text; v_obs bigint[] := coalesce(p_obyektlar, '{}'::bigint[]);
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.member.manage');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select b.id into v_id from public.t2_bitim b where b.operation_id = p_operation_id and b.egasi_kompaniya_id = p_kompaniya_id and b.yaratdi_actor_id = p_actor_id order by b.id limit 1;
  if found then return jsonb_build_object('ok', true, 'bitim_id', v_id, 'takror', true); end if;
  select * into bt from public.t2_bitim_turi where kalit = p_turi and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'TUR_YOQ'); end if;
  if v_qnom is null or length(v_qnom) < 2 or length(v_qnom) > 200 then return jsonb_build_object('ok', false, 'code', 'QARSHI_NOM_KERAK'); end if;
  if not exists (select 1 from public.t2_bitim_kirish_usul where kalit = coalesce(p_kirish_usuli, 'havola') and faol) then
    return jsonb_build_object('ok', false, 'code', 'USUL_YOPIQ');
  end if;
  if not public._t2_kirish_limit_v1('bitim_yangi', p_actor_id::text, interval '1 hour', 30) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  if p_shartnoma_id is not null then
    if p_turi <> 'pudrat' then return jsonb_build_object('ok', false, 'code', 'FAQAT_PUDRAT'); end if;
    if not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id and s.holat <> 'bekor') then
      return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_YOQ');
    end if;
    select b.id into v_id from public.t2_bitim b where b.manba_jadval = 't2_shartnoma' and b.manba_id = p_shartnoma_id;
    if found then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON', 'bitim_id', v_id); end if;
    v_manba := 't2_shartnoma'; v_mid := p_shartnoma_id; v_obs := '{}'::bigint[];
  else
    if v_nom is null or length(v_nom) < 2 or length(v_nom) > 200 then return jsonb_build_object('ok', false, 'code', 'NOM_KERAK'); end if;
    if cardinality(v_obs) > 50 or exists (select 1 from unnest(v_obs) o where not exists (select 1 from public.t2_obyekt x where x.id = o and x.kompaniya_id = p_kompaniya_id)) then
      return jsonb_build_object('ok', false, 'code', 'OBYEKT_BEGONA');
    end if;
    v_manba := 'mustaqil'; v_mid := nextval('public.t2_bitim_mustaqil_seq');
  end if;
  -- Pudratda egasi = ijrochi (buyurtmachi tashqarida); qolgan turlarda egasi buyurtmachi (pudratchi / xaridor), ijrochi tashqarida (turlar katalogi).
  v_mrol := case when p_turi = 'pudrat' then 'ijrochi' else 'buyurtmachi' end;
  v_qrol := case when v_mrol = 'ijrochi' then 'buyurtmachi' else 'ijrochi' end;
  begin
    insert into public.t2_bitim (turi, egasi_kompaniya_id, manba_jadval, manba_id, nom, yaratdi_actor_id, operation_id)
    values (p_turi, p_kompaniya_id, v_manba, v_mid, case when v_manba = 'mustaqil' then v_nom end, p_actor_id, p_operation_id)
    returning id into v_id;
  exception when unique_violation then
    return jsonb_build_object('ok', false, 'code', 'ALLAQACHON');
  end;
  insert into public.t2_bitim_tomon (bitim_id, rol, kompaniya_id, holat) values (v_id, v_mrol, p_kompaniya_id, 'faol');
  insert into public.t2_bitim_tomon (bitim_id, rol, tashqi_nom, kirish_usuli, holat) values (v_id, v_qrol, v_qnom, coalesce(p_kirish_usuli, 'havola'), 'kutilmoqda');
  if cardinality(v_obs) > 0 then
    insert into public.t2_bitim_obyekt (bitim_id, obyekt_id) select v_id, o from unnest(v_obs) o on conflict do nothing;
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bitim_yangi', 'bitim', null,
    format('bitim=%s turi=%s manba=%s qarshi=%s', v_id, p_turi, v_manba, left(v_qnom, 80)), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'bitim_id', v_id, 'qarshi_rol', v_qrol);
end $$;

-- ───────────── 6. Taklif (havola / telegram) ─────────────
-- Token BFF da yaratiladi (HMAC(operation_id) -> takror chaqiruv o'sha havolani beradi); bazada faqat sha256 xesh.
create or replace function public.t2_bitim_taklif_yarat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint, p_token_xesh text,
  p_kirish_usuli text, p_soat integer, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text; tm public.t2_bitim_tomon; v_id bigint; v_soat integer := coalesce(p_soat, 168); v_mavjud public.t2_bitim_taklif;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.member.manage');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_token_xesh is null or p_token_xesh !~ '^[0-9a-f]{64}$' or v_soat not between 1 and 720 then return jsonb_build_object('ok', false, 'code', 'NOTOGRI'); end if;
  if not exists (select 1 from public.t2_bitim_kirish_usul where kalit = coalesce(p_kirish_usuli, 'havola') and faol) then return jsonb_build_object('ok', false, 'code', 'USUL_YOPIQ'); end if;
  v_rol := public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, p_bitim_id, null);
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v_rol not in ('ijrochi', 'buyurtmachi') then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  select * into v_mavjud from public.t2_bitim_taklif where bitim_id = p_bitim_id and operation_id = p_operation_id;
  if found then
    if v_mavjud.token_xesh = p_token_xesh then return jsonb_build_object('ok', true, 'taklif_id', v_mavjud.id, 'takror', true, 'muddat', v_mavjud.muddat); end if;
    return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BOSHQA');
  end if;
  select * into tm from public.t2_bitim_tomon where bitim_id = p_bitim_id and holat = 'kutilmoqda' order by id limit 1;
  if not found then return jsonb_build_object('ok', false, 'code', 'KUTILAYOTGAN_TOMON_YOQ'); end if;
  if not public._t2_kirish_limit_v1('bitim_taklif_yarat', p_actor_id::text, interval '1 hour', 30) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  update public.t2_bitim_taklif set holat = 'almashtirildi' where tomon_id = tm.id and holat = 'faol';
  update public.t2_bitim_mehmon set holat = 'chiqgan' where tomon_id = tm.id and holat = 'faol' and kompaniya_id is null; -- eski havola bilan kirganlar chiqariladi
  insert into public.t2_bitim_taklif (bitim_id, tomon_id, token_xesh, kirish_usuli, muddat, yaratdi_actor_id, operation_id)
  values (p_bitim_id, tm.id, p_token_xesh, coalesce(p_kirish_usuli, 'havola'), now() + make_interval(hours => v_soat), p_actor_id, p_operation_id)
  returning id into v_id;
  update public.t2_bitim_tomon set kirish_usuli = coalesce(p_kirish_usuli, 'havola') where id = tm.id;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bitim_taklif_yarat', 'bitim', null,
    format('bitim=%s tomon=%s usul=%s soat=%s', p_bitim_id, tm.rol, coalesce(p_kirish_usuli, 'havola'), v_soat), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'taklif_id', v_id, 'tomon_rol', tm.rol, 'tomon_nom', public._t2_bitim_tomon_nom_v1(tm.id), 'muddat', now() + make_interval(hours => v_soat));
end $$;

-- Takliflarni bekor qilish + shu tomonning hisobsiz mehmonlarini chiqarish (chiqgan).
create or replace function public.t2_bitim_taklif_bekor_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text; v_n integer; v_m integer;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.member.manage');
  v_rol := public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, p_bitim_id, null);
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v_rol not in ('ijrochi', 'buyurtmachi') then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  update public.t2_bitim_taklif set holat = 'bekor' where bitim_id = p_bitim_id and holat = 'faol';
  get diagnostics v_n = row_count;
  update public.t2_bitim_mehmon m set holat = 'chiqgan' where m.bitim_id = p_bitim_id and m.holat = 'faol' and m.kompaniya_id is null
     and exists (select 1 from public.t2_bitim_tomon t where t.id = m.tomon_id and t.holat = 'kutilmoqda');
  get diagnostics v_m = row_count;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bitim_taklif_bekor', 'bitim', null, format('bitim=%s taklif=%s mehmon=%s', p_bitim_id, v_n, v_m), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'bekor_taklif', v_n, 'chiqarilgan_mehmon', v_m);
end $$;

-- Egasi bitta mehmonni chiqaradi (chiqarish).
create or replace function public.t2_bitim_mehmon_chiqar_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint, p_mehmon_id bigint) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text; v_n integer;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.member.manage');
  v_rol := public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, p_bitim_id, null);
  if v_rol is null or not exists (select 1 from public.t2_bitim where id = p_bitim_id and egasi_kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  update public.t2_bitim_mehmon set holat = 'chiqgan' where id = p_mehmon_id and bitim_id = p_bitim_id and holat = 'faol' and kompaniya_id is null;
  get diagnostics v_n = row_count;
  if v_n = 0 then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  perform public.t2_audit_yoz(p_kompaniya_id, 'bitim_mehmon_chiqar', 'bitim', null, format('bitim=%s mehmon=%s', p_bitim_id, p_mehmon_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true);
end $$;

-- ───────────── 7. Mehmon eshigi (hisobsiz; token + sessiya xeshlari BFF dan) ─────────────
create or replace function public.t2_bitim_eshik_kir_v1(p_token_xesh text, p_sessiya_xesh text, p_ism text,
  p_telegram_user_id bigint default null, p_telegram_chat_id bigint default null, p_ip_belgi text default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare tk public.t2_bitim_taklif; tm public.t2_bitim_tomon; v_ism text := nullif(btrim(coalesce(p_ism, '')), ''); v_id bigint;
begin
  if p_token_xesh is null or p_token_xesh !~ '^[0-9a-f]{64}$' or p_sessiya_xesh is null or p_sessiya_xesh !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'code', 'NOTOGRI');
  end if;
  -- IP chegarasi har doim (IP yo'q bo'lsa umumiy zaxira kalit, kengroq); token chegarasi FAQAT haqiqiy takliflar uchun (tasodifiy tokenlar limit qatorlarini ko'paytirmasin).
  if not public._t2_kirish_limit_v1('bitim_eshik_ip', coalesce(p_ip_belgi, 'ip-yoq'), interval '1 hour', case when p_ip_belgi is null then 400 else 40 end) then
    return jsonb_build_object('ok', false, 'code', 'LIMIT');
  end if;
  select * into tk from public.t2_bitim_taklif where token_xesh = p_token_xesh and holat = 'faol' and muddat > now();
  if not found then return jsonb_build_object('ok', false, 'code', 'TAKLIF_YOQ'); end if;
  if not public._t2_kirish_limit_v1('bitim_eshik_kir', p_token_xesh, interval '1 hour', 60) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  select * into tm from public.t2_bitim_tomon where id = tk.tomon_id and holat = 'kutilmoqda';
  if not found or not exists (select 1 from public.t2_bitim where id = tk.bitim_id and holat <> 'bekor') then return jsonb_build_object('ok', false, 'code', 'TAKLIF_YOQ'); end if;
  if v_ism is null or length(v_ism) < 2 then
    if p_telegram_user_id is null then return jsonb_build_object('ok', false, 'code', 'ISM_KERAK'); end if;
    v_ism := 'Telegram foydalanuvchi';
  end if;
  v_ism := left(v_ism, 80);
  if p_telegram_user_id is not null then
    update public.t2_bitim_mehmon set sessiya_xesh = p_sessiya_xesh, ism = v_ism, telegram_chat_id = coalesce(p_telegram_chat_id, telegram_chat_id),
           sessiya_tugaydi = now() + interval '90 days', taklif_id = tk.id
     where tomon_id = tm.id and telegram_user_id = p_telegram_user_id and holat = 'faol' returning id into v_id;
    if found then return jsonb_build_object('ok', true, 'mehmon_id', v_id, 'bitim_id', tk.bitim_id, 'tomon_rol', tm.rol, 'takror', true); end if;
  end if;
  if (select count(*) from public.t2_bitim_mehmon where tomon_id = tm.id and holat = 'faol') >= 20 then return jsonb_build_object('ok', false, 'code', 'MEHMON_LIMIT'); end if;
  insert into public.t2_bitim_mehmon (bitim_id, tomon_id, taklif_id, ism, sessiya_xesh, telegram_user_id, telegram_chat_id)
  values (tk.bitim_id, tm.id, tk.id, v_ism, p_sessiya_xesh, p_telegram_user_id, p_telegram_chat_id) returning id into v_id;
  return jsonb_build_object('ok', true, 'mehmon_id', v_id, 'bitim_id', tk.bitim_id, 'tomon_rol', tm.rol);
end $$;

-- Mehmon ko'rinishi: FAQAT shu bitim; summa yo'q; boshqa bitim/obyekt/kompaniya ma'lumoti yo'q.
create or replace function public.t2_bitim_eshik_ol_v1(p_sessiya_xesh text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare m public.t2_bitim_mehmon; b public.t2_bitim; bt public.t2_bitim_turi; tm public.t2_bitim_tomon; v_obs bigint[];
begin
  m := public._t2_bitim_mehmon_v1(p_sessiya_xesh);
  if m.id is null then return jsonb_build_object('ok', false, 'code', 'SESSIYA_YOQ'); end if;
  select * into b from public.t2_bitim where id = m.bitim_id;
  select * into bt from public.t2_bitim_turi where kalit = b.turi;
  select * into tm from public.t2_bitim_tomon where id = m.tomon_id;
  v_obs := public._t2_bitim_obyektlar_v1(b.id);
  return jsonb_build_object('ok', true,
    'mehmon', jsonb_build_object('id', m.id, 'ism', m.ism, 'rol', tm.rol, 'kompaniya_bor', m.kompaniya_id is not null, 'tomon_holat', tm.holat),
    'bitim', jsonb_build_object('id', b.id, 'turi', b.turi, 'turi_nom', bt.nom, 'turi_nom_ru', bt.nom_ru, 'nom', public._t2_bitim_nom_v1(b.id), 'holat', b.holat,
      'mening_rolim', tm.rol,
      'obyektlar', (select coalesce(jsonb_agg(jsonb_build_object('id', o.id, 'nom', o.nom) order by o.id), '[]'::jsonb) from public.t2_obyekt o where o.id = any (v_obs)),
      'tomonlar', (select coalesce(jsonb_agg(jsonb_build_object('rol', t.rol, 'nom', public._t2_bitim_tomon_nom_v1(t.id), 'holat', t.holat, 'ozimiz', t.id = tm.id)
                                             order by case t.rol when 'buyurtmachi' then 1 when 'ijrochi' then 2 else 3 end), '[]'::jsonb)
                     from public.t2_bitim_tomon t where t.bitim_id = b.id and t.holat <> 'chiqgan'),
      'bosqichlar', bt.bosqichlar,
      'holat_chizigi', public._t2_bitim_holat_v1(b.id)),
    'kartalar', public._t2_bitim_kartalar_v1(b.id, 100));
end $$;

create or replace function public.t2_bitim_eshik_karta_qosh_v1(p_sessiya_xesh text, p_qadam text, p_turi text, p_sarlavha text, p_matn text, p_malumot jsonb,
  p_ota_karta_id bigint, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_bitim_mehmon; tm public.t2_bitim_tomon;
begin
  m := public._t2_bitim_mehmon_v1(p_sessiya_xesh);
  if m.id is null then return jsonb_build_object('ok', false, 'code', 'SESSIYA_YOQ'); end if;
  -- Mehmon faqat o'zi yozadi: xabar, o'z ma'lumotini yuklash, javob. Imzo/hujjat so'rovi — to'liq a'zo.
  if p_turi not in ('xabar', 'yuklama', 'javob') then return jsonb_build_object('ok', false, 'code', 'RUXSAT_YOQ'); end if;
  if not public._t2_kirish_limit_v1('bitim_eshik_yoz', m.id::text, interval '1 hour', 120) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  select * into tm from public.t2_bitim_tomon where id = m.tomon_id;
  return public._t2_bitim_karta_yoz_v1(m.bitim_id, p_qadam, p_turi, p_sarlavha, p_matn, p_malumot, tm.rol, null, null, m.id,
    m.ism || ' (' || coalesce(public._t2_bitim_tomon_nom_v1(tm.id), 'mehmon') || ')', null, p_ota_karta_id, p_operation_id);
end $$;

create or replace function public.t2_bitim_eshik_karta_amal_v1(p_sessiya_xesh text, p_karta_id bigint, p_amal text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_bitim_mehmon; tm public.t2_bitim_tomon;
begin
  m := public._t2_bitim_mehmon_v1(p_sessiya_xesh);
  if m.id is null then return jsonb_build_object('ok', false, 'code', 'SESSIYA_YOQ'); end if;
  if not public._t2_kirish_limit_v1('bitim_eshik_amal', m.id::text, interval '1 hour', 120) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  select * into tm from public.t2_bitim_tomon where id = m.tomon_id;
  return public._t2_bitim_karta_amal_v1(m.bitim_id, p_karta_id, p_amal, tm.rol,
    m.ism || ' (' || coalesce(public._t2_bitim_tomon_nom_v1(tm.id), 'mehmon') || ')', true);
end $$;

-- ───────────── 8. A'zo tomoni: suhbat, kartalar, da'vo ─────────────
create or replace function public.t2_bitim_suhbat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; b public.t2_bitim;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.read');
  v_rol := public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, p_bitim_id, null);
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select * into b from public.t2_bitim where id = p_bitim_id;
  return jsonb_build_object('ok', true, 'mening_rolim', v_rol, 'kartalar', public._t2_bitim_kartalar_v1(p_bitim_id, 100),
    -- Taklif holati va mehmonlar: faqat bitim egasi tomoni (qarshi tomon o'z mehmonlarini emas, o'zinikini ko'radi — shu tomon uchun yagona).
    'takliflar', case when v_rol in ('ijrochi', 'buyurtmachi') and b.egasi_kompaniya_id = p_kompaniya_id then
       (select coalesce(jsonb_agg(jsonb_build_object('id', k.id, 'tomon_rol', t.rol, 'usul', k.kirish_usuli, 'holat', k.holat, 'muddat', k.muddat,
          'faol', k.holat = 'faol' and k.muddat > now()) order by k.id desc), '[]'::jsonb)
          from public.t2_bitim_taklif k join public.t2_bitim_tomon t on t.id = k.tomon_id where k.bitim_id = p_bitim_id) else '[]'::jsonb end,
    'mehmonlar', case when v_rol in ('ijrochi', 'buyurtmachi') and b.egasi_kompaniya_id = p_kompaniya_id then
       (select coalesce(jsonb_agg(jsonb_build_object('id', m.id, 'ism', m.ism, 'tomon_rol', t.rol, 'holat', m.holat, 'yaratildi', m.yaratildi,
          'telegram', m.telegram_user_id is not null) order by m.id), '[]'::jsonb)
          from public.t2_bitim_mehmon m join public.t2_bitim_tomon t on t.id = m.tomon_id where m.bitim_id = p_bitim_id) else '[]'::jsonb end);
end $$;

create or replace function public.t2_bitim_karta_qosh_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint, p_qadam text, p_turi text, p_sarlavha text,
  p_matn text, p_malumot jsonb, p_kutilgan_rol text, p_ota_karta_id bigint, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text; v_nom text;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  v_rol := public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, p_bitim_id, null);
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if not public._t2_kirish_limit_v1('bitim_karta_yoz', p_actor_id::text, interval '1 hour', 300) then return jsonb_build_object('ok', false, 'code', 'LIMIT'); end if;
  select coalesce(f.ism, 'Foydalanuvchi') || ' (' || coalesce(k.nom, '') || ')' into v_nom
    from public.t2_kompaniya k left join public.t2_foydalanuvchi f on f.id = p_actor_id where k.id = p_kompaniya_id;
  return public._t2_bitim_karta_yoz_v1(p_bitim_id, p_qadam, p_turi, p_sarlavha, p_matn, p_malumot, v_rol, p_kompaniya_id, p_actor_id, null,
    v_nom, p_kutilgan_rol, p_ota_karta_id, p_operation_id);
end $$;

create or replace function public.t2_bitim_karta_amal_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bitim_id bigint, p_karta_id bigint, p_amal text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text; v_nom text;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.write');
  v_rol := public._t2_bitim_korish_v1(p_actor_id, p_kompaniya_id, p_bitim_id, null);
  if v_rol is null then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  select coalesce(f.ism, 'Foydalanuvchi') || ' (' || coalesce(k.nom, '') || ')' into v_nom
    from public.t2_kompaniya k left join public.t2_foydalanuvchi f on f.id = p_actor_id where k.id = p_kompaniya_id;
  return public._t2_bitim_karta_amal_v1(p_bitim_id, p_karta_id, p_amal, v_rol, v_nom);
end $$;

-- Da'vo / yangilash: hisobsiz mehmon kompaniya hisobiga ulanadi. Tomon o'rni kompaniyaga o'tadi (kutilmoqda -> faol); mehmon yozuvlari saqlanadi.
-- Huquq: da'vo qiluvchi kompaniyada company.member.manage. Sessiya siri egasini isbotlaydi (xesh).
create or replace function public.t2_bitim_mehmon_talab_v1(p_actor_id bigint, p_kompaniya_id bigint, p_sessiya_xesh text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare m public.t2_bitim_mehmon; tm public.t2_bitim_tomon;
begin
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'company.member.manage');
  m := public._t2_bitim_mehmon_v1(p_sessiya_xesh);
  if m.id is null then
    -- Takror (qo'sh bosish): shu kompaniya allaqachon da'vo qilgan sessiya -> o'sha natija.
    select x.* into m from public.t2_bitim_mehmon x join public.t2_bitim_tomon t on t.id = x.tomon_id and t.holat = 'faol' and t.kompaniya_id = p_kompaniya_id
     where x.sessiya_xesh = p_sessiya_xesh and x.holat = 'chiqgan' and x.kompaniya_id = p_kompaniya_id;
    if found then return jsonb_build_object('ok', true, 'bitim_id', m.bitim_id, 'takror', true); end if;
    return jsonb_build_object('ok', false, 'code', 'SESSIYA_YOQ');
  end if;
  select * into tm from public.t2_bitim_tomon where id = m.tomon_id for update;
  if tm.holat = 'faol' and tm.kompaniya_id = p_kompaniya_id then return jsonb_build_object('ok', true, 'bitim_id', m.bitim_id, 'takror', true); end if;
  if tm.holat <> 'kutilmoqda' then return jsonb_build_object('ok', false, 'code', 'TOMON_BAND'); end if;
  if exists (select 1 from public.t2_bitim_tomon x where x.bitim_id = m.bitim_id and x.kompaniya_id = p_kompaniya_id and x.holat = 'faol')
     or exists (select 1 from public.t2_bitim b where b.id = m.bitim_id and b.egasi_kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'O_ZI_TOMON');
  end if;
  update public.t2_bitim_tomon set kompaniya_id = p_kompaniya_id, holat = 'faol' where id = tm.id;
  update public.t2_bitim_mehmon set kompaniya_id = p_kompaniya_id, talab_actor_id = p_actor_id, holat = 'chiqgan' where tomon_id = tm.id and holat = 'faol'; -- endi to'liq a'zo tomon; mehmon sessiyalari yopiladi
  update public.t2_bitim_taklif set holat = 'ishlatildi' where tomon_id = tm.id and holat = 'faol';
  perform public.t2_audit_yoz(p_kompaniya_id, 'bitim_mehmon_talab', 'bitim', null, format('bitim=%s tomon=%s mehmon=%s', m.bitim_id, tm.rol, m.id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'bitim_id', m.bitim_id, 'tomon_rol', tm.rol);
end $$;

-- ───────────── 9. Izohlar va grantlar ─────────────
comment on function public.t2_bitim_yangi_v1(bigint,bigint,text,text,text,bigint[],bigint,text,uuid) is 'versiya: texnik. Yangi bitim (shartnomadan yoki mustaqil) + qarshi tomon «kutilmoqda» o''rni. Pul/token yo''q.';
comment on function public.t2_bitim_taklif_yarat_v1(bigint,bigint,bigint,text,text,integer,uuid) is 'versiya: texnik. Muddatli taklif (faqat sha256 xesh); tomon boshiga bitta faol.';
comment on function public.t2_bitim_taklif_bekor_v1(bigint,bigint,bigint) is 'versiya: texnik. Takliflarni bekor qiladi va hisobsiz mehmonlarni chiqaradi.';
comment on function public.t2_bitim_mehmon_chiqar_v1(bigint,bigint,bigint,bigint) is 'versiya: texnik. Egasi bitta hisobsiz mehmonni chiqaradi.';
comment on function public.t2_bitim_eshik_kir_v1(text,text,text,bigint,bigint,text) is 'versiya: texnik. Hisobsiz mehmon eshigi: taklif xeshi -> mehmon sessiyasi (limitli).';
comment on function public.t2_bitim_eshik_ol_v1(text) is 'versiya: texnik. Mehmon ko''rinishi: faqat shu bitim, summasiz.';
comment on function public.t2_bitim_eshik_karta_qosh_v1(text,text,text,text,text,jsonb,bigint,uuid) is 'versiya: texnik. Mehmon: xabar / o''z ma''lumotini yuklash / javob (bepul).';
comment on function public.t2_bitim_eshik_karta_amal_v1(text,bigint,text) is 'versiya: texnik. Mehmon: kartani imzolash / ko''rildi (bepul).';
comment on function public.t2_bitim_suhbat_v1(bigint,bigint,bigint) is 'versiya: texnik. Bitim suhbati kartalari (faqat tomon/vakil); takliflar va mehmonlar faqat egasiga.';
comment on function public.t2_bitim_karta_qosh_v1(bigint,bigint,bigint,text,text,text,text,jsonb,text,bigint,uuid) is 'versiya: texnik. A''zo: karta yozish (operation_id).';
comment on function public.t2_bitim_karta_amal_v1(bigint,bigint,bigint,bigint,text) is 'versiya: texnik. A''zo: kartani imzolash / ko''rildi.';
comment on function public.t2_bitim_mehmon_talab_v1(bigint,bigint,text) is 'versiya: texnik. Mehmon tomon o''rnini kompaniya hisobiga o''tkazadi (da''vo).';

do $$ declare f text; begin
  foreach f in array array[
    'public._t2_bitim_mehmon_v1(text)',
    'public._t2_bitim_kartalar_v1(bigint,integer)',
    'public._t2_bitim_karta_yoz_v1(bigint,text,text,text,text,jsonb,text,bigint,bigint,bigint,text,text,bigint,uuid)',
    'public._t2_bitim_karta_amal_v1(bigint,bigint,text,text,text,boolean)',
    'public.t2_bitim_mehmon_chiqar_v1(bigint,bigint,bigint,bigint)',
    'public._t2_bitim_obyektlar_v1(bigint)',
    'public._t2_bitim_nom_v1(bigint)',
    'public._t2_bitim_holat_v1(bigint)',
    'public.t2_bitim_yangi_v1(bigint,bigint,text,text,text,bigint[],bigint,text,uuid)',
    'public.t2_bitim_taklif_yarat_v1(bigint,bigint,bigint,text,text,integer,uuid)',
    'public.t2_bitim_taklif_bekor_v1(bigint,bigint,bigint)',
    'public.t2_bitim_eshik_kir_v1(text,text,text,bigint,bigint,text)',
    'public.t2_bitim_eshik_ol_v1(text)',
    'public.t2_bitim_eshik_karta_qosh_v1(text,text,text,text,text,jsonb,bigint,uuid)',
    'public.t2_bitim_eshik_karta_amal_v1(text,bigint,text)',
    'public.t2_bitim_suhbat_v1(bigint,bigint,bigint)',
    'public.t2_bitim_karta_qosh_v1(bigint,bigint,bigint,text,text,text,text,jsonb,text,bigint,uuid)',
    'public.t2_bitim_karta_amal_v1(bigint,bigint,bigint,bigint,text)',
    'public.t2_bitim_mehmon_talab_v1(bigint,bigint,text)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
