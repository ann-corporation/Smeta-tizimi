-- T2-TOMON-QIDIR-HAMKOR-V1 (egasi 08.12, tartib 2: «Tomonlar katalogi + hamkor ulash»; Fable §3.5; PR #943 Telegramsimon maxfiylik qoidalari).
-- QO'LLANMAYDI (egasi tasdiqlaydi). Jadval YO'Q — faqat 4 funksiya; ma'lumot nusxalanmaydi.
--
--  1) t2_tomon_qidir_v1 — yagona TARMOQ qidiruvi, #943 qoidasi bilan:
--       ODAM: GLOBAL — faqat aniq @username yoki telefon (telefon_topish ruxsat bersa); ISM bilan — FAQAT mening kontaktlarim, hamkasblarim
--             (umumiy kompaniya/obyekt) va chatlarimdagi odamlar. Hammasi MAVJUD t2_suhbat_odam_qidir_v1 (bitta manba) orqali: qoida qayta yozilmadi.
--       TASHKILOT: nomi (>=3 belgi) yoki STIR (9 raqam, aniq) — faqat OCHIQ profildagi tashkilotlar (t2_tomon_ochiq_profil_v; egasi roziligi).
--       Natijada telefon/email/STIR/rekvizit YO'Q. Har natijaga ulanish holati (aloqa_holat) qo'shiladi.
--  2) t2_tomon_hamkor_surash_v1 — hamkor bo'lish SO'ROVI (turi='kontakt', handshake). Mavjud t2_tomon_taklif_v1 dan farqi: odam @username/telefon bilan
--       topilgan bo'lsa (profili katalogda YOPIQ bo'lsa ham) so'rov yuborish mumkin, lekin FAQAT uning «kim menga yoza oladi» sozlamasi (t2_suhbat_qoida_v1 'yozish')
--       va blok qoidasi ruxsat bersa. Tashkilotga — faqat ochiq profilga. Javob (qabul/rad) — mavjud t2_tomon_javob_v1: qabul bo'lsa ikkala tomonning
--       «Hamkorlarim» ro'yxatida (t2_tomon_hamkorlar_v1) ko'rinadi. Spam: kuniga 50, rad etilganga 30 kun, qarshi tomonning kutayotgan so'rovi bo'lsa — QARSHI_TAKLIF_BOR.
--  3) _t2_tomon_hamkor_holat_v1 — ikki ish joyi orasidagi kontakt aloqasi holati (yordamchi).
-- Ruxsat bazada: _t2_tomon_azo (a'zolik + rol). Idempotentlik: operation_id (taklif_kompaniya_id bilan unikal). Pul arifmetikasi YO'Q.
-- Faqat service_role (shlyuz /api/tomon). t2_qator o'quvchisi YO'Q (versiya: texnik). BEGIN/COMMIT yo'q.
set local statement_timeout = '120s';

-- Ikki ish joyi orasidagi kontakt aloqasi: faol | men_taklif | qarshi_taklif | rad (so'nggi 30 kunda) | null.
create or replace function public._t2_tomon_hamkor_holat_v1(p_men bigint, p_qarshi bigint)
returns jsonb language sql stable security definer set search_path = public, pg_temp as $f$
  select coalesce((
    select jsonb_build_object('holat',
             case when a.holat = 'faol' then 'faol'
                  when a.holat = 'taklif' and a.taklif_kompaniya_id = p_men then 'men_taklif'
                  when a.holat = 'taklif' then 'qarshi_taklif'
                  else 'rad' end, 'aloqa_id', a.id)
      from public.t2_tomon_aloqa a
     where lower(a.turi) = 'kontakt'
       and a.taklif_kompaniya_id in (p_men, p_qarshi) and a.qabul_kompaniya_id in (p_men, p_qarshi)
       and a.taklif_kompaniya_id <> a.qabul_kompaniya_id
       and (a.holat in ('faol', 'taklif') or (a.holat = 'rad' and a.javob_vaqti > now() - interval '30 days' and a.taklif_kompaniya_id = p_men))
     order by (a.holat = 'faol') desc, (a.holat = 'taklif') desc, a.id desc limit 1),
    '{"holat":null,"aloqa_id":null}'::jsonb)
$f$;

create or replace function public.t2_tomon_qidir_v1(p_actor_id bigint, p_kompaniya_id bigint, p_soz text, p_limit integer default 20, p_chat_idlar bigint[] default '{}')
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare v_q text := btrim(coalesce(p_soz, '')); v_lim integer := least(greatest(coalesce(p_limit, 20), 1), 20);
        v_odam jsonb; v_tash jsonb := '[]'::jsonb; v_pref text; v_stir text;
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'korish');
  if length(replace(v_q, '@', '')) < 3 or length(v_q) > 64 then return jsonb_build_object('ok', false, 'code', 'SOZ_QISQA'); end if;
  -- ODAM: #943 qoidasi (global = faqat @username/telefon; ism = faqat kontakt/hamkasb/chat) — MAVJUD funksiya, qoida takrorlanmaydi.
  v_odam := public.t2_suhbat_odam_qidir_v1(p_actor_id, v_q, v_lim, coalesce(p_chat_idlar, '{}'));
  if coalesce((v_odam ->> 'ok')::boolean, false) is not true then return v_odam; end if;
  -- TASHKILOT: nomi yoki STIR; faqat ochiq profil. «@» bilan boshlangan so'z — odam qidiruvi.
  if position('@' in v_q) <> 1 then
    v_stir := case when v_q ~ '^[0-9]{9}$' then v_q end;
    v_pref := lower(replace(replace(replace(v_q, '\', '\\'), '%', '\%'), '_', '\_'));
    select coalesce(jsonb_agg(jsonb_build_object(
             'tur', 'tashkilot', 'kompaniya_id', x.kompaniya_id, 'nom', x.nom, 'stir_holat', x.stir_holat,
             'yonalishlar', to_jsonb(x.yonalishlar), 'hudud', x.hudud,
             'aloqa_holat', public._t2_tomon_hamkor_holat_v1(p_kompaniya_id, x.kompaniya_id) -> 'holat',
             'aloqa_id', public._t2_tomon_hamkor_holat_v1(p_kompaniya_id, x.kompaniya_id) -> 'aloqa_id') order by x.nom, x.kompaniya_id), '[]'::jsonb)
      into v_tash
      from (select p.kompaniya_id, p.nom, p.stir_holat, p.yonalishlar, p.hudud
              from public.t2_tomon_ochiq_profil_v p
             where p.tur = 'tashkilot' and p.kompaniya_id <> p_kompaniya_id
               and not exists (select 1 from public.t2_azolik a where a.foydalanuvchi_id = p_actor_id and a.kompaniya_id = p.kompaniya_id and a.holat = 'faol')
               and ((v_stir is not null and exists (select 1 from public.t2_kompaniya k where k.id = p.kompaniya_id and k.inn = v_stir))
                    or (length(v_q) >= 3 and lower(p.nom) like '%' || v_pref || '%' escape '\'))
             order by p.nom, p.kompaniya_id limit v_lim) x;
  end if;
  return jsonb_build_object('ok', true,
    'odamlar', coalesce((
      select jsonb_agg(jsonb_build_object(
               'tur', 'shaxs', 'id', (e ->> 'id')::bigint, 'ism', e ->> 'ism', 'username', e ->> 'username', 'avatar_rang', e ->> 'avatar_rang',
               'umumiy_kompaniya', coalesce((e ->> 'umumiy_kompaniya')::boolean, false), 'kompaniya_id', k.id,
               'aloqa_holat', public._t2_tomon_hamkor_holat_v1(p_kompaniya_id, k.id) -> 'holat',
               'aloqa_id', public._t2_tomon_hamkor_holat_v1(p_kompaniya_id, k.id) -> 'aloqa_id'))
        from jsonb_array_elements(v_odam -> 'royxat') e
        join public.t2_kompaniya k on k.shaxsiy_egasi_id = (e ->> 'id')::bigint and k.faol), '[]'::jsonb),
    'tashkilotlar', v_tash);
end $f$;

-- p_qidiruv_ok: shlyuz (BFF) tasdiqlaydi — chaqiruvchi shu tomonni YAQINDA qidiruvdan topgan (HMAC qidiruv belgisi, ~10 daqiqa, actor+tomonga bog'liq).
-- Odam uchun majburiy; ochiq profildagi tashkilot uchun shart emas. Ketma-ket id bilan taxmin qilish va id mavjudligini tekshirish yo'q:
-- yo'q id, belgisiz odam va yopiq profil — hammasi BIR XIL TOPILMADI.
create or replace function public.t2_tomon_hamkor_surash_v1(p_actor_id bigint, p_kompaniya_id bigint, p_qabul_kompaniya_id bigint, p_izoh text, p_operation_id uuid, p_qidiruv_ok boolean default false)
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $f$
declare k public.t2_kompaniya; v_old public.t2_tomon_aloqa; v_h jsonb; v_id bigint; v_izoh text := nullif(btrim(coalesce(p_izoh, '')), '');
begin
  perform public._t2_tomon_azo(p_actor_id, p_kompaniya_id, 'boshqarish');
  if p_operation_id is null then return jsonb_build_object('ok', false, 'code', 'OPERATION_ID_REQUIRED'); end if;
  select * into v_old from public.t2_tomon_aloqa where taklif_kompaniya_id = p_kompaniya_id and operation_id = p_operation_id;
  if found then return jsonb_build_object('ok', true, 'id', v_old.id, 'holat', v_old.holat, 'qayta', true); end if;
  if v_izoh is not null and length(v_izoh) > 1000 then return jsonb_build_object('ok', false, 'code', 'IZOH_UZUN'); end if;
  if p_qabul_kompaniya_id is null or p_qabul_kompaniya_id = p_kompaniya_id then return jsonb_build_object('ok', false, 'code', 'OZI'); end if;
  select * into k from public.t2_kompaniya where id = p_qabul_kompaniya_id and faol;
  if not found then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if k.turi = 'shaxsiy' and not coalesce(p_qidiruv_ok, false) then return jsonb_build_object('ok', false, 'code', 'TOPILMADI'); end if;
  if k.turi = 'shaxsiy' then
    -- Odam: o'zi emas, faol, blok yo'q va «kim menga yoza oladi» ruxsat beradi (Telegram: yopiq profilga ham @username bilan yozish mumkin, agar u ruxsat bersa).
    if k.shaxsiy_egasi_id is null or k.shaxsiy_egasi_id = p_actor_id or not public._t2_actor_faol_v1(k.shaxsiy_egasi_id)
       or not public._t2_suhbat_qoida_v1(k.shaxsiy_egasi_id, p_actor_id, 'yozish') then
      return jsonb_build_object('ok', false, 'code', 'TOPILMADI');   -- sababi (blok/sozlama) bildirilmaydi
    end if;
  elsif not exists (select 1 from public.t2_tomon_ochiq_profil_v p where p.kompaniya_id = k.id) then
    return jsonb_build_object('ok', false, 'code', 'TOPILMADI');   -- yopiq profil == mavjud emas (id mavjudligi sezilmaydi)
  end if;
  v_h := public._t2_tomon_hamkor_holat_v1(p_kompaniya_id, k.id);
  if v_h ->> 'holat' = 'faol' or v_h ->> 'holat' = 'men_taklif' then return jsonb_build_object('ok', false, 'code', 'ALLAQACHON', 'id', (v_h ->> 'aloqa_id')::bigint); end if;
  if v_h ->> 'holat' = 'qarshi_taklif' then return jsonb_build_object('ok', false, 'code', 'QARSHI_TAKLIF_BOR', 'id', (v_h ->> 'aloqa_id')::bigint); end if;
  -- Limit va sovish muddati ODAM (actor) bo'yicha: ish joyini almashtirib aylanib o'tib bo'lmaydi.
  if (select count(*) from public.t2_tomon_aloqa a where a.taklif_actor_id = p_actor_id and lower(a.turi) = 'kontakt' and a.taklif_vaqti > now() - interval '1 day') >= 50 then
    return jsonb_build_object('ok', false, 'code', 'LIMIT_KUN');
  end if;
  if v_h ->> 'holat' = 'rad'
     or exists (select 1 from public.t2_tomon_aloqa a where a.taklif_actor_id = p_actor_id and a.qabul_kompaniya_id = k.id and lower(a.turi) = 'kontakt'
                   and a.holat = 'rad' and a.javob_vaqti > now() - interval '30 days') then
    return jsonb_build_object('ok', false, 'code', 'RAD_30_KUN');
  end if;
  insert into public.t2_tomon_aloqa (taklif_kompaniya_id, qabul_kompaniya_id, taklif_rol, qabul_rol, turi, holat, taklif_actor_id, izoh, operation_id)
  values (p_kompaniya_id, k.id, 'kontakt', 'kontakt', 'kontakt', 'taklif', p_actor_id, v_izoh, p_operation_id)
  returning id into v_id;
  perform public._t2_tomon_hodisa_yoz(v_id, null, p_kompaniya_id, p_actor_id, 'taklif', v_izoh, jsonb_build_object('qabul_kompaniya_id', k.id, 'manba', 'tarmoq_qidiruv'));
  return jsonb_build_object('ok', true, 'id', v_id, 'holat', 'taklif');
end $f$;

comment on function public._t2_tomon_hamkor_holat_v1(bigint,bigint) is
  'versiya: texnik. Ikki ish joyi orasidagi kontakt aloqasi holati (faol | men_taklif | qarshi_taklif | rad).';
comment on function public.t2_tomon_qidir_v1(bigint,bigint,text,integer,bigint[]) is
  'versiya: texnik. Tarmoq qidiruvi: odam — #943 qoidasi (global faqat @username/telefon; ism faqat kontakt/hamkasb/chat), tashkilot — nom yoki STIR (faqat ochiq profil). Telefon/email/STIR qaytmaydi.';
comment on function public.t2_tomon_hamkor_surash_v1(bigint,bigint,bigint,text,uuid,boolean) is
  'versiya: texnik. Hamkor bo''lish so''rovi (kontakt handshake): odamga — yozish sozlamasi/blok hurmat; tashkilotga — faqat ochiq profil; kuniga 50, rad 30 kun. Javob — t2_tomon_javob_v1.';

do $$ declare f text; begin
  foreach f in array array[
    'public._t2_tomon_hamkor_holat_v1(bigint,bigint)',
    'public.t2_tomon_qidir_v1(bigint,bigint,text,integer,bigint[])',
    'public.t2_tomon_hamkor_surash_v1(bigint,bigint,bigint,text,uuid,boolean)']
  loop
    execute format('revoke all on function %s from public, anon, authenticated', f);
    execute format('grant execute on function %s to service_role', f);
  end loop;
end $$;
