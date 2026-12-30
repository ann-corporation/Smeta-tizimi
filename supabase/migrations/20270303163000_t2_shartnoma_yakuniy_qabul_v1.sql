-- TOLOV-R9-YAKUNIY-QABUL: shartnomaning yakuniy qabul sanasini yozish (hujjat asosi bilan) va kafolat tugashini o'qish.
-- QO'LLANMAGAN: egasi tasdig'i kerak.
--
-- Sabab: t2_shartnoma.yakuniy_qabul_sana ustuni 20270208000500 da qo'shilgan, ushlanma qaytarish sanasi (sana + kafolat_oy) shundan
--   hisoblanadi, lekin uni HECH NARSA yozmasdi: t2_shartnoma_tolov_param_v1 bu kalitni ataylab rad etadi (PARAM_NOMA_LUM_KALIT),
--   t2_shartnoma_karta_saqla_v1 esa boshqa jadvalga to'liq almashtirib yozadi. Shuning uchun alohida tor RPC.
-- ADDITIV: 1 jadval (faqat qo'shiladi, tahrir yo'q) + 2 funksiya. Mavjud funksiya va hisob formulalari O'ZGARMAYDI.
--
-- Qoidalar:
--   * sana kelajakda bo'lmaydi (Toshkent kuni); hujjat asosi (raqam/sana matni) majburiy - asossiz sana saqlanmaydi;
--   * yozilgan sanani yoki asosni o'zgartirish va bekor qilish (p_sana NULL) - FAQAT sabab bilan; eski qiymat tarixda qoladi;
--   * kafolat tugashi = sana + shartnomaning O'Z kafolat_oy muddati (_t2_akt_hisob_v1 dagi ifoda bilan bir xil); muddat yo'q - NULL + sabab;
--   * shartnoma sanasidan oldingi qabul - bloklanmaydi, ogohlantirish qaytadi (shartnoma kech imzolangan bo'lishi mumkin).
-- Funksiya nomlarida `tolov` bor: shlyuzdagi ruxsat tasnifi (dataPermission) ularni moliya deb taniydi (financial.read / financial.write).
-- Yozish: financial.write (tolov_param bilan bir xil doira), optimistik versiya (t2_shartnoma.versiya), operation_id idempotent, t2_audit_yoz.
-- Obyekt darajasidagi sana (t2_obyekt.yakuniy_qabul_sana) BU yerda yozilmaydi - faqat ko'rsatiladi (boshqa domen).
-- Hajm: qator ~200 B, shartnomaga 1-2 qator. Backfill yo'q. versiya: t2_qator o'qilmaydi.
-- Migratsiyada o'z begin/commit YO'Q (ijrochi tranzaksiyada qo'llaydi).

create table if not exists public.t2_shartnoma_yakuniy_qabul (
  id bigint generated always as identity primary key,
  kompaniya_id bigint not null references public.t2_kompaniya(id) on delete cascade,
  shartnoma_id bigint not null references public.t2_shartnoma(id) on delete cascade,
  amal text not null,
  sana date,
  hujjat_ref text,
  oldingi_sana date,
  sabab text,
  actor_id bigint not null,
  yaratildi timestamptz not null default now(),
  constraint t2_shartnoma_yakuniy_qabul_amal_ck check (amal in ('yozildi', 'tuzatildi', 'bekor')),
  constraint t2_shartnoma_yakuniy_qabul_sana_ck check ((amal = 'bekor') = (sana is null)),
  constraint t2_shartnoma_yakuniy_qabul_hujjat_ck check (
    (amal = 'bekor' and hujjat_ref is null) or (amal <> 'bekor' and hujjat_ref is not null and length(btrim(hujjat_ref)) between 3 and 300)),
  constraint t2_shartnoma_yakuniy_qabul_sabab_ck check (
    (amal = 'yozildi' and sabab is null) or (amal <> 'yozildi' and sabab is not null and length(btrim(sabab)) between 3 and 500))
);
create index if not exists t2_shartnoma_yakuniy_qabul_sh_idx on public.t2_shartnoma_yakuniy_qabul (shartnoma_id, id desc);
alter table public.t2_shartnoma_yakuniy_qabul enable row level security;
revoke all on public.t2_shartnoma_yakuniy_qabul from public, anon, authenticated;
grant select on public.t2_shartnoma_yakuniy_qabul to service_role;
comment on table public.t2_shartnoma_yakuniy_qabul is
  'Shartnoma yakuniy qabul sanasi tarixi (faqat qo''shiladi): sana, hujjat asosi, tuzatish/bekor sababi. Joriy qiymat t2_shartnoma.yakuniy_qabul_sana da. Yozish: t2_shartnoma_tolov_qabul_yoz_v1.';

-- 1. Yozish / tuzatish / bekor qilish
create or replace function public.t2_shartnoma_tolov_qabul_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint, p_sana date, p_hujjat_ref text, p_sabab text,
  p_kutilgan_versiya integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_log public.t2_onboarding_command_log%rowtype; v_sh public.t2_shartnoma%rowtype; v_res jsonb; v_amal text; v_eski_ref text;
  v_ref text := nullif(btrim(coalesce(p_hujjat_ref, '')), ''); v_sabab text := nullif(btrim(coalesce(p_sabab, '')), '');
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_shartnoma_yakuniy_qabul:' || p_operation_id, 0));
  select * into v_log from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    -- Boshqa amal yoki boshqa odamning operation_id si: uning natijasi qaytarilmaydi.
    if v_log.command <> 'shartnoma_yakuniy_qabul_v1' or v_log.actor_id is distinct from p_actor_id or (v_log.natija->>'id')::bigint is distinct from p_shartnoma_id then
      return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND');
    end if;
    return v_log.natija;
  end if;

  if p_sana is not null then
    if p_sana > v_bugun then return jsonb_build_object('ok', false, 'code', 'SANA_KELAJAKDA'); end if;
    if v_ref is null or length(v_ref) < 3 then return jsonb_build_object('ok', false, 'code', 'HUJJAT_KERAK'); end if;
    if length(v_ref) > 300 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;
  end if;
  if length(coalesce(v_sabab, '')) > 500 then return jsonb_build_object('ok', false, 'code', 'MATN_UZUN'); end if;

  select * into v_sh from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;
  if v_sh.holat = 'bekor' then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_BEKOR'); end if;
  if p_kutilgan_versiya is null or v_sh.versiya <> p_kutilgan_versiya then
    return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'versiya', v_sh.versiya);
  end if;
  select q.hujjat_ref into v_eski_ref from public.t2_shartnoma_yakuniy_qabul q where q.shartnoma_id = p_shartnoma_id order by q.id desc limit 1;

  if p_sana is null and v_sh.yakuniy_qabul_sana is null then return jsonb_build_object('ok', false, 'code', 'SANA_KERAK'); end if;
  if p_sana is not null and v_sh.yakuniy_qabul_sana = p_sana and v_eski_ref is not distinct from v_ref then
    v_res := jsonb_build_object('ok', true, 'id', p_shartnoma_id, 'versiya', v_sh.versiya, 'sana', v_sh.yakuniy_qabul_sana, 'ozgarish_yoq', true);
  else
    v_amal := case when p_sana is null then 'bekor' when v_sh.yakuniy_qabul_sana is null then 'yozildi' else 'tuzatildi' end;
    if v_amal <> 'yozildi' and (v_sabab is null or length(v_sabab) < 3) then
      return jsonb_build_object('ok', false, 'code', 'SABAB_KERAK', 'joriy_sana', v_sh.yakuniy_qabul_sana);
    end if;
    insert into public.t2_shartnoma_yakuniy_qabul (kompaniya_id, shartnoma_id, amal, sana, hujjat_ref, oldingi_sana, sabab, actor_id)
    values (p_kompaniya_id, p_shartnoma_id, v_amal, p_sana, case when p_sana is null then null else v_ref end, v_sh.yakuniy_qabul_sana,
            case when v_amal = 'yozildi' then null else v_sabab end, p_actor_id);
    perform public.t2_audit_yoz(p_kompaniya_id, 'shartnoma_yakuniy_qabul', 'shartnoma', null,
      format('shartnoma=%s amal=%s eski=%s yangi=%s hujjat=%s sabab=%s', p_shartnoma_id, v_amal, coalesce(v_sh.yakuniy_qabul_sana::text, 'yoq'),
             coalesce(p_sana::text, 'yoq'), coalesce(v_ref, '-'), coalesce(v_sabab, '-')), 'actor:' || p_actor_id, null);
    update public.t2_shartnoma set yakuniy_qabul_sana = p_sana, versiya = versiya + 1, yangilandi = now()
     where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id returning * into v_sh;
    v_res := jsonb_build_object('ok', true, 'id', p_shartnoma_id, 'versiya', v_sh.versiya, 'amal', v_amal, 'sana', v_sh.yakuniy_qabul_sana,
      'kafolat_tugash', case when p_sana is not null and v_sh.kafolat_oy is not null then (p_sana + make_interval(months => v_sh.kafolat_oy))::date end,
      'ogohlantirish', case when p_sana < v_sh.sana then 'SHARTNOMA_SANASIDAN_OLDIN' end);
  end if;
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'shartnoma_yakuniy_qabul_v1', v_res);
  return v_res;
