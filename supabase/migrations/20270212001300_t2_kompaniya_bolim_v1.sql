-- T2-HAQIQIY-BOLIMLAR-V1 (egasi qarori 2026-12-08): kompaniyada HAQIQIY bo'limlar (PTO, ombor, moliya, uchastka, ta'minot...).
-- Hozirgacha faqat rol bor edi. QO'LLANMAYDI (egasi tasdiqlaydi).
--
-- MAVJUD (prodda QO'LLANGAN, 20270208000400): t2_tomon_bolim - tomon (yonalish) -> bo'lim KATALOGI (kompaniya ma'lumoti emas). Shu katalog
--   SHABLON manbai sifatida qayta ishlatiladi (bosh_pudratchi qatorlari); katalog o'zgarmaydi, supersede QILINMAYDI.
--   t2_tomon_grant_shablon (20261108000000) bog'lanmagan - bu migratsiya unga TEGMAYDI (ruxsat hali ham rol orqali; bo'lim ruxsat bermaydi).
-- YANGI:
--   t2_kompaniya_bolim      - kompaniyaning o'z bo'limlari (tahrirlanadi; o'chirish yumshoq: faol=false). kalit = shablon kaliti (NULL = qo'lda qo'shilgan).
--   t2_kompaniya_bolim_azo  - a'zo (t2_azolik) <-> bo'lim bog'i; rahbar belgisi (har bo'limda eng ko'pi bilan BITTA rahbar). A'zo bir nechta bo'limda bo'la oladi.
--   t2_topshiriq.bolim_id   - topshiriq bo'limga manzillanadi (ichki topshiriq: ijrochi = o'z kompaniya); bo'lim a'zolari uni ko'radi.
--   Shablon: _t2_kompaniya_bolim_shablon_v1 (idempotent; o'chirilgan bo'lim qayta tiklanmaydi). Yangi tashkilot -> kechiktirilgan (commit paytidagi) trigger bilan
--   avtomatik; shaxsiy ish joylari BO'LIM OLMAYDI (t2_ish_joyi_yarat_v1 turi'ni kompaniya yaratilgach UPDATE qiladi - shuning uchun trigger commitda tekshiradi).
--   Mavjud tashkilotlar: t2_kompaniya_bolim_toldir_v1 (faqat superadmin, dry_run=true SUKUT; MIGRATSIYA O'ZI ISHGA TUSHIRMAYDI).
-- Boshqarish (yaratish/nom/o'chirish/a'zo/rahbar/shablon): faqat boss/admin (+ platforma superadmini). O'qish: kompaniyaning har bir faol a'zosi.
-- Idempotentlik: operation_id + t2_kompaniya_command_log (onboarding jurnali EMAS). Pul arifmetikasi YO'Q. Faqat service_role.
-- t2_qator o'quvchisi YO'Q (versiya: texnik).
set local statement_timeout = '120s';

-- ───────────── 1. Jadvallar ─────────────
create table if not exists public.t2_kompaniya_bolim (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  kalit text check (kalit is null or kalit ~ '^[a-z][a-z0-9_]{1,40}$'),
  nom text not null check (length(btrim(nom)) between 2 and 80),
  nom_ru text check (nom_ru is null or length(btrim(nom_ru)) between 2 and 80),
  tartib integer not null default 0,
  faol boolean not null default true,
  yaratdi_actor_id bigint references public.t2_foydalanuvchi(id),
  yaratildi timestamptz not null default now(),
  yangilandi timestamptz not null default now()
);
create unique index if not exists t2_kompaniya_bolim_kalit_uidx on public.t2_kompaniya_bolim (kompaniya_id, kalit) where kalit is not null;
create unique index if not exists t2_kompaniya_bolim_nom_uidx on public.t2_kompaniya_bolim (kompaniya_id, lower(btrim(nom))) where faol;
create index if not exists t2_kompaniya_bolim_k_idx on public.t2_kompaniya_bolim (kompaniya_id, tartib, id);
alter table public.t2_kompaniya_bolim enable row level security;
revoke all on public.t2_kompaniya_bolim from anon, authenticated;

create table if not exists public.t2_kompaniya_bolim_azo (
  id bigint generated always as identity primary key,
  bolim_id bigint not null references public.t2_kompaniya_bolim(id) on delete cascade,
  azolik_id bigint not null references public.t2_azolik(id) on delete cascade,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  rahbar boolean not null default false,
  yaratildi timestamptz not null default now(),
  unique (bolim_id, azolik_id)
);
create unique index if not exists t2_kompaniya_bolim_azo_rahbar_uidx on public.t2_kompaniya_bolim_azo (bolim_id) where rahbar;
create index if not exists t2_kompaniya_bolim_azo_azolik_idx on public.t2_kompaniya_bolim_azo (azolik_id);
alter table public.t2_kompaniya_bolim_azo enable row level security;
revoke all on public.t2_kompaniya_bolim_azo from anon, authenticated;

alter table public.t2_topshiriq add column if not exists bolim_id bigint references public.t2_kompaniya_bolim(id);
create index if not exists t2_topshiriq_bolim_idx on public.t2_topshiriq (bolim_id, id desc) where bolim_id is not null;

-- ───────────── 2. Ichki yordamchilar ─────────────
-- Boshqaruv darvozasi: NULL = ruxsat; aks holda {ok:false, code}. A'zolik tekshiruvi (42501) t2_actor_kompaniya_azo_tekshir ichida.
create or replace function public._t2_kompaniya_bolim_boshqaruv_v1(p_actor_id bigint, p_kompaniya_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; v_turi text;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol not in ('boss', 'admin', 'superadmin') then
    return jsonb_build_object('ok', false, 'code', 'MANAGEMENT_ROLE_REQUIRED', 'error', 'Bo''limlarni faqat kompaniya egasi yoki administrator boshqaradi.');
  end if;
  select turi into v_turi from public.t2_kompaniya where id = p_kompaniya_id;
  if v_turi = 'shaxsiy' then
    return jsonb_build_object('ok', false, 'code', 'SHAXSIY_BOLIMSIZ', 'error', 'Shaxsiy ish joyida bo''limlar yo''q.');
  end if;
  return null;
end $$;

-- Takror so'rov: oldingi natija yoki NULL; boshqa actor/buyruq bilan band bo'lsa OPERATION_CONFLICT.
create or replace function public._t2_kompaniya_bolim_op_v1(p_operation_id uuid, p_actor_id bigint, p_command text) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_l public.t2_kompaniya_command_log;
begin
  select * into v_l from public.t2_kompaniya_command_log where operation_id = p_operation_id;
  if not found then return null; end if;
  if v_l.actor_id <> p_actor_id or v_l.command <> p_command then
    return jsonb_build_object('ok', false, 'code', 'OPERATION_CONFLICT', 'error', 'Bu operation_id boshqa amal uchun ishlatilgan.');
  end if;
  return v_l.natija;
end $$;

-- Shablon: t2_tomon_bolim katalogidan (yonalish) kompaniyaga ko'chiradi. Idempotent: bor kalit/nom qayta yozilmaydi, o'chirilgan qayta tiklanmaydi.
-- Shaxsiy yoki nofaol kompaniyaga 0 qaytaradi. Qaytadi: yangi qo'shilgan soni.
create or replace function public._t2_kompaniya_bolim_shablon_v1(p_kompaniya_id bigint, p_yonalish text default 'bosh_pudratchi') returns integer
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_n integer;
begin
  if not exists (select 1 from public.t2_kompaniya k where k.id = p_kompaniya_id and k.faol and k.turi <> 'shaxsiy') then return 0; end if;
  insert into public.t2_kompaniya_bolim (kompaniya_id, kalit, nom, nom_ru, tartib)
  select p_kompaniya_id, b.kalit, b.nom, b.nom_ru, b.tartib
    from public.t2_tomon_bolim b
   where b.yonalish = coalesce(nullif(btrim(p_yonalish), ''), 'bosh_pudratchi') and b.faol
   order by b.tartib, b.kalit
  on conflict do nothing;
  get diagnostics v_n = row_count;
  return v_n;
end $$;

-- Yangi tashkilot -> shablon (commit paytida: ish joyi oqimi turi'ni yaratilgandan keyin UPDATE qiladi; shaxsiy bo'lsa funksiya 0 qaytaradi).
create or replace function public._t2_kompaniya_bolim_trg_v1() returns trigger
language plpgsql security definer set search_path = public, pg_temp as $$
begin
  perform public._t2_kompaniya_bolim_shablon_v1(new.id, 'bosh_pudratchi');
  return null;
end $$;
drop trigger if exists t2_kompaniya_bolim_shablon_trg on public.t2_kompaniya;
create constraint trigger t2_kompaniya_bolim_shablon_trg after insert on public.t2_kompaniya
  deferrable initially deferred for each row execute function public._t2_kompaniya_bolim_trg_v1();

-- ───────────── 3. O'qish: bo'limlar va a'zolari ─────────────
create or replace function public.t2_kompaniya_bolim_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; v_azolik bigint; v_boshq boolean; v_b jsonb;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  v_boshq := v_rol in ('boss', 'admin', 'superadmin');
  select a.id into v_azolik from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol';
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', b.id, 'kalit', b.kalit, 'nom', b.nom, 'nom_ru', b.nom_ru, 'tartib', b.tartib,
      'men', exists (select 1 from public.t2_kompaniya_bolim_azo z where z.bolim_id = b.id and z.azolik_id = v_azolik),
      'azolar', coalesce((
        select jsonb_agg(jsonb_build_object('azolik_id', a.id, 'foydalanuvchi_id', a.foydalanuvchi_id, 'ism', u.ism, 'login', u.login, 'rol', a.rol, 'rahbar', z.rahbar)
                         order by z.rahbar desc, coalesce(u.ism, u.login), a.id)
          from public.t2_kompaniya_bolim_azo z
          join public.t2_azolik a on a.id = z.azolik_id and a.holat = 'faol'
          join public.t2_foydalanuvchi u on u.id = a.foydalanuvchi_id
         where z.bolim_id = b.id), '[]'::jsonb)) order by b.tartib, b.id), '[]'::jsonb)
    into v_b
    from public.t2_kompaniya_bolim b
   where b.kompaniya_id = p_kompaniya_id and b.faol;
  return jsonb_build_object('ok', true, 'boshqaruvchi', v_boshq, 'azolik_id', v_azolik, 'bolimlar', v_b);
