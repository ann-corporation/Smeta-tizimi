-- NARX-DINAMIKA-F2 (docs/architecture/NARX_DINAMIKASI.md §8 F2): prixodda HAQIQIY xarid narxi -> t2_narx_kuzatuv.
-- Faqat FAYL: prodga QO'LLANMAYDI (egasi qarori; DB to'la — F0 saqlash qarori shart). Faqat ADDITIV: 1 yangi funksiya.
-- Mavjud t2_ombor_yozuv_v2 / t2_ombor_prixod_v2 (20270107000000) va F1 funksiyalari O'ZGARMAYDI (`create or replace` faqat shu yangi nom uchun).
--
-- t2_ombor_prixod_v3 = t2_ombor_yozuv_v2 (prixod) + t2_narx_kuzatuv_yoz_v1, BITTA tranzaksiyada. Narx IXTIYORIY:
--   p_narx NULL         -> kuzatuv YOZILMAYDI, prixod narxsiz saqlanadi (narx NULL, hech qachon 0 emas).
--   p_nds_holati        -> nds_siz | nds_bilan | nomalum (NULL = nomalum). QQS bu yerda HECH QACHON hisoblanmaydi.
--   nds_siz             -> p_narx = QQS siz narx; t2_sklad_harakat.narx va kuzatuv.narx = p_narx.
--   nds_bilan           -> p_narx = QQS SIZ qiymat (chaqiruvchi beradi), p_narx_xom = QQS bilan xom qiymat (>= p_narx), ikkalasi MAJBURIY (F1 qoidasi).
--   nomalum             -> QQS holati noma'lum: t2_sklad_harakat.narx NULL qoladi (M-29/summalar o'zgarmaydi, «QQS siz» deb da'vo qilinmaydi);
--                          kuzatuv narx=p_narx, nds_holati='nomalum', ishonch 'kuzatilgan' ('tasdiqlangan' emas).
-- p_ishonch: chaqiruvchi QQS siz qiymatni HISOBLAGAN bo'lsa (matn/Jarvis yo'li) 'taxminiy' beradi (F1 qiymatlaridan eng past ishonch); default 'kuzatilgan'.
-- Kuzatuv: manba_tur='prixod' (F1 manba_ck da 'xarid' yo'q; joriy_v1 uni «xarid» qatlami = daraja 2 deb ataydi), manba_id = harakat_id,
--   operation_id = md5('narx_kuzatuv_prixod:'||p_operation_id)::uuid (deterministik => qayta yuborish ikkinchi kuzatuv yozmaydi).
-- Kuzatuv yozilmasa (kutilmagan xato) prixod SAQLANADI (ombor ishi to'smaydi); javobda kuzatuv.ok=false + code; qayta yuborish to'ldiradi.
-- Eski 9 103 prixod uchun backfill YO'Q (doc §8 F2).
-- Migratsiyada o'z begin/commit YO'Q (siblinglar kabi). Rollback: 20270201000200_t2_prixod_narx_kuzatuv_v1.rollback.sql

create or replace function public.t2_ombor_prixod_v3(
  p_actor_id bigint, p_kompaniya_id bigint, p_sklad_id bigint, p_nomi text, p_birligi text, p_miqdor numeric, p_sana date,
  p_postavshik text, p_tur text, p_izoh text, p_sf text,
  p_narx numeric, p_nds_holati text, p_narx_xom numeric, p_operation_id uuid,
  p_ishonch text default 'kuzatilgan'
) returns jsonb
language plpgsql security definer set search_path to ''
as $function$
declare
  v_nds text := coalesce(nullif(pg_catalog.btrim(p_nds_holati), ''), 'nomalum');
  v_sana date := coalesce(p_sana, (pg_catalog.now() at time zone 'Asia/Tashkent')::date);
  v_res jsonb; v_k jsonb; v_hid bigint; v_xom numeric;
begin
  -- ishonch: faqat 'kuzatilgan' (kuzatilgan qiymat) yoki 'taxminiy' (QQS siz qiymat HISOBLANGAN — kuzatilmagan). 'tasdiqlangan' bu yerdan berilmaydi (hujjat + inson kerak).
  if v_nds not in ('nds_siz', 'nds_bilan', 'nomalum') or coalesce(p_ishonch, 'kuzatilgan') not in ('kuzatilgan', 'taxminiy') then
    return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT');
  end if;
  if p_narx is not null then
    if p_narx <= 0 or p_narx > 1000000000000 then return pg_catalog.jsonb_build_object('ok', false, 'code', 'INVALID_INPUT'); end if;
    if v_nds = 'nds_bilan' then
      -- QQS siz narxni chaqiruvchi beradi; bu yerda QQS HISOBLANMAYDI (F1 NARX_XOM_REQUIRED bilan bir xil qoida; prixod yozilmasdan oldin rad).
      if p_narx_xom is null or p_narx_xom < p_narx or p_narx_xom > 1000000000000 then
        return pg_catalog.jsonb_build_object('ok', false, 'code', 'NARX_XOM_REQUIRED');
      end if;
      v_xom := p_narx_xom;
    end if;
  end if;

  v_res := public.t2_ombor_yozuv_v2(p_actor_id, p_kompaniya_id, p_sklad_id, 'prixod', p_nomi, p_birligi, p_miqdor, v_sana,
    p_postavshik, p_tur, p_izoh, p_sf, null, null, p_operation_id, false,
    case when v_nds = 'nomalum' then null else p_narx end);   -- QQS holati noma'lum bo'lsa harakat.narx NULL (QQS siz deb da'vo qilinmaydi)
  if coalesce((v_res ->> 'ok')::boolean, false) is not true or p_narx is null then
    return v_res || pg_catalog.jsonb_build_object('kuzatuv', null);
  end if;

  v_hid := (v_res ->> 'harakat_id')::bigint;
  begin
    v_k := public.t2_narx_kuzatuv_yoz_v1(p_kompaniya_id, p_actor_id,
      pg_catalog.md5('narx_kuzatuv_prixod:' || p_operation_id::text)::uuid,
      null, p_nomi, p_birligi, 'МАТ', null, v_sana, p_narx, v_nds, v_xom, 'prixod', v_hid,
      pg_catalog.jsonb_build_object('sklad_id', p_sklad_id, 'postavshik', nullif(pg_catalog.btrim(coalesce(p_postavshik, '')), '')),
      coalesce(p_ishonch, 'kuzatilgan'), null);
  exception when others then
    v_k := pg_catalog.jsonb_build_object('ok', false, 'code', 'KUZATUV_XATO');   -- savepoint: faqat kuzatuv qaytadi, prixod saqlanadi
  end;
  return v_res || pg_catalog.jsonb_build_object('kuzatuv', pg_catalog.jsonb_build_object(
    'ok', coalesce((v_k ->> 'ok')::boolean, false), 'id', v_k -> 'id', 'takror', v_k -> 'takror', 'code', v_k -> 'code'));
end $function$;

revoke all on function public.t2_ombor_prixod_v3(bigint, bigint, bigint, text, text, numeric, date, text, text, text, text, numeric, text, numeric, uuid, text) from public, anon, authenticated;
grant execute on function public.t2_ombor_prixod_v3(bigint, bigint, bigint, text, text, numeric, date, text, text, text, text, numeric, text, numeric, uuid, text) to service_role;

comment on function public.t2_ombor_prixod_v3(bigint, bigint, bigint, text, text, numeric, date, text, text, text, text, numeric, text, numeric, uuid, text) is
  'Prixod + (ixtiyoriy narx bo''lsa) t2_narx_kuzatuv (manba_tur=prixod) bitta tranzaksiyada. QQS hisoblanmaydi; narxsiz prixod kuzatuv yozmaydi. versiya: texnik';
