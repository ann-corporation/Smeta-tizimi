-- PROD surati (pg_get_functiondef, 22.12, faqat o'qish) — t2_fakt_yoz. Faqat pglite testi uchun (himoya-tuzatish-pglite.mjs); migratsiya emas.
CREATE OR REPLACE FUNCTION public.t2_fakt_yoz(p_obyekt_id bigint, p_sana date, p_qatorlar jsonb, p_kim text DEFAULT NULL::text, p_operation_id uuid DEFAULT NULL::uuid, p_izoh text DEFAULT NULL::text, p_raqam text DEFAULT NULL::text)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare v_r jsonb; v_akt bigint; v_raqam text; v_n int; v_extra jsonb; v_qat jsonb := p_qatorlar; v_minus int := 0;
begin
  if p_sana is null then
    return jsonb_build_object('ok',false,'xabar','Sana ko''rsatilmagan');
  end if;

  /* MINUS juft: asos qatorga fakt yozilsa, uning «normaga keltirish» (hajm<0) jufti shu aktga ulush bo'yicha qo'shiladi. */
  v_extra := public._t2_fakt_minus_ergash_v1(p_obyekt_id, p_qatorlar);
  if jsonb_array_length(v_extra) > 0 then
    v_qat := p_qatorlar || v_extra;
    v_minus := jsonb_array_length(v_extra);
  end if;

  /* Raqam berilmasa — sanaga bog'langan tartib raqami yasaymiz.
     Bir kunda bir necha kiritish bo'lishi mumkin (ertalab/kechqurun). */
  if coalesce(btrim(p_raqam),'') <> '' then
    v_raqam := btrim(p_raqam);
  else
    select count(*) + 1 into v_n
    from t2_akt
    where obyekt_id = p_obyekt_id and tur = 'fakt' and sana = p_sana;
    v_raqam := 'F' || to_char(p_sana,'YYYYMMDD') || '-' || lpad(v_n::text, 2, '0');
  end if;

  v_r := t2_akt_yarat(
           p_obyekt_id, 'fakt', date_trunc('month', p_sana)::date, v_qat,
           v_raqam, p_operation_id, 'fakt_kiritish', p_kim);

  if coalesce((v_r->>'ok')::boolean, false) and not coalesce((v_r->>'takror')::boolean,false) then
    v_akt := (v_r->>'akt_id')::bigint;
    update t2_akt
       set sana = p_sana,
           izoh = trim(both ' |' from coalesce(izoh,'') ||
                       case when p_izoh is not null then ' | '||p_izoh else '' end ||
                       case when v_minus > 0 then ' | minus juft: '||v_minus||' qator' else '' end)
     where id = v_akt;
    v_r := v_r || jsonb_build_object('sana', p_sana, 'raqam', v_raqam, 'minus_juft_soni', v_minus);
  end if;

  return v_r;
end $function$;
