-- Rollback: 20270220110000_t2_haydovchi_yuk_topish_v1. Yangi funksiyalar olinadi, uch eski funksiya avvalgi tanasiga qaytadi.
-- Ustunlar faqat bo'sh ma'lumotda xavfsiz olinadi; berilgan baholar (ball) t2_yb_baho da qoladi, sabab va bekor belgilari yo'qoladi.
drop function if exists public.t2_yb_p5_baho_ber_v1(bigint,uuid,jsonb);
drop function if exists public.t2_yb_p5_baho_ol_v1(bigint);
drop function if exists public.t2_yb_p5_baho_nazorat_v1(bigint);
drop function if exists public.t2_yb_p5_baho_bekor_v1(bigint,uuid,jsonb);
drop function if exists public.t2_yb_p5_taklif_javob_v1(bigint, uuid, jsonb);
drop function if exists public.t2_yb_p5_takliflarim_v1(bigint);
drop function if exists public.t2_yb_p5_yuk_egalari_v1(bigint, jsonb);
create or replace function public._t2_yb_baho_yoz(p_bron_id bigint, p_tomon text, p_actor bigint, p_data jsonb) returns jsonb
language plpgsql security definer set search_path = public, pg_temp as $$
declare b public.t2_yb_bron; v_ball integer := public._t2_yb_son(p_data, 'ball')::integer; v_tsh bigint;
begin
  select * into b from public.t2_yb_bron where id = p_bron_id;
  if not found then return jsonb_build_object('ok', false, 'code', 'BRON_TOPILMADI'); end if;
  if b.holat not in ('yetkazildi', 'yopildi') then return jsonb_build_object('ok', false, 'code', 'HOLAT', 'holat', b.holat); end if;
  if v_ball is null or v_ball not between 1 and 5 then return jsonb_build_object('ok', false, 'code', 'BALL_NOTOGRI'); end if;
  if exists (select 1 from public.t2_yb_baho where bron_id = b.id and kimdan_turi = p_tomon) then return jsonb_build_object('ok', false, 'code', 'BAHO_BERILGAN'); end if;
  insert into public.t2_yb_baho (bron_id, kimdan_turi, kimdan_id, ball, izoh) values (b.id, p_tomon, p_actor, v_ball, public._t2_yb_matn(p_data, 'izoh', 1000));
  if p_tomon = 'ega' then
    v_tsh := b.tashuvchi_id;
    update public.t2_yb_tashuvchi t set reyting_soni = x.soni, reyting_ortacha = round(x.ort, 2)
    from (select count(*) as soni, avg(h.ball) as ort from public.t2_yb_baho h join public.t2_yb_bron br on br.id = h.bron_id
          where br.tashuvchi_id = v_tsh and h.kimdan_turi = 'ega') x where t.id = v_tsh;
  end if;
  perform public._t2_yb_hodisa(b.yuk_id, b.id, 'baho', p_actor, jsonb_build_object('tomon', p_tomon, 'ball', v_ball));
  return jsonb_build_object('ok', true, 'bron_id', b.id);
end $$;

