-- T2 SIGNAL PUSH v1 (F3 push qatlami): DB hodisasi -> Cloudflare (SuhbatUser DO) -> klient WebSocket. Polling o'rniga.
-- Holat: QO'LLANMAGAN (egasi qo'llaydi). Bu migratsiya prodda pg_net ni YOQMAYDI: pg_net hozir o'rnatilmagan; o'rnatilmasa yoki sozlama
-- to'ldirilmasa trigger hech narsa qilmaydi (xatosiz). Yoqish (egasi, qo'lda, prod Free Nano ga mos):
--   1) create extension if not exists pg_net;
--   2) select vault.create_secret('<PUSH_KALIT bilan bir xil, >=24 belgi>', 'qurai_push_kalit');
--   3) update public.t2_signal_push_sozlama set url = 'https://<sayt>/api/signal-tick', yoqilgan = true where id = 1;
--   4) Cloudflare Pages sirlari: PUSH_KALIT (shu qiymat).
-- Nega bu yo'l eng arzon: signal ma'lumotsiz (faqat tur + kompaniya), HTTP so'rov pg_net navbatiga bitta INSERT, qabul qiluvchi Pages Function bazaga
-- QAYTMAYDI (DO ga to'g'ridan-to'g'ri). Trigger OPERATOR darajasida (statement-level, transition table): bitta INSERT ... N qator = bitta so'rov.
-- Hodisalar: t2_bildirishnoma INSERT -> 'bildirish' + 'kutilmoqda'; t2_token_harakat INSERT -> 'balans' (kompaniya a'zolariga, <= 200).
-- Trigger xatosi asosiy yozuvni HECH QACHON bekor qilmaydi (exception -> null).

create table if not exists public.t2_signal_push_sozlama (
  id         smallint primary key default 1 check (id = 1),
  url        text check (url is null or url ~ '^https://'),
  yoqilgan   boolean not null default false,
  yangilandi timestamptz not null default now()
);
insert into public.t2_signal_push_sozlama (id) values (1) on conflict (id) do nothing;
alter table public.t2_signal_push_sozlama enable row level security;
revoke all on public.t2_signal_push_sozlama from anon, authenticated;

-- Bitta signal yuboradi (pg_net navbatiga yozadi, kutmaydi). true = navbatga qo'yildi.
create or replace function public._t2_signal_push_yubor_v1(p_users bigint[], p_k text, p_kompaniya bigint default null)
returns boolean language plpgsql security definer set search_path = public, pg_temp as $$
declare v_url text; v_kalit text; v_users bigint[];
begin
  if p_k not in ('bildirish', 'kutilmoqda', 'balans', 'versiya') then return false; end if;
  select array_agg(distinct u) into v_users from (select unnest(p_users) as u limit 400) s;
  if coalesce(array_length(v_users, 1), 0) = 0 then return false; end if;
  select s.url into v_url from public.t2_signal_push_sozlama s where s.id = 1 and s.yoqilgan;
  if v_url is null then return false; end if;
  if to_regprocedure('net.http_post(text,jsonb,jsonb,jsonb,integer)') is null then return false; end if;
  begin
    execute 'select decrypted_secret from vault.decrypted_secrets where name = $1' into v_kalit using 'qurai_push_kalit';
  exception when others then v_kalit := null; end;
  if coalesce(length(v_kalit), 0) < 24 then return false; end if;
  execute 'select net.http_post(url := $1, body := $2, headers := $3, timeout_milliseconds := 3000)'
    using v_url,
          jsonb_build_object('users', to_jsonb(v_users), 'k', p_k, 'kompaniya_id', p_kompaniya),
          jsonb_build_object('Content-Type', 'application/json', 'X-Push-Kalit', v_kalit);
  return true;
exception when others then
  return false;
end $$;
revoke all on function public._t2_signal_push_yubor_v1(bigint[], text, bigint) from public, anon, authenticated;

-- Yangi bildirishnoma -> qabul qiluvchilarga: qo'ng'iroqcha va «Sizdan kutilmoqda» o'zi qayta o'qiydi.
create or replace function public.t2_signal_push_bildirishnoma_trg()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare v_users bigint[];
begin
  select array_agg(distinct s.foydalanuvchi_id) into v_users from (select foydalanuvchi_id from yangi limit 400) s;
  perform public._t2_signal_push_yubor_v1(v_users, 'bildirish');
  perform public._t2_signal_push_yubor_v1(v_users, 'kutilmoqda');
  return null;
exception when others then
  return null;
end $$;
drop trigger if exists t2_signal_push_bildirishnoma on public.t2_bildirishnoma;
create trigger t2_signal_push_bildirishnoma after insert on public.t2_bildirishnoma
  referencing new table as yangi for each statement execute function public.t2_signal_push_bildirishnoma_trg();

-- Token harakati -> kompaniyaning faol a'zolari balansni qayta o'qiydi (har kompaniya uchun bitta signal; bitta INSERT da <= 10 kompaniya).
create or replace function public.t2_signal_push_token_trg()
returns trigger language plpgsql security definer set search_path = public, pg_temp as $$
declare r record;
begin
  for r in select distinct y.kompaniya_id from yangi y limit 10 loop
    perform public._t2_signal_push_yubor_v1(
      (select array_agg(a.foydalanuvchi_id) from (select foydalanuvchi_id from public.t2_azolik
         where kompaniya_id = r.kompaniya_id and holat = 'faol' limit 200) a),
      'balans', r.kompaniya_id);
  end loop;
  return null;
exception when others then
  return null;
end $$;
drop trigger if exists t2_signal_push_token on public.t2_token_harakat;
create trigger t2_signal_push_token after insert on public.t2_token_harakat
  referencing new table as yangi for each statement execute function public.t2_signal_push_token_trg();