end $$;

-- ───────────── 4. Yozish: yaratish / nom / o'chirish ─────────────
create or replace function public.t2_kompaniya_bolim_yarat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_nom text, p_nom_ru text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g jsonb; v_prev jsonb; v_nom text := btrim(coalesce(p_nom, '')); v_id bigint; v_natija jsonb;
begin
  v_g := public._t2_kompaniya_bolim_boshqaruv_v1(p_actor_id, p_kompaniya_id);
  if v_g is not null then return v_g; end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_prev := public._t2_kompaniya_bolim_op_v1(p_operation_id, p_actor_id, 'bolim_yarat'); if v_prev is not null then return v_prev; end if;
  if length(v_nom) < 2 or length(v_nom) > 80 then return jsonb_build_object('ok', false, 'code', 'REQUEST_INVALID', 'error', 'Bo''lim nomi 2..80 belgi bo''lishi kerak.'); end if;
  if (select count(*) from public.t2_kompaniya_bolim where kompaniya_id = p_kompaniya_id and faol) >= 60 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT', 'error', 'Bo''limlar soni chegaradan oshdi (60).');
  end if;
  if exists (select 1 from public.t2_kompaniya_bolim where kompaniya_id = p_kompaniya_id and faol and lower(btrim(nom)) = lower(v_nom)) then
    return jsonb_build_object('ok', false, 'code', 'NOM_BAND', 'error', 'Bunday nomli bo''lim bor.');
  end if;
  insert into public.t2_kompaniya_bolim (kompaniya_id, nom, nom_ru, tartib, yaratdi_actor_id)
  values (p_kompaniya_id, v_nom, nullif(btrim(coalesce(p_nom_ru, '')), ''),
          coalesce((select max(tartib) from public.t2_kompaniya_bolim where kompaniya_id = p_kompaniya_id), 0) + 10, p_actor_id)
  returning id into v_id;
  v_natija := jsonb_build_object('ok', true, 'id', v_id);
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bolim_yarat', v_natija);
  return v_natija;
