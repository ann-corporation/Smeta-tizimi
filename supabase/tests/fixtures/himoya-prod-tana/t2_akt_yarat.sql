-- PROD surati (pg_get_functiondef, 22.12, faqat o'qish) — t2_akt_yarat. Faqat pglite testi uchun (himoya-tuzatish-pglite.mjs); migratsiya emas.
CREATE OR REPLACE FUNCTION public.t2_akt_yarat(p_obyekt_id bigint, p_tur text, p_oy date, p_qatorlar jsonb, p_raqam text DEFAULT NULL::text, p_operation_id uuid DEFAULT NULL::uuid, p_manba text DEFAULT 'frontend'::text, p_kim text DEFAULT NULL::text, p_majburiy boolean DEFAULT false)
 RETURNS jsonb
 LANGUAGE plpgsql
 SET search_path TO 'public', 'pg_temp'
AS $function$
declare
  v_akt_id bigint; v_bor bigint; v_komp bigint;
  v_jami numeric; v_soni int; v_narxsiz int; v_buzilish jsonb;
  v_ogoh_soni int := 0; v_izoh text; v_rev bigint; v_actor bigint;
begin
  if p_operation_id is not null then
    -- Bir xil operation_id bir vaqtda ikki marta kelsa ketma-ket bajariladi: ikkinchisi birinchisi commit qilgandan
    -- keyin pastdagi tekshiruvda uni ko'radi (takror), unique_violation olmaydi.
    perform pg_advisory_xact_lock(hashtextextended('t2_akt_yarat:' || p_operation_id::text, 0));
    select id into v_bor from t2_akt where operation_id = p_operation_id;
    if found then
      return jsonb_build_object('ok',true,'takror',true,'akt_id',v_bor,
        'izoh','Bu operatsiya allaqachon bajarilgan — yangi hujjat yaratilmadi.');
    end if;
  end if;
  if p_tur not in ('fakt','f2') then
    return jsonb_build_object('ok',false,'sabab','tur',
      'xabar','tur faqat «fakt» yoki «f2» bo''ladi, berilgani: '||coalesce(p_tur,'(bo''sh)'));
  end if;
  if p_oy is null then
    return jsonb_build_object('ok',false,'sabab','oy','xabar','Oy ko''rsatilmagan');
  end if;
  if p_qatorlar is null or jsonb_array_length(p_qatorlar)=0 then
    return jsonb_build_object('ok',false,'sabab','bosh','xabar','Hujjatda bironta qator yo''q');
  end if;
  select kompaniya_id into v_komp from t2_obyekt where id=p_obyekt_id;
  if not found then
    return jsonb_build_object('ok',false,'sabab','obyekt','xabar','Obyekt topilmadi: '||p_obyekt_id);
  end if;

  v_actor := (regexp_match(coalesce(p_kim,''), '^actor:(\d+)$'))[1]::bigint;
  perform public.t2_smeta_baseline_kafolat_v1(p_obyekt_id, v_actor);
  select id into v_rev from public.t2_smeta_revision where obyekt_id = p_obyekt_id order by seq desc limit 1;

  drop table if exists _kir;
  create temp table _kir on commit drop as
  select (x->>'qator_id')::bigint qator_id, t2_son(x->>'hajm') hajm,
         case when x ? 'narx' then t2_son(x->>'narx') end narx_kir,
         coalesce((x->>'narx_yoq')::boolean, false) narx_yoq,
         nullif(btrim(coalesce(x->>'narx_manba','')),'') narx_manba_kir,
         case when x ? 'actual_narx' then t2_son(x->>'actual_narx') end actual_kir,
         nullif(x->>'narx_manba_id','')::bigint narx_manba_id_kir,
         nullif(btrim(coalesce(x->>'narx_izoh','')),'') narx_izoh_kir,
         nullif(btrim(coalesce(x->>'izoh','')),'') izoh,
         -- T2-FAKT-F2-RS-001: «Fakt = F2» qatorma-qator nusxa — manba F2 akt qatori va uning aynan summasi
         -- (faqat t2_fakt_yoz_v2 manbadan to'ldiradi; boshqa chaqiruvchilar bu kalitlarni yubormaydi).
         nullif(x->>'manba_akt_qator_id','')::bigint manba_akt_qator_id_kir,
         case when x ? 'summa_aynan' then t2_son(x->>'summa_aynan') end summa_aynan_kir
  from jsonb_array_elements(p_qatorlar) x;

  if exists (select 1 from _kir k left join t2_qator q
             on q.id=k.qator_id and q.obyekt_id=p_obyekt_id where q.id is null) then
    return jsonb_build_object('ok',false,'sabab','qator',
      'xabar','Ba''zi qatorlar bu obyektga tegishli emas',
      'qatorlar',(select jsonb_agg(k.qator_id) from _kir k left join t2_qator q
                  on q.id=k.qator_id and q.obyekt_id=p_obyekt_id where q.id is null));
  end if;
  if exists (select 1 from _kir where hajm is null) then
    return jsonb_build_object('ok',false,'sabab','hajm',
      'xabar','Ba''zi qatorlarda hajm son emas',
      'qatorlar',(select jsonb_agg(qator_id) from _kir where hajm is null));
  end if;

  select jsonb_agg(jsonb_build_object('qator_id',t.qator_id,'nom',t.nom,
           'bor',t.bor,'qoshilmoqda',t.qosh,'chegara',t.chegara))
    into v_buzilish
  from (select k.qator_id, h.nom,
               case when p_tur='fakt' then h.fakt_hajm else h.f2_hajm end bor,
               k.hajm qosh,
               case when p_tur='fakt' then h.smeta_hajm else h.fakt_hajm end chegara
        from _kir k join t2_qator_holat h on h.id=k.qator_id and h.obyekt_id=p_obyekt_id) t
  where t.chegara is not null
    and (abs(t.bor+t.qosh) > abs(t.chegara)+0.000001 or (t.bor+t.qosh)*t.chegara < 0);

  v_ogoh_soni := coalesce(jsonb_array_length(v_buzilish), 0);

  begin
    insert into t2_akt (obyekt_id,kompaniya_id,tur,raqam,oy,holat,operation_id,manba,kim,revision_id)
    values (p_obyekt_id,v_komp,p_tur,p_raqam,date_trunc('month',p_oy)::date,
            'qoralama',p_operation_id,p_manba,p_kim,v_rev)
    returning id into v_akt_id;
  exception when unique_violation then
    -- Zaxira: agar poyga baribir bo'lsa va to'qnashuv operation_id bo'yicha bo'lsa — saqlangan natijani qaytaramiz.
    if p_operation_id is not null then
      select id into v_bor from t2_akt where operation_id = p_operation_id;
      if found then
        return jsonb_build_object('ok',true,'takror',true,'akt_id',v_bor,
          'izoh','Bu operatsiya allaqachon bajarilgan — yangi hujjat yaratilmadi.');
      end if;
    end if;
    raise;
  end;

  insert into t2_akt_qator (akt_id,qator_id,obyekt_id,kompaniya_id,hajm,narx,izoh,
                            baseline_narx,baseline_summa,actual_narx,narx_manba,narx_manba_id,narx_izoh,revision_id,
                            manba_akt_qator_id,certified_amount)
  select v_akt_id,k.qator_id,p_obyekt_id,v_komp,k.hajm,
         case when k.narx_yoq then null else coalesce(k.narx_kir,q.narx) end,
         k.izoh,
         q.narx,
         case when k.hajm is not null and q.narx is not null then k.hajm * q.narx end,
         k.actual_kir,
         coalesce(k.narx_manba_kir,
                  case when k.actual_kir is not null then 'qol_nomalum'
                       when k.narx_yoq then 'smeta'
                       when k.narx_kir is not null and q.narx is not null and k.narx_kir <> q.narx then 'qol_nomalum'
                       else 'smeta' end),
         k.narx_manba_id_kir,
         k.narx_izoh_kir,
         v_rev,
         k.manba_akt_qator_id_kir,
         case when k.manba_akt_qator_id_kir is not null then k.summa_aynan_kir end
  from _kir k join t2_qator q on q.id=k.qator_id;

  select count(*),count(*) filter (where summa is null),sum(summa)
    into v_soni,v_narxsiz,v_jami from t2_akt_qator where akt_id=v_akt_id;
  update t2_akt set hujjat_jami=v_jami where id=v_akt_id;

  if v_ogoh_soni > 0 then
    v_izoh := v_ogoh_soni || ' qatorda ' ||
              case when p_tur='fakt' then 'FAKT smetadan' else 'Ф2 FAKTdan' end ||
              ' oshadi — tekshiring';
    update t2_akt set izoh = coalesce(izoh||' | ','') || v_izoh where id = v_akt_id;
  end if;

  return jsonb_build_object('ok',true,'takror',false,'akt_id',v_akt_id,'tur',p_tur,
    'holat','qoralama','oy',to_char(date_trunc('month',p_oy),'YYYY-MM'),'revision_id',v_rev,
    'qator_soni',v_soni,'narxsiz',v_narxsiz,'jami',v_jami,
    'toliq',(v_narxsiz=0),
    'ogohlantirish',v_buzilish,
    'ogohlantirish_soni',v_ogoh_soni,
    'izoh', trim(both ' |' from
      case when v_narxsiz>0 then v_narxsiz||' qatorda narx yo''q — JAMI TO''LIQ EMAS.' else '' end
      || case when v_ogoh_soni>0 then ' | '||v_izoh else '' end
      || case when v_narxsiz=0 and v_ogoh_soni=0 then 'Barcha qator narxlangan, ogohlantirish yo''q.' else '' end));
end $function$;
