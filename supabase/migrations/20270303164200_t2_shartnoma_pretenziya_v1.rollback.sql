-- Rollback 20270303164200: funksiyalar o'chadi, t2_hujjat_eslatma_v1 20261127000000 holatiga qaytadi; jadvallar FAQAT bo'sh bo'lsa.
do $$ begin
  if to_regclass('public.t2_shartnoma_pretenziya') is not null and exists (select 1 from public.t2_shartnoma_pretenziya) then
    raise exception 'ROLLBACK_TOXTADI: t2_shartnoma_pretenziya da yozuv bor (pretenziyalar, dalillar va tarix yo''qoladi) - avval egasi bilan kelishing';
  end if;
end $$;
create or replace function public.t2_hujjat_eslatma_v1(p_kun_oldin integer default 2)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_oldin integer := least(greatest(coalesce(p_kun_oldin, 2), 0), 14); v_n integer := 0; v_mavzu text;
begin
  -- Xat: javob muddati (qabul qiluvchi javob berishi kerak).
  for r in select x.id, x.kompaniya_id, x.qabul_kompaniya_id, x.obyekt_id, x.javob_muddati from public.t2_xat x
            where x.javob_muddati is not null and x.holat <> 'javob_berildi' and x.javob_muddati <= current_date + v_oldin and x.javob_muddati >= current_date - 30 loop
    v_mavzu := case when r.javob_muddati < current_date then 'hujjat.muddat_otdi' else 'hujjat.muddat_yaqin' end;
    perform public.t2_outbox_yoz(r.kompaniya_id, v_mavzu, 't2_xat', r.id, jsonb_build_object('xat_id', r.id, 'muddat', r.javob_muddati), null,
      md5('xat:' || r.id || ':' || v_mavzu || ':' || current_date)::uuid, r.obyekt_id, null,
      case when r.javob_muddati < current_date then array[r.qabul_kompaniya_id, r.kompaniya_id] else array[r.qabul_kompaniya_id] end, '{}'::bigint[]);
    v_n := v_n + 1;
  end loop;
  -- Murojaat (predpisaniya / talabnoma / remark …): ijrochi muddatini bajarishi kerak.
  for r in select m.id, m.beruvchi_kompaniya_id, m.ijrochi_kompaniya_id, m.obyekt_id, m.muddat from public.t2_tomon_murojaat m
            where m.muddat is not null and m.holat = 'ochiq' and m.muddat <= current_date + v_oldin and m.muddat >= current_date - 30 loop
    v_mavzu := case when r.muddat < current_date then 'hujjat.muddat_otdi' else 'hujjat.muddat_yaqin' end;
    perform public.t2_outbox_yoz(r.beruvchi_kompaniya_id, v_mavzu, 't2_tomon_murojaat', r.id, jsonb_build_object('murojaat_id', r.id, 'muddat', r.muddat), null,
      md5('mur:' || r.id || ':' || v_mavzu || ':' || current_date)::uuid, r.obyekt_id, null,
      case when r.muddat < current_date then array[r.ijrochi_kompaniya_id, r.beruvchi_kompaniya_id] else array[r.ijrochi_kompaniya_id] end, '{}'::bigint[]);
    v_n := v_n + 1;
  end loop;
  -- Tasdiq zanjiri: navbatdagi qadam muddati.
  for r in select z.id, z.kompaniya_id, z.obyekt_id, s.kompaniya_id as qk, s.muddat from public.t2_hujjat_zanjir z
             join public.t2_hujjat_zanjir_qadam s on s.zanjir_id = z.id and s.holat = 'navbat'
            where z.holat = 'jarayonda' and s.muddat is not null and s.muddat <= current_date + v_oldin and s.muddat >= current_date - 30 loop
    v_mavzu := case when r.muddat < current_date then 'hujjat.muddat_otdi' else 'hujjat.muddat_yaqin' end;
    perform public.t2_outbox_yoz(r.kompaniya_id, v_mavzu, 't2_hujjat_zanjir', r.id, jsonb_build_object('zanjir_id', r.id, 'muddat', r.muddat), null,
      md5('zan:' || r.id || ':' || v_mavzu || ':' || current_date)::uuid, r.obyekt_id, null,
      case when r.muddat < current_date then array[r.qk, r.kompaniya_id] else array[r.qk] end, '{}'::bigint[]);
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'hodisa', v_n);
end $$;
drop function if exists public.t2_shartnoma_pretenziya_manba_v1(bigint, bigint, bigint, bigint);
drop function if exists public.t2_shartnoma_pretenziya_ol_v1(bigint, bigint, bigint);
drop function if exists public.t2_shartnoma_pretenziya_royxat_v1(bigint, bigint, bigint);
drop function if exists public.t2_shartnoma_pretenziya_dalil_v1(bigint, bigint, bigint, jsonb, bigint[], text, uuid);
drop function if exists public.t2_shartnoma_pretenziya_summa_v1(bigint, bigint, bigint, text, numeric, text, text, text, integer, uuid);
drop function if exists public.t2_shartnoma_pretenziya_holat_v1(bigint, bigint, bigint, text, jsonb, text, integer, uuid);
drop function if exists public.t2_shartnoma_pretenziya_saqla_v1(bigint, bigint, bigint, bigint, jsonb, jsonb, text, integer, uuid);
drop function if exists public._t2_shartnoma_pretenziya_eslatma(integer);
drop function if exists public._t2_shartnoma_pretenziya_dalil_malumot(bigint, bigint, text, bigint);
drop function if exists public._t2_shartnoma_pretenziya_dalil_xato(bigint, bigint, bigint, bigint, text, bigint);
drop function if exists public._t2_shartnoma_pretenziya_dalil_obyekt(text, bigint);
drop function if exists public._t2_shartnoma_pretenziya_obyektlar(bigint);
drop function if exists public._t2_shartnoma_pretenziya_takror(uuid, bigint, bigint, text, jsonb);
drop function if exists public._t2_shartnoma_pretenziya_oqiy(bigint, bigint);
drop function if exists public._t2_shartnoma_pretenziya_yozadi(bigint, bigint);
do $$ begin if to_regclass('public.t2_arxiv_siyosat') is not null then delete from public.t2_arxiv_siyosat where jadval = 't2_shartnoma_pretenziya_tarix'; end if; end $$;
drop table if exists public.t2_shartnoma_pretenziya_tarix;
drop table if exists public.t2_shartnoma_pretenziya_dalil;
drop table if exists public.t2_shartnoma_pretenziya;