end $$;

create or replace function public.t2_kompaniya_bolim_yangila_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bolim_id bigint, p_nom text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g jsonb; v_prev jsonb; v_nom text := btrim(coalesce(p_nom, '')); v_natija jsonb;
begin
  v_g := public._t2_kompaniya_bolim_boshqaruv_v1(p_actor_id, p_kompaniya_id);
  if v_g is not null then return v_g; end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_prev := public._t2_kompaniya_bolim_op_v1(p_operation_id, p_actor_id, 'bolim_yangila'); if v_prev is not null then return v_prev; end if;
  if length(v_nom) < 2 or length(v_nom) > 80 then return jsonb_build_object('ok', false, 'code', 'REQUEST_INVALID', 'error', 'Bo''lim nomi 2..80 belgi bo''lishi kerak.'); end if;
  perform 1 from public.t2_kompaniya_bolim where id = p_bolim_id and kompaniya_id = p_kompaniya_id and faol for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Bo''lim topilmadi.'); end if;
  if exists (select 1 from public.t2_kompaniya_bolim where kompaniya_id = p_kompaniya_id and faol and id <> p_bolim_id and lower(btrim(nom)) = lower(v_nom)) then
    return jsonb_build_object('ok', false, 'code', 'NOM_BAND', 'error', 'Bunday nomli bo''lim bor.');
  end if;
  update public.t2_kompaniya_bolim set nom = v_nom, nom_ru = null, yangilandi = now() where id = p_bolim_id;
  v_natija := jsonb_build_object('ok', true, 'id', p_bolim_id);
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bolim_yangila', v_natija);
  return v_natija;
