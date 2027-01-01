-- Rollback 20270305100000: shartnoma nuqsoni funksiyalari o'chadi, kunlik eslatma 20270212004985 holatiga aynan qaytadi, t2_bitim_nuqson ustunlari avvalgidek.
-- FAQAT shartnoma nuqsoni yozilmagan bo'lsa: bitim nuqsonlariga tegilmaydi.
do $$ begin
  if exists (select 1 from public.t2_bitim_nuqson where shartnoma_id is not null) then
    raise exception 'ROLLBACK_TOXTADI: t2_bitim_nuqson da shartnoma nuqsonlari bor (kafolat davri yozuvlari yo''qoladi) - avval egasi bilan kelishing';
  end if;
end $$;
create or replace function public.t2_bitim_eslatma_v1(p_kun_oldin integer default 30) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare r record; v_oldin integer := least(greatest(coalesce(p_kun_oldin, 30), 1), 90); v_n integer := 0; v_chelak integer; v_hafta text := to_char(current_date, 'IYYY-IW');
begin
  for r in select k.id, k.kompaniya_id, k.obyekt_id, k.turi, k.muddat_tugash from public.t2_bitim_kafolat k
            where k.holat = 'faol' and k.muddat_tugash <= current_date + v_oldin and k.muddat_tugash >= current_date - 30 loop
    if r.muddat_tugash < current_date then
      perform public.t2_outbox_yoz(r.kompaniya_id, 'kafolat.muddat_otdi', 't2_bitim_kafolat', r.id, jsonb_build_object('kafolat_id', r.id, 'turi', r.turi, 'muddat', r.muddat_tugash),
        null, md5('kaf:' || r.id || ':otdi')::uuid, r.obyekt_id, null, array[r.kompaniya_id], '{}'::bigint[]);
    else
      v_chelak := case when r.muddat_tugash - current_date <= 1 then 1 when r.muddat_tugash - current_date <= 7 then 7 when r.muddat_tugash - current_date <= 14 then 14 else 30 end;
      perform public.t2_outbox_yoz(r.kompaniya_id, 'kafolat.muddat_yaqin', 't2_bitim_kafolat', r.id, jsonb_build_object('kafolat_id', r.id, 'turi', r.turi, 'muddat', r.muddat_tugash),
        null, md5('kaf:' || r.id || ':yaqin:' || v_chelak)::uuid, r.obyekt_id, null, array[r.kompaniya_id], '{}'::bigint[]);
    end if;
    v_n := v_n + 1;
  end loop;
  -- Nuqson muddati: ochiq/jarayondagi nuqson muddatiga 3 kun qolgan yoki o'tgan; mas'ul va bildirgan tomon xabardor.
  for r in select n.id, n.bitim_id, n.muddat, n.holat from public.t2_bitim_nuqson n
            where n.holat in ('ochiq', 'jarayonda') and n.muddat <= current_date + 3 and n.muddat >= current_date - 90 loop
    perform public._t2_bitim_topshirish_xabar_v1(r.bitim_id, case when r.muddat < current_date then 'nuqson.muddat_otdi' else 'nuqson.muddat_yaqin' end, 't2_bitim_nuqson', r.id,
      jsonb_build_object('nuqson_id', r.id, 'muddat', r.muddat), null,
      md5('nuq:' || r.id || ':' || case when r.muddat < current_date then 'otdi:' || v_hafta else 'yaqin' end)::uuid);
    v_n := v_n + 1;
  end loop;
  return jsonb_build_object('ok', true, 'hodisa', v_n);
end $$;
comment on function public.t2_bitim_eslatma_v1(integer) is 'versiya: texnik. UK ga topshirish, nuqson va kafolat/sug''urta reestri (T2-BITIM-KAFOLAT-TOPSHIRISH-V1); smeta qatorlariga tegmaydi.';
drop function if exists public.t2_bitim_nuqson_shartnoma_obyekt_v1(bigint,bigint,bigint,integer);
drop function if exists public.t2_bitim_nuqson_shartnoma_holat_v1(bigint,bigint,bigint);
drop function if exists public.t2_bitim_nuqson_shartnoma_otish_v1(bigint,bigint,bigint,text,text,text,integer,uuid);
drop function if exists public.t2_bitim_nuqson_shartnoma_yoz_v1(bigint,bigint,bigint,bigint,text,text,text,date,date,text,text,uuid);
drop function if exists public._t2_bitim_nuqson_shartnoma_xabar_v1(public.t2_bitim_nuqson,text,bigint,uuid);
drop function if exists public._t2_bitim_nuqson_shartnoma_boshqalar_v1(bigint,bigint,bigint);
drop function if exists public._t2_bitim_nuqson_shartnoma_json_v1(public.t2_bitim_nuqson);
drop function if exists public._t2_shartnoma_kafolat_v1(bigint,bigint);
drop function if exists public._t2_bitim_nuqson_shartnoma_yoza_v1(bigint,bigint);
drop index if exists public.t2_bitim_nuqson_shartnoma_op_uidx;
drop index if exists public.t2_bitim_nuqson_shartnoma_idx;
alter table public.t2_bitim_nuqson drop constraint if exists t2_bitim_nuqson_asos_ck;
alter table public.t2_bitim_nuqson drop constraint if exists t2_bitim_nuqson_egasi_ck;
alter table public.t2_bitim_nuqson drop column if exists tuzatdi_actor_id, drop column if exists yopish_ref, drop column if exists asos_ref, drop column if exists aniqlangan_sana,
  drop column if exists obyekt_id, drop column if exists shartnoma_id, drop column if exists kompaniya_id;
alter table public.t2_bitim_nuqson alter column topshirish_id set not null;
alter table public.t2_bitim_nuqson alter column bitim_id set not null;
