-- ESF-KOD-XOTIRA-20261220 (egasi 20.12.2026, «bir marta kiritish»): ESF qatorida IKPU kodi va o'lchov birligi kodi har safar qo'lda yoziladi.
-- Kompaniya + me'yorlangan material/ish nomi bo'yicha oxirgi KIRITILGAN kod eslab qolinadi va keyingi ESF da taklif sifatida to'ldiriladi.
-- Hech qachon taxmin qilinmaydi: faqat foydalanuvchi o'zi kiritgan kod saqlanadi (soliq hujjati). Jadval kichik: kompaniya x noyob nom, ~0.2 KB/qator.
-- Nom kaliti SERVERDA hisoblanadi (lower + bo'shliqlarni qisqartirish) — o'qish va yozish bir xil qoida bilan, klient kalitiga ishonilmaydi.
-- Yozuv idempotent (operation_id). Ruxsat: mavjud ESF qoidasi bilan bir xil (boss/superadmin/rahbar/bugalter). Faqat service_role.
-- Prod'ga egasi «ha» desagina qo'llanadi. Qaytarish: .rollback.sql. Qabul: .acceptance.sql. BEGIN/COMMIT yo'q.
set local statement_timeout = '60s';

create table if not exists public.t2_esf_kod (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id),
  nom_kalit text not null check (length(nom_kalit) between 1 and 300),
  nom text not null check (length(btrim(nom)) between 1 and 300),
  ikpu text check (ikpu is null or length(ikpu) between 1 and 32),
  birlik_kodi text check (birlik_kodi is null or length(birlik_kodi) between 1 and 16),
  yozgan_id bigint,
  operation_id text,
  yangilandi timestamptz not null default now(),
  unique (kompaniya_id, nom_kalit),
  check (ikpu is not null or birlik_kodi is not null)
);
alter table public.t2_esf_kod enable row level security;
revoke all on table public.t2_esf_kod from public, anon, authenticated;

create or replace function public._t2_esf_nom_kalit(p_nom text) returns text
language sql immutable set search_path = public, pg_temp as $$
  select lower(regexp_replace(btrim(coalesce(p_nom, '')), '\s+', ' ', 'g'))
$$;

-- O'qish: berilgan nomlar uchun saqlangan kodlar (klient o'z yuborgan nom matni bilan moslaydi).
create or replace function public.t2_esf_kod_ol_v1(p_actor_id bigint, p_kompaniya_id bigint, p_nomlar text[]) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_rol text; v_rows jsonb;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol not in ('boss', 'superadmin', 'rahbar', 'bugalter') then return jsonb_build_object('ok', false, 'code', 'ESF_DENIED'); end if;
  if p_nomlar is null or coalesce(array_length(p_nomlar, 1), 0) > 500 then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  select coalesce(jsonb_agg(jsonb_build_object('nom', n.nom, 'ikpu', k.ikpu, 'birlik_kodi', k.birlik_kodi, 'yangilandi', k.yangilandi)), '[]'::jsonb) into v_rows
    from (select distinct x as nom from unnest(p_nomlar) x where btrim(coalesce(x, '')) <> '') n
    join public.t2_esf_kod k on k.kompaniya_id = p_kompaniya_id and k.nom_kalit = public._t2_esf_nom_kalit(n.nom);
  return jsonb_build_object('ok', true, 'kodlar', v_rows);
end $$;

-- Yozish: [{nom, ikpu, birlik_kodi}] — faqat foydalanuvchi kiritgan qiymatlar. Bo'sh maydon eski saqlangan qiymatni O'CHIRMAYDI.
create or replace function public.t2_esf_kod_saqla_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qatorlar jsonb, p_operation_id text) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_rol text; e jsonb; v_nom text; v_kalit text; v_ikpu text; v_bir text; v_n integer := 0;
begin
  v_rol := public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  if v_rol not in ('boss', 'superadmin', 'rahbar', 'bugalter') then return jsonb_build_object('ok', false, 'code', 'ESF_DENIED'); end if;
  if p_operation_id is null or btrim(p_operation_id) = '' then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  if p_qatorlar is null or jsonb_typeof(p_qatorlar) <> 'array' or jsonb_array_length(p_qatorlar) > 500 then return jsonb_build_object('ok', false, 'code', 'PARAMS'); end if;
  for e in select value from jsonb_array_elements(p_qatorlar) loop
    v_nom := left(btrim(coalesce(e->>'nom', '')), 300);
    v_kalit := public._t2_esf_nom_kalit(v_nom);
    v_ikpu := nullif(left(regexp_replace(btrim(coalesce(e->>'ikpu', '')), '\s+', '', 'g'), 32), '');
    v_bir := nullif(left(regexp_replace(btrim(coalesce(e->>'birlik_kodi', '')), '\s+', '', 'g'), 16), '');
    if v_kalit = '' or (v_ikpu is null and v_bir is null) then continue; end if;
    insert into public.t2_esf_kod(kompaniya_id, nom_kalit, nom, ikpu, birlik_kodi, yozgan_id, operation_id)
    values (p_kompaniya_id, v_kalit, v_nom, v_ikpu, v_bir, p_actor_id, p_operation_id)
    on conflict (kompaniya_id, nom_kalit) do update
       set nom = excluded.nom, ikpu = coalesce(excluded.ikpu, public.t2_esf_kod.ikpu), birlik_kodi = coalesce(excluded.birlik_kodi, public.t2_esf_kod.birlik_kodi),
           yozgan_id = excluded.yozgan_id, operation_id = excluded.operation_id, yangilandi = now()
     where public.t2_esf_kod.operation_id is distinct from excluded.operation_id;
    v_n := v_n + 1;
  end loop;
  perform public.t2_audit_yoz(p_kompaniya_id, 'esf_kod_saqla', 'smeta', null, format('qator=%s op=%s', v_n, p_operation_id), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'soni', v_n);
end $$;

revoke all on function public._t2_esf_nom_kalit(text) from public, anon, authenticated;
revoke all on function public.t2_esf_kod_ol_v1(bigint, bigint, text[]) from public, anon, authenticated;
revoke all on function public.t2_esf_kod_saqla_v1(bigint, bigint, jsonb, text) from public, anon, authenticated;
grant execute on function public._t2_esf_nom_kalit(text) to service_role;
grant execute on function public.t2_esf_kod_ol_v1(bigint, bigint, text[]) to service_role;
grant execute on function public.t2_esf_kod_saqla_v1(bigint, bigint, jsonb, text) to service_role;