end $$;

-- O'chirish yumshoq (faol=false; topshiriq tarixi nomini saqlaydi). Ochiq (yopilmagan) topshiriq manzillangan bo'lsa - rad.
create or replace function public.t2_kompaniya_bolim_ochir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bolim_id bigint, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g jsonb; v_prev jsonb; v_natija jsonb; v_ochiq integer;
begin
  v_g := public._t2_kompaniya_bolim_boshqaruv_v1(p_actor_id, p_kompaniya_id);
  if v_g is not null then return v_g; end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_prev := public._t2_kompaniya_bolim_op_v1(p_operation_id, p_actor_id, 'bolim_ochir'); if v_prev is not null then return v_prev; end if;
  perform 1 from public.t2_kompaniya_bolim where id = p_bolim_id and kompaniya_id = p_kompaniya_id and faol for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Bo''lim topilmadi.'); end if;
  select count(*) into v_ochiq from public.t2_topshiriq t where t.bolim_id = p_bolim_id and t.holat not in ('tasdiqlandi', 'bekor', 'rad');
  if v_ochiq > 0 then
    return jsonb_build_object('ok', false, 'code', 'BOLIM_TOPSHIRIQ_BOR', 'ochiq', v_ochiq, 'error', 'Bo''limda yopilmagan topshiriqlar bor. Avval ularni yoping yoki bekor qiling.');
  end if;
  delete from public.t2_kompaniya_bolim_azo where bolim_id = p_bolim_id;
  update public.t2_kompaniya_bolim set faol = false, yangilandi = now() where id = p_bolim_id;
  v_natija := jsonb_build_object('ok', true, 'id', p_bolim_id);
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bolim_ochir', v_natija);
  return v_natija;