create or replace function public.t2_yb_muddat_v1()
returns jsonb language plpgsql security definer set search_path = public, pg_temp as $$
declare v_m integer; v_y integer := 0; r record; v_soat numeric := coalesce((public._t2_yb_param('tasdiq_soat') #>> '{}')::numeric, 48);
begin
  update public.t2_yb_taklif set holat = 'eskirdi' where holat = 'faol' and yuk_id in (select id from public.t2_yb_yuk where holat in ('elon', 'takliflar') and sana_gacha < current_date);
  with u as (update public.t2_yb_yuk set holat = 'muddat_tugadi', versiya = versiya + 1, yangilandi = now() where holat in ('elon', 'takliflar') and sana_gacha < current_date returning id)
  select count(*) into v_m from u;
  for r in select y.id from public.t2_yb_yuk y join public.t2_yb_bron b on b.yuk_id = y.id and b.holat = 'yetkazildi'
           where y.holat = 'yetkazildi' and b.yetkazildi_vaqt < now() - make_interval(secs => v_soat * 3600) loop
    if (public._t2_yb_yop(r.id, null, null, 'avto_tasdiq') ->> 'ok')::boolean then v_y := v_y + 1; end if;
  end loop;
  return jsonb_build_object('ok', true, 'muddat_tugadi', v_m, 'avto_yopildi', v_y);
end $$;

revoke all on function public._t2_yb_baho_yoz(bigint,text,bigint,jsonb) from public, anon, authenticated;
create or replace function public.t2_yb_ol_v1(p_kompaniya_id bigint, p_actor_id bigint, p_bolim text, p_filtr jsonb default '{}'::jsonb)
returns jsonb language plpgsql stable security definer set search_path = public, pg_temp as $$
declare v_res jsonb; v_id bigint; v_lim integer := least(greatest(coalesce(public._t2_yb_son(p_filtr, 'limit')::integer, 50), 1), 100); v_holat text := public._t2_yb_matn(p_filtr, 'holat', 20);
begin
  perform public.t2_actor_kompaniya_azo_tekshir(p_kompaniya_id, p_actor_id);
  perform public.t2_require_permission_v2(p_kompaniya_id, p_actor_id, 'procurement.read');
  if p_bolim = 'sozlama' then
    return jsonb_build_object('ok', true, 'bolim', 'sozlama', 'parametrlar',
      (select coalesce(jsonb_object_agg(kalit, qiymat), '{}'::jsonb) from public.t2_yb_sozlama where kalit not in ('komissiya_foiz', 'tasdiq_soat')),
      'komissiya_foiz', public._t2_yb_param('komissiya_foiz'));
  elsif p_bolim = 'yuklarim' then
    select jsonb_build_object('ok', true, 'bolim', 'yuklarim', 'yuklar', coalesce(jsonb_agg(to_jsonb(z) order by z.id desc), '[]'::jsonb)) into v_res
    from (select y.id, y.nom, y.yuk_turi, y.a_nom, y.b_nom, y.masofa_km, y.tonna, y.hajm_m3, y.sana_dan, y.sana_gacha, y.tolov_shakli, y.escrow, y.narx_taklif_qqs_siz,
            y.narx_tavsiya_qqs_siz, y.qqs_foiz, y.holat, y.versiya, y.yaratildi,
            (select count(*) from public.t2_yb_taklif t where t.yuk_id = y.id and t.holat = 'faol' and t.kimdan = 'tashuvchi') as faol_takliflar
          from public.t2_yb_yuk y where y.kompaniya_id = p_kompaniya_id and (v_holat is null or y.holat = v_holat) order by y.id desc limit v_lim) z;
    return v_res;
  elsif p_bolim = 'yuk' then
    v_id := public._t2_yb_son(p_filtr, 'id')::bigint;
    if not exists (select 1 from public.t2_yb_yuk where id = v_id and kompaniya_id = p_kompaniya_id) then return jsonb_build_object('ok', false, 'code', 'NOT_FOUND'); end if;
    select jsonb_build_object('ok', true, 'bolim', 'yuk',
      'yuk', to_jsonb(y),
      'takliflar', coalesce((select jsonb_agg(jsonb_build_object('id', t.id, 'kimdan', t.kimdan, 'raund', t.raund, 'narx_qqs_siz', t.narx_qqs_siz, 'qqs_foiz', t.qqs_foiz, 'izoh', t.izoh,
            'holat', t.holat, 'yaratildi', t.yaratildi, 'tashuvchi_id', t.tashuvchi_id, 'tashuvchi', s.ism, 'tur', s.tur, 'daraja', s.daraja, 'reyting', s.reyting_ortacha, 'reyting_soni', s.reyting_soni,
            'mashina', jsonb_build_object('raqam', m.davlat_raqami, 'turi', m.turi, 'yuk_t', m.yuk_t)) order by t.id)
          from public.t2_yb_taklif t join public.t2_yb_tashuvchi s on s.id = t.tashuvchi_id left join public.t2_yb_mashina m on m.id = t.mashina_id where t.yuk_id = y.id), '[]'::jsonb),
      'bron', (select jsonb_build_object('id', b.id, 'holat', b.holat, 'narx_qqs_siz', b.narx_qqs_siz, 'qqs_foiz', b.qqs_foiz, 'tolov_shakli', b.tolov_shakli, 'qabul_kod', b.qabul_kod,
            'tashuvchi', s.ism, 'telefon', s.telefon, 'daraja', s.daraja, 'mashina', m.davlat_raqami, 'yuklandi_vaqt', b.yuklandi_vaqt, 'yetkazildi_vaqt', b.yetkazildi_vaqt, 'bekor_sabab', b.bekor_sabab)
          from public.t2_yb_bron b join public.t2_yb_tashuvchi s on s.id = b.tashuvchi_id join public.t2_yb_mashina m on m.id = b.mashina_id where b.yuk_id = y.id and b.holat <> 'bekor' order by b.id desc limit 1),
      'dalil', coalesce((select jsonb_agg(jsonb_build_object('id', d.id, 'tur', d.tur, 'r2_kalit', d.r2_kalit, 'document_id', d.document_id, 'sha256', d.sha256, 'yaratildi', d.yaratildi) order by d.id)
          from public.t2_yb_dalil d join public.t2_yb_bron b on b.id = d.bron_id where b.yuk_id = y.id), '[]'::jsonb),
      'tolov', (select jsonb_build_object('id', p.id, 'holat', p.holat, 'summa_qqs_siz', p.summa_qqs_siz, 'summa_jami', p.summa_jami, 'komissiya_foiz', p.komissiya_foiz, 'komissiya_summa', p.komissiya_summa,
            'tashuvchiga_summa', p.tashuvchiga_summa, 'provider', p.provider) from public.t2_yb_tolov p where p.yuk_id = y.id order by p.id desc limit 1),
      'baho', coalesce((select jsonb_agg(jsonb_build_object('kimdan_turi', h.kimdan_turi, 'ball', h.ball, 'izoh', h.izoh)) from public.t2_yb_baho h join public.t2_yb_bron b on b.id = h.bron_id where b.yuk_id = y.id), '[]'::jsonb),
      'nizo', (select jsonb_build_object('id', n.id, 'holat', n.holat, 'sabab', n.sabab, 'qaror', n.qaror) from public.t2_yb_nizo n join public.t2_yb_bron b on b.id = n.bron_id where b.yuk_id = y.id order by n.id desc limit 1),
      'hodisalar', coalesce((select jsonb_agg(jsonb_build_object('tur', e.tur, 'meta', e.meta, 'yaratildi', e.yaratildi) order by e.id desc) from (select * from public.t2_yb_hodisa where yuk_id = y.id order by id desc limit 50) e), '[]'::jsonb))
    into v_res from public.t2_yb_yuk y where y.id = v_id and y.kompaniya_id = p_kompaniya_id;
    return v_res;
  end if;
  return jsonb_build_object('ok', false, 'code', 'BOLIM_INVALID');
end $$;

revoke all on function public.t2_yb_ol_v1(bigint,bigint,text,jsonb) from public, anon, authenticated;
revoke all on function public.t2_yb_muddat_v1() from public, anon, authenticated;
drop function if exists public._t2_yb_sabab_jami(bigint[]);
drop function if exists public._t2_yb_reyting_hisobla(bigint);
drop function if exists public._t2_yb_baho_tomon(public.t2_yb_bron,bigint);
drop function if exists public._t2_yb_reys_tugadi(public.t2_yb_bron);
drop function if exists public._t2_yb_baho_sababi(text,text);
drop function if exists public._t2_yb_baho_ochiqmi(public.t2_yb_baho);
drop index if exists public.t2_yb_baho_kimga_idx;
alter table public.t2_yb_baho drop column if exists sabablar, drop column if exists kimga_id, drop column if exists kimga_kompaniya_id, drop column if exists ochilish_vaqt,
  drop column if exists tahrir_vaqt, drop column if exists bekor_vaqt, drop column if exists bekor_kim, drop column if exists bekor_sabab;
