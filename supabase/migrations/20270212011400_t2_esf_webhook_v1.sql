-- 20270212011400_t2_esf_webhook_v1 (ESF-DIDOX-20261222): ESF operatori holat webhooklari uchun idempotent jurnal va Forma 3 ga bog'lash.
-- Chaqiruvchi FAQAT /api/didox-webhook (functions/_shared/esf/webhook.ts): imzo (HMAC) va vaqt oynasi edge'da tekshirilgandan keyin,
-- service_role bilan. Aktor yo'q (tizim hodisasi): kompaniya Forma 3 qatoridan olinadi, foydalanuvchi ruxsati bu yerda ishlatilmaydi.
-- Idempotentlik: (provider, hodisa_id) noyob. Takror hodisa — {takror:true}, hech narsa o'zgarmaydi; bir xil id + boshqa tana — HODISA_ZIDDIYAT.
-- Bog'lash: t2_forma3.esf_tashqi_id = tashqi_id (buxgalter kiritgan yoki adapter yozgan ID) bo'lgan YAGONA faol Forma 3 ning esf_holat i.
-- Yakuniy holat (qabul/rad) kech kelgan «yuborildi» bilan pastga tushmaydi. Summa/qatorlarga tegilmaydi; buxgalteriya (bux_qqs_holat_v1)
-- shu esf_holat ni o'qiydi — alohida bog'lash kerak emas. ESF mazmuni, kalit, parol SAQLANMAYDI (faqat tana sha256).
-- Hajm: har hodisa ~0.3 KB; operator ulanmaguncha 0 qator. Prod'ga egasi «ha» desagina. Qaytarish: .rollback.sql. Qabul: .acceptance.sql.
-- versiya: texnik
set local statement_timeout = '60s';

create table if not exists public.t2_esf_hodisa (
  id bigint generated always as identity primary key,
  provider text not null check (provider ~ '^[a-z0-9_-]{1,32}$'),
  hodisa_id text not null check (length(hodisa_id) between 1 and 128),
  tashqi_id text not null check (length(tashqi_id) between 1 and 128),
  holat text not null check (holat in ('yuborildi', 'qabul', 'rad')),
  body_sha256 text not null check (body_sha256 ~ '^[0-9a-f]{64}$'),
  forma3_id bigint,
  kompaniya_id bigint,
  natija text check (natija is null or natija in ('yangilandi', 'ozgarmadi', 'topilmadi', 'kop_mos')),
  qabul_vaqti timestamptz not null default now(),
  unique (provider, hodisa_id)
);
alter table public.t2_esf_hodisa enable row level security;
revoke all on table public.t2_esf_hodisa from public, anon, authenticated;

create index if not exists t2_forma3_esf_tashqi_id_idx on public.t2_forma3 (esf_tashqi_id) where esf_tashqi_id is not null;

create or replace function public.t2_esf_webhook_qabul_v1(p_provider text, p_hodisa_id text, p_tashqi_id text, p_holat text, p_body_sha256 text)
 returns jsonb
 language plpgsql
 security definer
 set search_path to 'public', 'pg_temp'
as $function$
declare v_id bigint; v_sha text; v_n integer; v_f3 bigint; v_komp bigint; v_eski text; v_natija text;
begin
  if p_provider is null or p_provider !~ '^[a-z0-9_-]{1,32}$'
     or p_hodisa_id is null or length(p_hodisa_id) not between 1 and 128
     or p_tashqi_id is null or length(p_tashqi_id) not between 1 and 128
     or p_holat is null or p_holat not in ('yuborildi', 'qabul', 'rad')
     or p_body_sha256 is null or p_body_sha256 !~ '^[0-9a-f]{64}$' then
    return jsonb_build_object('ok', false, 'code', 'PARAMS');
  end if;

  insert into public.t2_esf_hodisa(provider, hodisa_id, tashqi_id, holat, body_sha256)
  values (p_provider, p_hodisa_id, p_tashqi_id, p_holat, p_body_sha256)
  on conflict (provider, hodisa_id) do nothing
  returning id into v_id;

  if v_id is null then
    select body_sha256, natija into v_sha, v_natija from public.t2_esf_hodisa where provider = p_provider and hodisa_id = p_hodisa_id;
    if v_sha is distinct from p_body_sha256 then return jsonb_build_object('ok', false, 'code', 'HODISA_ZIDDIYAT'); end if;
    return jsonb_build_object('ok', true, 'takror', true, 'natija', v_natija);
  end if;

  select count(*)::int, min(f.id) into v_n, v_f3
    from public.t2_forma3 f
   where f.esf_tashqi_id = p_tashqi_id and coalesce(f.holat, '') <> 'bekor';

  if v_n = 1 then
    select f.esf_holat, f.kompaniya_id into v_eski, v_komp from public.t2_forma3 f where f.id = v_f3 for update;
    if v_eski is not distinct from p_holat or (coalesce(v_eski, '') in ('qabul', 'rad') and p_holat = 'yuborildi') then
      v_natija := 'ozgarmadi';
    else
      update public.t2_forma3 set esf_holat = p_holat, esf_yangilandi = now() where id = v_f3 and esf_holat is distinct from p_holat;
      v_natija := 'yangilandi';
      perform public.t2_audit_yoz(v_komp, 'esf_webhook', 'smeta', null,
        format('forma3_id=%s esf_holat=%s->%s provider=%s hodisa=%s', v_f3, coalesce(v_eski, '-'), p_holat, p_provider, p_hodisa_id), 'esf:' || p_provider, null);
    end if;
  else
    v_natija := case when v_n = 0 then 'topilmadi' else 'kop_mos' end;
    v_f3 := null;
  end if;

  update public.t2_esf_hodisa set forma3_id = v_f3, kompaniya_id = v_komp, natija = v_natija where id = v_id;
  return jsonb_build_object('ok', true, 'takror', false, 'natija', v_natija);
end $function$;

revoke all on function public.t2_esf_webhook_qabul_v1(text, text, text, text, text) from public, anon, authenticated;
grant execute on function public.t2_esf_webhook_qabul_v1(text, text, text, text, text) to service_role;