end $$;

-- ───────────── 5. A'zo <-> bo'lim, rahbar ─────────────
-- p_amal: qosh (a'zoni bo'limga) | ol (bo'limdan) | rahbar (bo'lim rahbari qilish; oldingi rahbar oddiy a'zo bo'ladi) | rahbar_ol (rahbarlikdan).
create or replace function public.t2_kompaniya_bolim_azo_v1(p_actor_id bigint, p_kompaniya_id bigint, p_bolim_id bigint, p_azolik_id bigint, p_amal text, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g jsonb; v_prev jsonb; v_natija jsonb;
begin
  v_g := public._t2_kompaniya_bolim_boshqaruv_v1(p_actor_id, p_kompaniya_id);
  if v_g is not null then return v_g; end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_prev := public._t2_kompaniya_bolim_op_v1(p_operation_id, p_actor_id, 'bolim_azo'); if v_prev is not null then return v_prev; end if;
  if p_amal is null or p_amal not in ('qosh', 'ol', 'rahbar', 'rahbar_ol') then return jsonb_build_object('ok', false, 'code', 'REQUEST_INVALID', 'error', 'Amal noto''g''ri.'); end if;
  perform 1 from public.t2_kompaniya_bolim where id = p_bolim_id and kompaniya_id = p_kompaniya_id and faol for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI', 'error', 'Bo''lim topilmadi.'); end if;
  if p_amal <> 'ol' and not exists (select 1 from public.t2_azolik a where a.id = p_azolik_id and a.kompaniya_id = p_kompaniya_id and a.holat = 'faol') then
    return jsonb_build_object('ok', false, 'code', 'AZOLIK_TOPILMADI', 'error', 'A''zo topilmadi yoki faol emas.');
  end if;
  if p_amal = 'qosh' then
    insert into public.t2_kompaniya_bolim_azo (bolim_id, azolik_id, kompaniya_id) values (p_bolim_id, p_azolik_id, p_kompaniya_id) on conflict (bolim_id, azolik_id) do nothing;
  elsif p_amal = 'ol' then
    delete from public.t2_kompaniya_bolim_azo where bolim_id = p_bolim_id and azolik_id = p_azolik_id and kompaniya_id = p_kompaniya_id;
  elsif p_amal = 'rahbar' then
    update public.t2_kompaniya_bolim_azo set rahbar = false where bolim_id = p_bolim_id and rahbar and azolik_id <> p_azolik_id;
    insert into public.t2_kompaniya_bolim_azo (bolim_id, azolik_id, kompaniya_id, rahbar) values (p_bolim_id, p_azolik_id, p_kompaniya_id, true)
      on conflict (bolim_id, azolik_id) do update set rahbar = true;
  else
    update public.t2_kompaniya_bolim_azo set rahbar = false where bolim_id = p_bolim_id and azolik_id = p_azolik_id;
  end if;
  v_natija := jsonb_build_object('ok', true, 'bolim_id', p_bolim_id, 'azolik_id', p_azolik_id, 'amal', p_amal);
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bolim_azo', v_natija);
  return v_natija;
end $$;

-- ───────────── 6. Shablon va backfill ─────────────
-- Egasi qo'lda: shablondagi yetishmayotgan bo'limlarni qo'shadi (bor/o'chirilganlariga tegmaydi).
create or replace function public.t2_kompaniya_bolim_shablon_v1(p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_g jsonb; v_prev jsonb; v_n integer; v_natija jsonb;
begin
  v_g := public._t2_kompaniya_bolim_boshqaruv_v1(p_actor_id, p_kompaniya_id);
  if v_g is not null then return v_g; end if;
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  v_prev := public._t2_kompaniya_bolim_op_v1(p_operation_id, p_actor_id, 'bolim_shablon'); if v_prev is not null then return v_prev; end if;
  v_n := public._t2_kompaniya_bolim_shablon_v1(p_kompaniya_id, 'bosh_pudratchi');
  v_natija := jsonb_build_object('ok', true, 'qoshildi', v_n);
  insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bolim_shablon', v_natija);
  return v_natija;
end $$;

-- BACKFILL (faqat platforma superadmini). dry_run SUKUT (true): hech narsa yozilmaydi, nima qo'shilishini ko'rsatadi.
-- Faqat faol, shaxsiy bo'lmagan va hali HECH QANDAY bo'limi bo'lmagan kompaniyalar. p_kompaniya_idlar - ixtiyoriy cheklov. Avtomatik ISHGA TUSHMAYDI.
create or replace function public.t2_kompaniya_bolim_toldir_v1(p_actor_id bigint, p_dry_run boolean default true, p_kompaniya_idlar bigint[] default null, p_operation_id uuid default null) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_prev jsonb; v_royxat jsonb := '[]'::jsonb; v_son integer := 0; v_jami integer := 0; k record; v_n integer; v_shablon integer; v_natija jsonb;
begin
  if p_actor_id is null or not public.t2_platforma_superadmin(p_actor_id) then
    return jsonb_build_object('ok', false, 'code', 'SUPERADMIN_REQUIRED', 'error', 'Faqat platforma superadmini.');
  end if;
  if not coalesce(p_dry_run, true) then
    if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
    v_prev := public._t2_kompaniya_bolim_op_v1(p_operation_id, p_actor_id, 'bolim_toldir'); if v_prev is not null then return v_prev; end if;
  end if;
  select count(*) into v_shablon from public.t2_tomon_bolim where yonalish = 'bosh_pudratchi' and faol;
  for k in
    select c.id, c.nom from public.t2_kompaniya c
     where c.faol and c.turi <> 'shaxsiy'
       and (p_kompaniya_idlar is null or c.id = any (p_kompaniya_idlar))
       and not exists (select 1 from public.t2_kompaniya_bolim b where b.kompaniya_id = c.id)
     order by c.id
  loop
    if coalesce(p_dry_run, true) then v_n := v_shablon; else v_n := public._t2_kompaniya_bolim_shablon_v1(k.id, 'bosh_pudratchi'); end if;
    v_son := v_son + 1; v_jami := v_jami + v_n;
    if jsonb_array_length(v_royxat) < 200 then v_royxat := v_royxat || jsonb_build_array(jsonb_build_object('kompaniya_id', k.id, 'nom', k.nom, 'bolimlar', v_n)); end if;
  end loop;
  v_natija := jsonb_build_object('ok', true, 'dry_run', coalesce(p_dry_run, true), 'kompaniyalar', v_son, 'bolimlar', v_jami, 'royxat', v_royxat);
  if not coalesce(p_dry_run, true) then
    insert into public.t2_kompaniya_command_log (operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'bolim_toldir', v_natija);
  end if;
  return v_natija;
end $$;

-- ───────────── 7. Topshiriq: bo'limga manzillash va bo'lim bo'yicha ko'rish ─────────────
-- Mavjud t2_topshiriq_ber_v1 imzosi O'ZGARMAYDI; bu o'ram uni chaqiradi (a'zolik, fakt.write, idempotentlik - o'sha yerda) va bolim_id ni yozadi.
-- Bo'limga manzillangan topshiriq ICHKI (ijrochi = o'z kompaniya, aniq ijrochi foydalanuvchisiz): bo'lim a'zolari ko'radi.
create or replace function public.t2_topshiriq_bolimga_ber_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_operation_id uuid, p_tur text, p_ijrochi_foydalanuvchi_id bigint, p_obyekt_id bigint,
  p_sarlavha text, p_matn text, p_muddat date, p_bolim_id bigint)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_r jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_bolim_id is not null then
    if p_ijrochi_foydalanuvchi_id is not null then
      return jsonb_build_object('ok', false, 'code', 'BOLIM_YOKI_IJROCHI', 'error', 'Topshiriq yo''bo''limga, yo aniq xodimga beriladi.');
    end if;
    if not exists (select 1 from public.t2_kompaniya_bolim b where b.id = p_bolim_id and b.kompaniya_id = p_kompaniya_id and b.faol) then
      return jsonb_build_object('ok', false, 'code', 'BOLIM_TOPILMADI', 'error', 'Bo''lim topilmadi.');
    end if;
  end if;
  v_r := public.t2_topshiriq_ber_v1(p_actor_id, p_kompaniya_id, p_operation_id, p_tur, p_kompaniya_id, p_ijrochi_foydalanuvchi_id, null, p_obyekt_id,
                                   p_sarlavha, p_matn, p_muddat, null, null);
  if coalesce((v_r->>'ok')::boolean, false) and p_bolim_id is not null then
    update public.t2_topshiriq set bolim_id = p_bolim_id where id = (v_r->>'id')::bigint and kompaniya_id = p_kompaniya_id and bolim_id is distinct from p_bolim_id;
  end if;
  return v_r;