end $$;
comment on function public.t2_shartnoma_tolov_qabul_yoz_v1(bigint, bigint, bigint, date, text, text, integer, uuid) is
  'versiya: texnik - t2_qator o''qilmaydi. Yakuniy qabul sanasini hujjat asosi bilan yozish; tuzatish/bekor sabab bilan (p_sana NULL = bekor).';

-- 2. O'qish: joriy sana, asosi, kafolat tugashi, tarix
create or replace function public.t2_shartnoma_tolov_qabul_holat_v1(p_kompaniya_id bigint, p_actor_id bigint, p_shartnoma_id bigint)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_sh public.t2_shartnoma%rowtype; v_q public.t2_shartnoma_yakuniy_qabul%rowtype; v_tugash date;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  select * into v_sh from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;
  select * into v_q from public.t2_shartnoma_yakuniy_qabul where shartnoma_id = p_shartnoma_id and kompaniya_id = p_kompaniya_id order by id desc limit 1;
  v_tugash := case when v_sh.yakuniy_qabul_sana is not null and v_sh.kafolat_oy is not null
                   then (v_sh.yakuniy_qabul_sana + make_interval(months => v_sh.kafolat_oy))::date end;
  return jsonb_build_object('ok', true, 'shartnoma_id', v_sh.id, 'versiya', v_sh.versiya,
    'sana', v_sh.yakuniy_qabul_sana,
    -- Asos faqat joriy sanaga tegishli yozuvdan (sana boshqa yo'l bilan o'zgargan bo'lsa - noma'lum).
    'hujjat_ref', case when v_q.sana is not null and v_q.sana = v_sh.yakuniy_qabul_sana then v_q.hujjat_ref end,
    'kafolat_oy', v_sh.kafolat_oy, 'kafolat_tugash', v_tugash,
    'kafolat_sabab', case when v_sh.yakuniy_qabul_sana is null then 'YAKUNIY_QABUL_SANA_YOQ' when v_sh.kafolat_oy is null then 'KAFOLAT_OY_NOMALUM' end,
    'kafolat_tugagan', case when v_tugash is not null then v_tugash <= (now() at time zone 'Asia/Tashkent')::date end,
    'obyekt_sanalari', (select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', o.id, 'nom', o.nom, 'sana', o.yakuniy_qabul_sana) order by o.id), '[]'::jsonb)
                          from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.yakuniy_qabul_sana is not null
                           and exists (select 1 from public.t2_shartnoma_bog b where b.shartnoma_id = p_shartnoma_id and b.obyekt_id = o.id and b.holat = 'faol')),
    'tarix', (select coalesce(jsonb_agg(jsonb_build_object('id', x.id, 'amal', x.amal, 'sana', x.sana, 'hujjat_ref', x.hujjat_ref, 'oldingi_sana', x.oldingi_sana,
                                                           'sabab', x.sabab, 'kim', f.ism, 'yaratildi', x.yaratildi) order by x.id desc), '[]'::jsonb)
                from (select * from public.t2_shartnoma_yakuniy_qabul where shartnoma_id = p_shartnoma_id and kompaniya_id = p_kompaniya_id order by id desc limit 20) x
                left join public.t2_foydalanuvchi f on f.id = x.actor_id));
end $$;
comment on function public.t2_shartnoma_tolov_qabul_holat_v1(bigint, bigint, bigint) is
  'versiya: texnik - t2_qator o''qilmaydi. Yakuniy qabul sanasi, asosi, kafolat tugashi va tarixi (faqat o''qish).';

revoke all on function public.t2_shartnoma_tolov_qabul_yoz_v1(bigint, bigint, bigint, date, text, text, integer, uuid) from public, anon, authenticated;
revoke all on function public.t2_shartnoma_tolov_qabul_holat_v1(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_shartnoma_tolov_qabul_yoz_v1(bigint, bigint, bigint, date, text, text, integer, uuid) to service_role;
grant execute on function public.t2_shartnoma_tolov_qabul_holat_v1(bigint, bigint, bigint) to service_role;
