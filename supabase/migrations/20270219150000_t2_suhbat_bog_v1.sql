-- 20270219150000 — Suhbatni loyiha / shartnoma / obyektga bog'lash (docs/IYERARXIYA.md).
-- Suhbat matni va a'zolari Worker'da (Durable Object) turadi; bu yerda faqat HAVOLA: (kompaniya, suhbat id) -> bitta nishon.
-- Eski suhbatlar o'zgarmaydi: yozuv yo'q = «Bog'lanmagan». Nomdan taxmin qilinmaydi. Pul yo'q. Mavjud jadvallarga tegilmaydi.
-- Suhbat a'zoligi SQL'da ko'rinmaydi: uni BFF (/api/suhbat-bog) Worker'dan tekshiradi; bu yerda kompaniya a'zoligi va ruxsat.
begin;

create table if not exists public.t2_suhbat_bog (
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  suhbat_id text not null check (suhbat_id ~ '^(dm-[1-9][0-9]{0,18}-[1-9][0-9]{0,18}|g-[0-9a-f-]{36})$'),
  loyiha_id bigint references public.t2_loyiha(id) on delete cascade,
  shartnoma_id bigint references public.t2_shartnoma(id) on delete cascade,
  obyekt_id bigint references public.t2_obyekt(id) on delete cascade,
  manba text not null check (manba in ('yaratishda', 'qolda')),
  boglagan_id bigint not null,
  ozgartirildi timestamptz not null default now(),
  primary key (kompaniya_id, suhbat_id),
  check (num_nonnulls(loyiha_id, shartnoma_id, obyekt_id) = 1)
);
alter table public.t2_suhbat_bog enable row level security;
revoke all on public.t2_suhbat_bog from public, anon, authenticated;

-- O'qish: faqat so'ralgan suhbatlar va faqat aktor ko'ra oladigan nishonlar. Ko'rinmaydigan nishonli suhbat javobga kirmaydi.
create or replace function public.t2_suhbat_bog_royxat_v1(p_actor_id bigint, p_kompaniya_id bigint, p_suhbatlar text[])
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_loyiha_ok boolean; v_shartnoma_ok boolean; v_boglar jsonb;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read');
  v_loyiha_ok := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'project.read'), false);
  v_shartnoma_ok := coalesce(public.t2_permission_allowed_v2(p_kompaniya_id, p_actor_id, 'document.read'), false);
  select coalesce(jsonb_agg(jsonb_build_object('suhbat', b.suhbat_id, 'loyiha_id', b.loyiha_id, 'shartnoma_id', b.shartnoma_id, 'obyekt_id', b.obyekt_id) order by b.suhbat_id), '[]')
    into v_boglar from public.t2_suhbat_bog b
   where b.kompaniya_id = p_kompaniya_id and b.suhbat_id = any (coalesce(p_suhbatlar, '{}'))
     and (b.obyekt_id is null or public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, b.obyekt_id))
     and (b.loyiha_id is null or v_loyiha_ok) and (b.shartnoma_id is null or v_shartnoma_ok);
  return jsonb_build_object('ok', true, 'boglar', v_boglar);
end $$;

-- Yozish: uchala nishon null = bog'lanishni olib tashlash. Bir xil qiymatni qayta yozish holatni o'zgartirmaydi (idempotent).
create or replace function public.t2_suhbat_bog_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_suhbat_id text,
  p_loyiha_id bigint, p_shartnoma_id bigint, p_obyekt_id bigint, p_manba text)
returns jsonb language plpgsql volatile security definer set search_path = public, pg_temp as $$
declare v_eski public.t2_suhbat_bog%rowtype; v_soni int := num_nonnulls(p_loyiha_id, p_shartnoma_id, p_obyekt_id); v_ok boolean := true;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'object.read');
  if v_soni > 1 then return jsonb_build_object('ok', false, 'code', 'NISHON_BITTA'); end if;
  if p_obyekt_id is not null then
    v_ok := exists (select 1 from public.t2_obyekt o where o.id = p_obyekt_id and o.kompaniya_id = p_kompaniya_id and coalesce(o.holat, '') <> 'bekor')
            and public._t2_obyekt_doira_ok(p_actor_id, p_kompaniya_id, p_obyekt_id);
  elsif p_shartnoma_id is not null then
    perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'document.read');
    v_ok := exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id and s.holat = 'faol');
  elsif p_loyiha_id is not null then
    perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'project.read');
    v_ok := exists (select 1 from public.t2_loyiha l where l.id = p_loyiha_id and l.kompaniya_id = p_kompaniya_id and coalesce(l.holat, '') <> 'bekor');
  end if;
  if not coalesce(v_ok, false) then return jsonb_build_object('ok', false, 'code', 'NISHON_TOPILMADI'); end if;

  select * into v_eski from public.t2_suhbat_bog where kompaniya_id = p_kompaniya_id and suhbat_id = p_suhbat_id for update;
  -- Yaratishdagi avtomatik bog'lash qo'lda qo'yilgan bog'ni bosmaydi.
  if v_eski.suhbat_id is not null and p_manba = 'yaratishda' then return jsonb_build_object('ok', true, 'ozgardi', false); end if;
  if v_soni = 0 then
    if v_eski.suhbat_id is null then return jsonb_build_object('ok', true, 'ozgardi', false); end if;
    delete from public.t2_suhbat_bog where kompaniya_id = p_kompaniya_id and suhbat_id = p_suhbat_id;
  else
    if v_eski.suhbat_id is not null and v_eski.loyiha_id is not distinct from p_loyiha_id
       and v_eski.shartnoma_id is not distinct from p_shartnoma_id and v_eski.obyekt_id is not distinct from p_obyekt_id then
      return jsonb_build_object('ok', true, 'ozgardi', false);
    end if;
    insert into public.t2_suhbat_bog (kompaniya_id, suhbat_id, loyiha_id, shartnoma_id, obyekt_id, manba, boglagan_id)
    values (p_kompaniya_id, p_suhbat_id, p_loyiha_id, p_shartnoma_id, p_obyekt_id, p_manba, p_actor_id)
    on conflict (kompaniya_id, suhbat_id) do update set loyiha_id = excluded.loyiha_id, shartnoma_id = excluded.shartnoma_id,
      obyekt_id = excluded.obyekt_id, manba = excluded.manba, boglagan_id = excluded.boglagan_id, ozgartirildi = now();
  end if;
  perform public.t2_audit_yoz(p_kompaniya_id, case when v_soni = 0 then 'suhbat_bog_ochirildi' else 'suhbat_boglandi' end, 'suhbat', p_obyekt_id,
    format('suhbat=%s loyiha=%s shartnoma=%s obyekt=%s', p_suhbat_id, coalesce(p_loyiha_id::text, '-'), coalesce(p_shartnoma_id::text, '-'), coalesce(p_obyekt_id::text, '-')),
    p_actor_id::text, null);
  return jsonb_build_object('ok', true, 'ozgardi', true);
end $$;

revoke all on function public.t2_suhbat_bog_royxat_v1(bigint, bigint, text[]), public.t2_suhbat_bog_yoz_v1(bigint, bigint, text, bigint, bigint, bigint, text) from public, anon, authenticated;
grant execute on function public.t2_suhbat_bog_royxat_v1(bigint, bigint, text[]), public.t2_suhbat_bog_yoz_v1(bigint, bigint, text, bigint, bigint, bigint, text) to service_role;

commit;