end $$;

-- Ro'yxat (mavjud t2_topshiriqlar_v1 qoidalari + bo'lim): bo'lim a'zosi (rahbar ham) o'z bo'limiga manzillangan topshiriqni ko'radi
-- (cheklangan rollar - usta/brigadir/haydovchi - ham). p_bolim_id: bitta bo'lim; p_mening: faqat mening bo'limlarimga manzillanganlar.
create or replace function public.t2_topshiriqlar_bolim_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_yonalish text, p_holat text, p_obyekt_id bigint, p_bolim_id bigint, p_mening boolean,
  p_limit integer, p_keyin_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; v_lim integer := least(greatest(coalesce(p_limit, 30), 1), 100); v_q jsonb; v_son integer; v_oxirgi bigint; v_azolik bigint;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if p_yonalish not in ('menga', 'mendan') then return jsonb_build_object('ok', false, 'code', 'YONALISH_NOTOGRI'); end if;
  select a.id into v_azolik from public.t2_azolik a where a.kompaniya_id = p_kompaniya_id and a.foydalanuvchi_id = p_actor_id and a.holat = 'faol';
  select coalesce(jsonb_agg(jsonb_build_object(
      'id', q.id, 'tur', q.tur, 'holat', q.holat, 'sarlavha', q.sarlavha, 'matn', q.matn, 'muddat', q.muddat,
      'obyekt_id', q.obyekt_id, 'obyekt_nom', q.obyekt_nom, 'beruvchi_kompaniya_id', q.kompaniya_id, 'beruvchi_nom', q.beruvchi_nom,
      'ijrochi_kompaniya_id', q.ijrochi_kompaniya_id, 'ijrochi_foydalanuvchi_id', q.ijrochi_foydalanuvchi_id,
      'bolim_id', q.bolim_id, 'bolim_nom', q.bolim_nom,
      'oxirgi_izoh', q.oxirgi_izoh, 'versiya', q.versiya, 'yaratildi', q.yaratildi, 'yangilandi', q.yangilandi) order by q.id desc)
      filter (where q.rn <= v_lim), '[]'::jsonb),
    count(*), min(q.id) filter (where q.rn <= v_lim)
    into v_q, v_son, v_oxirgi
  from (
    select t.*, k.nom as beruvchi_nom, o.nom as obyekt_nom, bo.nom as bolim_nom, row_number() over (order by t.id desc) as rn
      from public.t2_topshiriq t
      join public.t2_kompaniya k on k.id = t.kompaniya_id
      left join public.t2_obyekt o on o.id = t.obyekt_id
      left join public.t2_kompaniya_bolim bo on bo.id = t.bolim_id
     where (p_keyin_id is null or t.id < p_keyin_id)
       and (p_holat is null or t.holat = p_holat)
       and (p_obyekt_id is null or t.obyekt_id = p_obyekt_id)
       and (p_bolim_id is null or t.bolim_id = p_bolim_id)
       and (not coalesce(p_mening, false) or exists (select 1 from public.t2_kompaniya_bolim_azo z where z.bolim_id = t.bolim_id and z.azolik_id = v_azolik))
       and (case when p_yonalish = 'menga'
                 then t.ijrochi_kompaniya_id = p_kompaniya_id
                      and (v_rol not in ('usta', 'brigadir', 'haydovchi') or t.ijrochi_foydalanuvchi_id = p_actor_id
                           or (t.bolim_id is not null and exists (select 1 from public.t2_kompaniya_bolim_azo z where z.bolim_id = t.bolim_id and z.azolik_id = v_azolik)))
                 else t.kompaniya_id = p_kompaniya_id end)
     order by t.id desc limit v_lim + 1) q;
  return jsonb_build_object('ok', true, 'qatorlar', v_q, 'keyingi_id', case when v_son > v_lim then v_oxirgi end);
