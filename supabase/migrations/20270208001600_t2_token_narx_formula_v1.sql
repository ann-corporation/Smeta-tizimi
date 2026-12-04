-- Q1-HUJJAT-NARX-FORMULA-20261205 — hujjat narxi FORMULA bilan (egasi 05.12): narx = baza + stavka x X, X = hujjatdagi
-- ish summasi (mln so'm, ustamasiz) / hajm / yacheyka / qator; stavka chiziqli yoki pog'onali (marginal); min <= narx <= max.
-- #886 (t2_token_narx_tolovchi) ustiga. Birlik — token (jadvaldagi `token` ustuni kabi). Sukut 0 / 'tasdiqlanmagan'.
-- Token yechadigan kod YO'Q: faqat narx ta'rifi + sof hisob funksiyasi (preview tugmasidagi narx shundan olinadi).
-- X noma'lum (summa topilmadi) -> narx = min (yoki baza), 'nomalum_x' bayrog'i; noma'lumdan hech qachon "0 = bepul" chiqmaydi.
begin;

-- Pog'onalar: [{"gacha": 100, "stavka": 0.5}, {"gacha": 1000, "stavka": 0.2}, {"stavka": 0.1}] - gacha o'suvchi, faqat oxirgisi cheksiz.
create or replace function public._t2_token_narx_pogona_togri(p jsonb) returns boolean
language sql immutable set search_path = pg_catalog, pg_temp as $$
  select p is null or (jsonb_typeof(p) = 'array' and coalesce((
    select bool_and(ok) from (
      select case
        when jsonb_typeof(v) <> 'object' then false
        when coalesce(jsonb_typeof(v -> 'stavka'), '') <> 'number' then false
        when (v ->> 'stavka')::numeric < 0 then false
        when coalesce(jsonb_typeof(v -> 'gacha'), 'null') = 'null' then i = n
        when jsonb_typeof(v -> 'gacha') <> 'number' then false
        else (v ->> 'gacha')::numeric > coalesce(lag(case when jsonb_typeof(v -> 'gacha') = 'number' then (v ->> 'gacha')::numeric end) over (order by i), 0)
      end as ok
      from jsonb_array_elements(p) with ordinality e(v, i), (select jsonb_array_length(p) as n) c
    ) s), true));
$$;

alter table public.t2_token_narx_tolovchi
  add column if not exists formula_turi text,          -- null = formula yo'q (qatiy `token`); 'chiziqli' | 'pogona'
  add column if not exists x_manba text,               -- X qayerdan: summa | hajm | yacheyka | qator
  add column if not exists baza numeric(14,4) not null default 0,
  add column if not exists stavka numeric(14,6) not null default 0,   -- chiziqli: 1 birlik X uchun
  add column if not exists pogonalar jsonb,
  add column if not exists min_narx numeric(14,4),
  add column if not exists max_narx numeric(14,4);

alter table public.t2_token_narx_tolovchi drop constraint if exists t2_token_narx_tolovchi_formula;
alter table public.t2_token_narx_tolovchi add constraint t2_token_narx_tolovchi_formula check (
  (formula_turi is null or formula_turi in ('chiziqli', 'pogona'))
  and (x_manba is null or x_manba in ('summa', 'hajm', 'yacheyka', 'qator'))
  and (formula_turi is null or x_manba is not null)
  and (formula_turi is distinct from 'pogona' or pogonalar is not null)
  and public._t2_token_narx_pogona_togri(pogonalar)
  and baza >= 0 and stavka >= 0 and coalesce(min_narx, 0) >= 0 and coalesce(max_narx, 0) >= 0
  and (min_narx is null or max_narx is null or min_narx <= max_narx));
-- v3 (a): bepul qotirilgan - formula ham qo'yib bo'lmaydi.
alter table public.t2_token_narx_tolovchi drop constraint if exists t2_token_narx_tolovchi_bepul_formula;
alter table public.t2_token_narx_tolovchi add constraint t2_token_narx_tolovchi_bepul_formula check (
  toifa <> 'bepul' or (formula_turi is null and baza = 0 and stavka = 0 and pogonalar is null and min_narx is null and max_narx is null));

-- Rasmiy hujjat fayllari (hujjat-yarat: F-2, F-3) - formula shakli tayyor, raqamlar 0 / tasdiqlanmagan (egasi qo'yadi).
insert into public.t2_token_narx_tolovchi (amal_kodi, tolovchi, pul_oqimi, birlik, formula_turi, x_manba, pogonalar, izoh) values
  ('f2_hujjat', 'hujjat_yasovchi', 'f2_hujjat', 'hujjat', 'pogona', 'summa', '[]'::jsonb, 'F-2 rasmiy fayli: narx = baza + pog''onali stavka x ish summasi (mln, ustamasiz)'),
  ('f3_hujjat', 'hujjat_yasovchi', 'f3_hujjat', 'hujjat', 'pogona', 'summa', '[]'::jsonb, 'F-3 rasmiy fayli: narx = baza + pog''onali stavka x summa (mln)')
on conflict (amal_kodi, tolovchi) do nothing;

-- Sof hisob: o'qiydi, yozmaydi. Preview tugmasi va yasash bir xil raqamni ko'radi.
create or replace function public.t2_token_narx_hisob_v1(p_amal_kodi text, p_tolovchi text, p_x numeric) returns jsonb
language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v public.t2_token_narx_tolovchi%rowtype; n numeric; e jsonb; oldin numeric := 0; yuqori numeric; gacha numeric;
  nomalum boolean := false; chegara text;
begin
  select * into v from public.t2_token_narx_tolovchi where amal_kodi = p_amal_kodi and tolovchi = p_tolovchi;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v.toifa = 'bepul' then return jsonb_build_object('ok', true, 'narx', 0, 'bepul', true, 'holat', v.holat); end if;
  if p_x < 0 then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  if v.formula_turi is null then
    n := v.token;
  elsif p_x is null then
    n := coalesce(v.min_narx, v.baza); nomalum := true;
  elsif v.formula_turi = 'chiziqli' then
    n := v.baza + v.stavka * p_x;
  else
    n := v.baza;
    for e in select x.v from jsonb_array_elements(v.pogonalar) with ordinality x(v, i) order by x.i loop
      gacha := case when jsonb_typeof(e -> 'gacha') = 'number' then (e ->> 'gacha')::numeric end;
      yuqori := case when gacha is null then p_x else least(p_x, gacha) end;
      if yuqori > oldin then n := n + (yuqori - oldin) * (e ->> 'stavka')::numeric; end if;
      exit when gacha is null or gacha >= p_x;
      oldin := gacha;
    end loop;
  end if;
  if v.formula_turi is not null then
    if v.min_narx is not null and n < v.min_narx then n := v.min_narx; chegara := 'min'; end if;
    if v.max_narx is not null and n > v.max_narx then n := v.max_narx; chegara := 'max'; end if;
  end if;
  return jsonb_build_object('ok', true, 'narx', round(n, 4), 'bepul', false, 'formula_turi', v.formula_turi, 'x_manba', v.x_manba,
    'x', p_x, 'nomalum_x', nomalum, 'chegara', chegara, 'holat', v.holat, 'tasdiqlangan', v.holat = 'tasdiqlangan', 'birlik', v.birlik);
end $$;

-- Egasi formulani tasdiqlaydi (faqat superadmin). operation_id bo'yicha idempotent; noto'g'ri formula -> QIYMAT_NOTOGRI (CHECK).
create or replace function public.t2_token_narx_formula_tasdiqla_v1(p_actor_id bigint, p_amal_kodi text, p_tolovchi text, p_formula jsonb, p_operation_id uuid) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare v_ak bigint; v public.t2_token_narx_tolovchi%rowtype;
begin
  v_ak := public._t2_boshqaruv_tekshir(p_actor_id);   -- SUPERADMIN_KERAK (42501)
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_REQUIRED'); end if;
  if p_formula is null or jsonb_typeof(p_formula) <> 'object' then return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI'); end if;
  select * into v from public.t2_token_narx_tolovchi where amal_kodi = p_amal_kodi and tolovchi = p_tolovchi for update;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if v.toifa = 'bepul' then return jsonb_build_object('ok', false, 'code', 'BEPUL_QOTIRILGAN'); end if;
  if v.tasdiq_operation_id = p_operation_id then return jsonb_build_object('ok', true, 'idempotent', true); end if;
  begin
    update public.t2_token_narx_tolovchi set
      formula_turi = p_formula ->> 'formula_turi', x_manba = p_formula ->> 'x_manba',
      baza = coalesce((p_formula ->> 'baza')::numeric, 0), stavka = coalesce((p_formula ->> 'stavka')::numeric, 0),
      pogonalar = case when jsonb_typeof(p_formula -> 'pogonalar') = 'null' then null else p_formula -> 'pogonalar' end,
      min_narx = (p_formula ->> 'min_narx')::numeric, max_narx = (p_formula ->> 'max_narx')::numeric,
      holat = 'tasdiqlangan', tasdiqladi_actor_id = p_actor_id, tasdiqlandi = now(), tasdiq_operation_id = p_operation_id
    where id = v.id;
  exception when check_violation or invalid_text_representation then
    return jsonb_build_object('ok', false, 'code', 'QIYMAT_NOTOGRI');
  end;
  perform public.t2_audit_yoz(v_ak, 'token_narx', 'formula_tasdiq', null,
    format('%s/%s: %s/%s baza=%s -> %s', p_amal_kodi, p_tolovchi, v.formula_turi, v.x_manba, v.baza, p_formula::text), 'actor:' || p_actor_id, null);
  return jsonb_build_object('ok', true, 'idempotent', false);
end $$;

revoke all on function public._t2_token_narx_pogona_togri(jsonb) from public, anon, authenticated;
revoke all on function public.t2_token_narx_hisob_v1(text, text, numeric) from public, anon, authenticated;
revoke all on function public.t2_token_narx_formula_tasdiqla_v1(bigint, text, text, jsonb, uuid) from public, anon, authenticated;
grant execute on function public.t2_token_narx_hisob_v1(text, text, numeric) to service_role;
grant execute on function public.t2_token_narx_formula_tasdiqla_v1(bigint, text, text, jsonb, uuid) to service_role;
commit;
