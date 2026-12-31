-- TOLOV-R9-YAKUNIY-QABUL: shartnomaning yakuniy qabul sanasini yozish (hujjat asosi bilan) va kafolat tugashini o'qish.
-- QO'LLANMAGAN: egasi tasdig'i kerak.
--
-- Sabab: t2_shartnoma.yakuniy_qabul_sana ustuni 20270208000500 da qo'shilgan, ushlanma qaytarish sanasi (sana + kafolat_oy) shundan
--   hisoblanadi, lekin uni HECH NARSA yozmasdi: t2_shartnoma_tolov_param_v1 bu kalitni ataylab rad etadi (PARAM_NOMA_LUM_KALIT),
--   t2_shartnoma_karta_saqla_v1 esa boshqa jadvalga to'liq almashtirib yozadi. Shuning uchun alohida tor RPC.
-- ADDITIV: 1 jadval (faqat qo'shiladi, tahrir yo'q) + 2 RPC + 1 ichki yordamchi. Hisob formulalari O'ZGARMAYDI.
-- Qayta ta'riflangan mavjud funksiya BITTA: t2_shartnoma_tolov_param_v1 (20270208001300 tanasi; imzo, tekshiruvlar va javoblar o'sha). Farqi 2 joyda:
--   * operation_id bo'yicha eski javob a'zolik va ruxsat tekshiruvidan KEYIN, faqat o'sha buyruq, odam, shartnoma va kompaniyaga tegishli bo'lsa qaytadi
--     (avval operation_id ni bilgan istalgan odam eski foizlarni olardi); aks holda OPERATION_ID_BAND;
--   * qattiq rol ro'yxati o'rniga financial.write (shlyuz va qabul sanasi bilan bir xil). Shu bilan pto va director bu yozuvni yo'qotadi, yangi rol qo'shilmaydi.
--
-- Qoidalar:
--   * sana kelajakda bo'lmaydi (Toshkent kuni); hujjat asosi (raqam/sana matni) majburiy - asossiz sana saqlanmaydi;
--   * yozilgan sanani yoki asosni o'zgartirish va bekor qilish (p_sana NULL) - FAQAT sabab bilan; eski qiymat tarixda qoladi;
--   * kafolat tugashi = sana + shartnomaning O'Z kafolat_oy muddati (_t2_akt_hisob_v1 dagi ifoda bilan bir xil); muddat yo'q - NULL + sabab;
--   * shartnoma sanasidan oldingi qabul - bloklanmaydi, ogohlantirish qaytadi (shartnoma kech imzolangan bo'lishi mumkin).
--   * OBYEKT DOIRASI (_t2_topshiriq_doira, pretenziyalar bilan bir xil qoida): yozish - shartnomaning HAMMA faol obyekti odamga ochiq bo'lsa (sana butun shartnomaniki);
--     o'qish - kamida bittasi ochiq bo'lsa, obyekt sanalari faqat ochiq obyektlarniki, yopiqlari soni aytiladi. Obyektsiz shartnoma - a'zolik va ruxsat bilan.
-- Funksiya nomlarida `tolov` bor: shlyuzdagi ruxsat tasnifi (dataPermission) ularni moliya deb taniydi (financial.read / financial.write).
-- Yozish: financial.write (tolov_param bilan bir xil doira), optimistik versiya (t2_shartnoma.versiya), operation_id idempotent, t2_audit_yoz.
-- Obyekt darajasidagi sana (t2_obyekt.yakuniy_qabul_sana) BU yerda yozilmaydi - faqat ko'rsatiladi (boshqa domen).
-- Hajm: qator ~200 B, shartnomaga 1-2 qator. Backfill yo'q. versiya: t2_qator o'qilmaydi.
-- Migratsiyada o'z begin/commit YO'Q (ijrochi tranzaksiyada qo'llaydi).

do $pre$ begin
  if to_regprocedure('public._t2_topshiriq_doira(bigint,bigint,bigint)') is null then raise exception '20270303163000: avval 20261108600000 qo''llanishi kerak'; end if;
end $pre$;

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

-- Shartnomaning faol obyektlari (asosiy va qo'shimcha bog') va ulardan shu odamga ochiqlari.
create or replace function public._t2_shartnoma_tolov_qabul_doira(p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint, out jami integer, out ochiq bigint[])
language sql stable security definer set search_path = public, pg_temp as $$
  select count(*)::integer, coalesce(array_agg(x.id) filter (where public._t2_topshiriq_doira(p_actor_id, p_kompaniya_id, x.id)), '{}'::bigint[])
    from public.t2_obyekt x where x.kompaniya_id = p_kompaniya_id and x.id in (
      select b.obyekt_id from public.t2_shartnoma_bog b where b.shartnoma_id = p_shartnoma_id and b.holat = 'faol'
      union all
      select b.obyekt_id from public.t2_shartnoma_qoshimcha_bog b where b.shartnoma_id = p_shartnoma_id and b.holat = 'faol')
$$;
comment on function public._t2_shartnoma_tolov_qabul_doira(bigint, bigint, bigint) is
  'versiya: texnik - t2_qator o''qilmaydi. Shartnoma obyektlari soni va odamga ochiqlari (yakuniy qabul doirasi).';

-- 1. Yozish / tuzatish / bekor qilish
create or replace function public.t2_shartnoma_tolov_qabul_yoz_v1(
  p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint, p_sana date, p_hujjat_ref text, p_sabab text,
  p_kutilgan_versiya integer, p_operation_id uuid)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_log public.t2_onboarding_command_log%rowtype; v_sh public.t2_shartnoma%rowtype; v_res jsonb; v_amal text; v_eski_ref text; v_d record;
  v_ref text := nullif(btrim(coalesce(p_hujjat_ref, '')), ''); v_sabab text := nullif(btrim(coalesce(p_sabab, '')), '');
  v_bugun date := (now() at time zone 'Asia/Tashkent')::date;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  -- Kompaniya va obyekt doirasi takror javobidan OLDIN: doirasi toraygan odam eski natijani ham olmaydi.
  if not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id) then
    return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND');
  end if;
  select * into v_d from public._t2_shartnoma_tolov_qabul_doira(p_actor_id, p_kompaniya_id, p_shartnoma_id);
  if cardinality(v_d.ochiq) < v_d.jami then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
  perform pg_advisory_xact_lock(hashtextextended('t2_shartnoma_yakuniy_qabul:' || p_operation_id, 0));
  select * into v_log from public.t2_onboarding_command_log where operation_id = p_operation_id;
  if found then
    -- Boshqa amal yoki boshqa odamning operation_id si: uning natijasi qaytarilmaydi.
    if v_log.command <> 'shartnoma_yakuniy_qabul_v1' or v_log.actor_id is distinct from p_actor_id or v_log.natija->>'id' is distinct from p_shartnoma_id::text then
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
declare v_sh public.t2_shartnoma%rowtype; v_q public.t2_shartnoma_yakuniy_qabul%rowtype; v_tugash date; v_d record;
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.read');
  select * into v_sh from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;
  select * into v_d from public._t2_shartnoma_tolov_qabul_doira(p_actor_id, p_kompaniya_id, p_shartnoma_id);
  if v_d.jami > 0 and cardinality(v_d.ochiq) = 0 then return jsonb_build_object('ok', false, 'code', 'DOIRA_YOQ'); end if;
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
    'yopiq_obyekt_soni', v_d.jami - cardinality(v_d.ochiq),   -- > 0: sanani bu odam yoza olmaydi (DOIRA_YOQ)
    'obyekt_sanalari', (select coalesce(jsonb_agg(jsonb_build_object('obyekt_id', o.id, 'nom', o.nom, 'sana', o.yakuniy_qabul_sana) order by o.id), '[]'::jsonb)
                          from public.t2_obyekt o where o.kompaniya_id = p_kompaniya_id and o.yakuniy_qabul_sana is not null and o.id = any (v_d.ochiq)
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
revoke all on function public._t2_shartnoma_tolov_qabul_doira(bigint, bigint, bigint) from public, anon, authenticated;
grant execute on function public.t2_shartnoma_tolov_qabul_yoz_v1(bigint, bigint, bigint, date, text, text, integer, uuid) to service_role;
grant execute on function public.t2_shartnoma_tolov_qabul_holat_v1(bigint, bigint, bigint) to service_role;
grant execute on function public._t2_shartnoma_tolov_qabul_doira(bigint, bigint, bigint) to service_role;

-- 3. To'lov parametrlari yozuvchisi (20270208001300): takror javobi va ruxsat tartibi tuzatildi, qolgani harfma-harf o'sha
create or replace function public.t2_shartnoma_tolov_param_v1(p_actor_id bigint, p_kompaniya_id bigint, p_shartnoma_id bigint, p_kutilgan_versiya integer,
  p_param jsonb, p_manba text default 'qolda', p_tasdiq boolean default false, p_operation_id uuid default null)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare
  v_log public.t2_onboarding_command_log%rowtype; v_sh public.t2_shartnoma%rowtype; v_key text; v_val jsonb; v_t text; v_n numeric;
  v_foiz numeric; v_baza text; v_zachet numeric; v_kafolat integer;
  v_set_foiz boolean := false; v_set_baza boolean := false; v_set_zachet boolean := false; v_set_kafolat boolean := false;
  v_yozish boolean; v_ozgarish jsonb := '{}'::jsonb; v_res jsonb;
begin
  if p_manba is null or p_manba not in ('qolda', 'ai_taklif') then return jsonb_build_object('ok', false, 'code', 'MANBA_INVALID'); end if;
  if p_param is null or jsonb_typeof(p_param) <> 'object' or p_param = '{}'::jsonb then return jsonb_build_object('ok', false, 'code', 'PARAM_BOSH'); end if;
  v_yozish := p_manba = 'qolda' or coalesce(p_tasdiq, false);
  if v_yozish and p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  -- Yuqoridagilar faqat so'rov shakli (bazadan hech narsa o'qilmaydi). Bazadagi har narsadan oldin - a'zolik va ruxsat.
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'financial.write');
  if v_yozish then
    select * into v_log from public.t2_onboarding_command_log where operation_id = p_operation_id;
    if found then
      -- Eski yozuvlarda ham natija.id = shartnoma (bu funksiyaning ikkala yozuvida bor); id si yo'q yozuv - begona deb qaraladi.
      if v_log.command <> 'shartnoma_tolov_param_v1' or v_log.actor_id is distinct from p_actor_id or v_log.natija->>'id' is distinct from p_shartnoma_id::text
         or not exists (select 1 from public.t2_shartnoma s where s.id = p_shartnoma_id and s.kompaniya_id = p_kompaniya_id) then
        return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_BAND');
      end if;
      return v_log.natija;
    end if;
  end if;

  -- Validatsiya: faqat 4 kalit; tur qat'iy (satr/majburlash yo'q); NULL = noma'lum (0 emas).
  for v_key, v_val in select key, value from jsonb_each(p_param) loop
    v_t := jsonb_typeof(v_val);
    if v_key in ('retention_foiz', 'avans_zachet_foiz') then
      if v_t not in ('number', 'null') then return jsonb_build_object('ok', false, 'code', 'FOIZ_INVALID', 'kalit', v_key); end if;
      if v_t = 'number' then
        v_n := (v_val #>> '{}')::numeric;
        if v_n < 0 or v_n > 100 then return jsonb_build_object('ok', false, 'code', 'FOIZ_0_100', 'kalit', v_key); end if;
      else v_n := null; end if;
      if v_key = 'retention_foiz' then v_foiz := v_n; v_set_foiz := true; else v_zachet := v_n; v_set_zachet := true; end if;
    elsif v_key = 'kafolat_oy' then
      if v_t not in ('number', 'null') then return jsonb_build_object('ok', false, 'code', 'KAFOLAT_OY_INVALID'); end if;
      if v_t = 'number' then
        v_n := (v_val #>> '{}')::numeric;
        if v_n <> trunc(v_n) or v_n < 0 or v_n > 240 then return jsonb_build_object('ok', false, 'code', 'KAFOLAT_OY_0_240'); end if;
        v_kafolat := v_n::integer;
      else v_kafolat := null; end if;
      v_set_kafolat := true;
    elsif v_key = 'retention_baza' then
      if v_t not in ('string', 'null') then return jsonb_build_object('ok', false, 'code', 'BAZA_INVALID'); end if;
      v_baza := case when v_t = 'string' then v_val #>> '{}' else null end;
      if v_baza is not null and v_baza not in ('f3_qqs', 'f2_ustamali') then return jsonb_build_object('ok', false, 'code', 'BAZA_INVALID'); end if;
      v_set_baza := true;
    else
      return jsonb_build_object('ok', false, 'code', 'PARAM_NOMA_LUM_KALIT', 'kalit', v_key);
    end if;
  end loop;

  select * into v_sh from public.t2_shartnoma where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'SHARTNOMA_NOT_FOUND'); end if;
  if p_kutilgan_versiya is not null and v_sh.versiya <> p_kutilgan_versiya then return jsonb_build_object('ok', false, 'code', 'STALE_VERSION', 'versiya', v_sh.versiya); end if;

  -- Nima o'zgaradi (eski -> yangi); qiymatlar aynan bir xil bo'lsa — o'zgarish yo'q.
  if v_set_foiz and v_foiz is distinct from v_sh.retention_foiz then v_ozgarish := v_ozgarish || jsonb_build_object('retention_foiz', jsonb_build_object('eski', v_sh.retention_foiz, 'yangi', v_foiz)); end if;
  if v_set_baza and v_baza is distinct from v_sh.retention_baza then v_ozgarish := v_ozgarish || jsonb_build_object('retention_baza', jsonb_build_object('eski', v_sh.retention_baza, 'yangi', v_baza)); end if;
  if v_set_zachet and v_zachet is distinct from v_sh.avans_zachet_foiz then v_ozgarish := v_ozgarish || jsonb_build_object('avans_zachet_foiz', jsonb_build_object('eski', v_sh.avans_zachet_foiz, 'yangi', v_zachet)); end if;
  if v_set_kafolat and v_kafolat is distinct from v_sh.kafolat_oy then v_ozgarish := v_ozgarish || jsonb_build_object('kafolat_oy', jsonb_build_object('eski', v_sh.kafolat_oy, 'yangi', v_kafolat)); end if;

  if not v_yozish then  -- AI taklifi, tasdiqsiz: faqat o'qish, hech narsa yozilmaydi
    return jsonb_build_object('ok', true, 'yozilmadi', true, 'code', 'AI_TAKLIF_TASDIQ_KERAK', 'manba', p_manba, 'shartnoma_id', p_shartnoma_id,
                              'versiya', v_sh.versiya, 'ozgarish', v_ozgarish);
  end if;

  if v_ozgarish = '{}'::jsonb then
    v_res := jsonb_build_object('ok', true, 'id', p_shartnoma_id, 'versiya', v_sh.versiya, 'ozgarish', v_ozgarish, 'ozgarish_yoq', true);
  else
    update public.t2_shartnoma set
           retention_foiz = case when v_set_foiz then v_foiz else retention_foiz end,
           retention_baza = case when v_set_baza then v_baza else retention_baza end,
           avans_zachet_foiz = case when v_set_zachet then v_zachet else avans_zachet_foiz end,
           kafolat_oy = case when v_set_kafolat then v_kafolat else kafolat_oy end,
           versiya = versiya + 1, yangilandi = now()
     where id = p_shartnoma_id and kompaniya_id = p_kompaniya_id returning * into v_sh;
    perform public.t2_audit_yoz(p_kompaniya_id, 'shartnoma_tolov_param', 'shartnoma', null,
      format('shartnoma=%s manba=%s tasdiq=%s ozgarish=%s', p_shartnoma_id, p_manba, coalesce(p_tasdiq, false)::text, v_ozgarish::text), 'actor:' || p_actor_id, null);
    v_res := jsonb_build_object('ok', true, 'id', p_shartnoma_id, 'versiya', v_sh.versiya, 'ozgarish', v_ozgarish, 'manba', p_manba);
  end if;
  insert into public.t2_onboarding_command_log(operation_id, actor_id, command, natija) values (p_operation_id, p_actor_id, 'shartnoma_tolov_param_v1', v_res);
  return v_res;
end $$;
comment on function public.t2_shartnoma_tolov_param_v1(bigint, bigint, bigint, integer, jsonb, text, boolean, uuid) is
  'versiya: texnik - t2_qator o''qilmaydi. Shartnoma to''lov parametrlari yozuvchisi; NULL = noma''lum; ai_taklif tasdiqsiz yozmaydi.';

revoke all on function public.t2_shartnoma_tolov_param_v1(bigint, bigint, bigint, integer, jsonb, text, boolean, uuid) from public, anon, authenticated;
grant execute on function public.t2_shartnoma_tolov_param_v1(bigint, bigint, bigint, integer, jsonb, text, boolean, uuid) to service_role;