end $$;

-- ───────────── 8. Grantlar: faqat service_role ─────────────
revoke all on function public._t2_kompaniya_bolim_boshqaruv_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public._t2_kompaniya_bolim_op_v1(uuid,bigint,text) from public, anon, authenticated;
revoke all on function public._t2_kompaniya_bolim_shablon_v1(bigint,text) from public, anon, authenticated;
revoke all on function public._t2_kompaniya_bolim_trg_v1() from public, anon, authenticated;
revoke all on function public.t2_kompaniya_bolim_royxat_v1(bigint,bigint) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_bolim_yarat_v1(bigint,bigint,text,text,uuid) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_bolim_yangila_v1(bigint,bigint,bigint,text,uuid) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_bolim_ochir_v1(bigint,bigint,bigint,uuid) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_bolim_azo_v1(bigint,bigint,bigint,bigint,text,uuid) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_bolim_shablon_v1(bigint,bigint,uuid) from public, anon, authenticated;
revoke all on function public.t2_kompaniya_bolim_toldir_v1(bigint,boolean,bigint[],uuid) from public, anon, authenticated;
revoke all on function public.t2_topshiriq_bolimga_ber_v1(bigint,bigint,uuid,text,bigint,bigint,text,text,date,bigint) from public, anon, authenticated;
revoke all on function public.t2_topshiriqlar_bolim_v1(bigint,bigint,text,text,bigint,bigint,boolean,integer,bigint) from public, anon, authenticated;
grant execute on function public.t2_kompaniya_bolim_royxat_v1(bigint,bigint) to service_role;
grant execute on function public.t2_kompaniya_bolim_yarat_v1(bigint,bigint,text,text,uuid) to service_role;
grant execute on function public.t2_kompaniya_bolim_yangila_v1(bigint,bigint,bigint,text,uuid) to service_role;
grant execute on function public.t2_kompaniya_bolim_ochir_v1(bigint,bigint,bigint,uuid) to service_role;
grant execute on function public.t2_kompaniya_bolim_azo_v1(bigint,bigint,bigint,bigint,text,uuid) to service_role;
grant execute on function public.t2_kompaniya_bolim_shablon_v1(bigint,bigint,uuid) to service_role;
grant execute on function public.t2_kompaniya_bolim_toldir_v1(bigint,boolean,bigint[],uuid) to service_role;
grant execute on function public.t2_topshiriq_bolimga_ber_v1(bigint,bigint,uuid,text,bigint,bigint,text,text,date,bigint) to service_role;
grant execute on function public.t2_topshiriqlar_bolim_v1(bigint,bigint,text,text,bigint,bigint,boolean,integer,bigint) to service_role;
