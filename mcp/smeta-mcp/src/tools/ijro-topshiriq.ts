/**
 * IJRO HUJJATLARI (AOSR) & TOPSHIRIQLAR — AOSR reestri, ish hajmiga bog'lash/yaratish va ichki/hamkorlararo topshiriqlar.
 */
import { randomUUID } from 'node:crypto';
import { z } from 'zod';
import type { Mijoz } from '../db';
import { obyektBormi } from '../malumot';
import { obyektIdS, tool } from '../tool';
import { aosrFaylBiriktir, aosrKomissiyaToldir, aosrSanaMuammo } from './aosr-imzo';
import { aosrEksport } from './aosr-eksport';
import { azoTekshir, dryRunT, opS, qisqa, quruq, rpcOk, sanaS } from './ish-oqimi';

// ───────────────────────────── 1. aosr_royxat + aosr ─────────────────────────────

async function aosrRoyxatOqish(
  m: Mijoz,
  a: { obyekt_id?: number; aosr_id?: number; holat?: string; limit?: number },
  aktor: number,
  kompaniyaDoira: number[] | null | undefined,
) {
  if (!a.obyekt_id && !a.aosr_id) throw new Error('`obyekt_id` yoki `aosr_id` bering.');
  if (a.aosr_id != null) {
    const akt = (await m.query<Record<string, unknown>>('select * from public.t2_aosr_reestr_v2 where id = $1', [a.aosr_id])).rows[0];
    if (!akt) throw new Error(`AOSR #${a.aosr_id} topilmadi.`);
    if (kompaniyaDoira && !kompaniyaDoira.includes(Number(akt.kompaniya_id))) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    await azoTekshir(m, Number(akt.kompaniya_id), aktor);
    const bog = (await m.query(
      'select b.qator_id, b.hajm, q.kod, q.nom, q.birlik from public.t2_aosr_bog b left join public.t2_qator q on q.id = b.qator_id where b.aosr_id = $1 order by b.qator_id',
      [a.aosr_id])).rows;
    return { aosr: akt, boglar: bog };
  }
  const ob = await obyektBormi(m, a.obyekt_id!);
  if (ob.kompaniya_id != null) await azoTekshir(m, Number(ob.kompaniya_id), aktor);
  const params: unknown[] = [a.obyekt_id];
  const shart = ['obyekt_id = $1'];
  if (a.holat) { params.push(a.holat); shart.push(`holat = $${params.length}`); }
  const rows = (await m.query(
    `select id, tur, raqam, sana, ish_nomi, bajarilgan, holat, boglangan_ish_soni, protokol_soni, versiya, yangilandi from public.t2_aosr_reestr_v2 where ${shart.join(' and ')} order by sana desc nulls last, id desc limit ${a.limit ?? 100}`,
    params)).rows;
  return { obyekt_id: a.obyekt_id, obyekt_nom: ob.nom, soni: rows.length, aosrlar: rows };
}

export const aosrRoyxat = tool({
  nom: 'aosr_royxat',
  tavsif: 'Ijro hujjatlari (AOSR — t2_aosr_reestr_v2) ro\'yxati yoki bitta AOSR tafsiloti (`aosr_id`) — faqat o\'qish (READ ONLY). Bog\'lash yoki qoralama yaratish uchun — `aosr`.',
  kirish: {
    obyekt_id: obyektIdS.optional(),
    aosr_id: z.number().int().positive().optional(),
    holat: z.string().max(40).optional(),
    limit: z.number().int().positive().max(200).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish((m) => aosrRoyxatOqish(m, a, mu.aktorKerak(), mu.kompaniyaDoira)),
});

export const aosr = tool({
  nom: 'aosr',
  tavsif: 'Ijro hujjatlari (AOSR) ga yozish: faqat ko\'rish uchun — `aosr_royxat` dan foydalaning (`amal:"royxat"` eskirgan — `aosr_royxat` dan foydalaning). '
    + '`amal:"bogla"` — mavjud AOSR (`aosr_id`) ni smeta ishlari + hajm bilan bog\'lash (`t2_aosr_bog_hajm_v1`); '
    + '`amal:"qoralama_yarat"` — tanlangan ish qatorlari (`qator_ids`) uchun ommaviy AOSR qoralama yaratish (`t2_aosr_asos_qoralama_v1`); bitta qatorga KETMA-KET bir nechta akt: `qator_hajm` [{qator_id, hajm_natural, birlik, jami_natural}] - avvalgi akt yopilmaguncha («yangi») keyingisi ochilmaydi (`parallel:true` - ogohlantirish bilan ruxsat); '
    + 'natural hajm: `bogla` da `hajm_natural`+`birlik`+`jami_natural` («302 nasosdan 222 tasi»), yig\'indi jamidan oshsa rad; qamrov - view `t2_aosr_natural_qamrov_v1`; '
    + 'Ommaviy bog\'lash (A1): `amal:"bog_taklif"` (o\'qish: bog\'lanmagan aktlar + top-3 qator taklifi + qamrov), `amal:"bog_tasdiq"` (`obyekt_id` + `juftlar` [{aosr_id,qator_id}]; `dry_run` standart true — avval ko\'ring, so\'ng `dry_run:false`); '
    + 'Hisobotlar: `amal:"yetishmaydi"` (yashirin ishga akt yo\'q; bog\'lanmaganlar alohida), `amal:"avto_qoralama"` (akt yo\'q ishlar uchun QORALAMA, dry_run standart true), `amal:"hajm_farq"` (akt hajmi vs F-2); '
    + '`amal:"sana_muammo"` — (`obyekt_id`, `muammo_turi`: buzuq|teskari|kelajak|sanasiz|hammasi) noto\'g\'ri/sanasiz sanali aktlar ro\'yxati, faqat o\'qish; '
    + '`amal:"komissiya_toldir"` — (`obyekt_id`, ixtiyoriy `aosr_ids`) BO\'SH komissiyani obyekt/loyiha imzochilaridan to\'ldirish (mavjudini bosmaydi; dry_run standart true); '
    + '`amal:"eksport"` — (`aosr_id` yoki `aosr_ids`, `papka`, `sanasiz`, `tasdiq`) АОСР ni egasining АКТ shabloniga (xlsx, ШНК 3.01.01-22 Прил.6) chiqarish; standart PREVIEW, `tasdiq:true` fayl yozadi (bir nechta - zip); PDF saytda; '
    + '`amal:"fayl_biriktir"` — (`aosr_id`, `document_id`, `fayl_tur`: pdf|skan, `imzolangan`) akt PDF yoki imzolangan skanini biriktirish; fayl avval saytda (Disk) saqlangan bo\'lishi shart, imzolangan skan holatni «qogoz» qiladi.',
  kirish: {
    amal: z.enum(['royxat', 'bogla', 'qoralama_yarat', 'sana_muammo', 'komissiya_toldir', 'fayl_biriktir', 'bog_taklif', 'bog_tasdiq', 'yetishmaydi', 'avto_qoralama', 'hajm_farq', 'eksport']).optional().describe('standart: royxat (eskirgan — aosr_royxat dan foydalaning)'),
    obyekt_id: obyektIdS.optional(),
    aosr_id: z.number().int().positive().optional(),
    bog: z.array(z.object({
      qator_id: z.number().int().positive(),
      hajm: z.number().min(0).nullable().optional().describe('komplekt ulushi (qator hajmiga nisbatan)'),
      hajm_natural: z.number().min(0).optional().describe('shu akt yopgan natural hajm (masalan 100 dona); ulush avtomatik hisoblanadi; yig\'indi jami_natural dan oshmaydi'),
      birlik: z.string().max(30).optional().describe('natural birlik (dona, kompl...)'),
      jami_natural: z.number().positive().optional().describe('pozitsiyaning JAMI natural hajmi (masalan 302); bir marta beriladi/yangilanadi'),
      ochir: z.boolean().optional(),
    })).min(1).max(500).optional(),
    qator_hajm: z.array(z.object({
      qator_id: z.number().int().positive(),
      hajm_natural: z.number().positive().optional().describe('berilmasa - qoldiq natural hajmning hammasi'),
      birlik: z.string().max(30).optional(),
      jami_natural: z.number().positive().optional(),
      hajm: z.number().positive().optional().describe('natural bo\'lmasa: komplekt ulushi'),
    })).min(1).max(200).optional().describe('qoralama_yarat: qator bo\'yicha hajm (ketma-ket bosqich akti uchun)'),
    parallel: z.boolean().optional().describe('qoralama_yarat: avvalgi akt yopilmagan bo\'lsa ham yangisini ochish (ogohlantirish bilan); standart false'),
    qator_ids: z.array(z.number().int().positive()).min(1).max(200).optional(),
    juftlar: z.array(z.object({ aosr_id: z.number().int().positive(), qator_id: z.number().int().positive() })).min(1).max(500).optional().describe('bog_tasdiq: tasdiqlangan (akt, qator) juftlari'),
    hajm_yoz: z.boolean().optional().describe('bog_tasdiq: hajmni fakt asosida yozish (standart true; bir qatorga bir nechta akt bo\'lsa NULL)'),
    aosr_ids: z.array(z.number().int().positive()).min(1).max(500).optional().describe('komissiya_toldir: faqat shu aktlar (berilmasa obyektning barcha bo\'sh komissiyalilari)'),
    document_id: z.number().int().positive().optional().describe('fayl_biriktir: saytda saqlangan hujjat ID'),
    fayl_tur: z.enum(['pdf', 'skan']).optional(),
    imzolangan: z.boolean().optional().describe('fayl_biriktir: imzolangan skan (holat → qogoz)'),
    muammo_turi: z.enum(['buzuq', 'teskari', 'kelajak', 'sanasiz', 'hammasi']).optional().describe('sana_muammo filtri (standart buzuq = teskari + kelajak)'),
    papka: z.string().min(1).optional().describe('eksport: lokal chiqish papkasi (standart ~/Downloads/smeta-f2 yoki SMETA_EKSPORT_PAPKA)'),
    tasdiq: z.boolean().optional().describe('eksport: true - fayl yoziladi; standart false (preview)'),
    sanasiz: z.boolean().optional().describe('eksport: sanalar bo\'sh qoladi (egasi qo\'lda qo\'yadi)'),
    format: z.enum(['xlsx', 'pdf']).optional().describe('eksport: xlsx (standart); pdf - saytda'),
    holat: z.string().max(40).optional().describe('royxat filtri'),
    limit: z.number().int().positive().max(200).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    const amal = a.amal ?? 'royxat';
    if (amal === 'royxat') {
      return mu.oqish((m) => aosrRoyxatOqish(m, a, aktor, mu.kompaniyaDoira));
    }
    if (amal === 'eksport') return aosrEksport(mu, a);

    if (amal === 'bog_taklif' || amal === 'yetishmaydi' || amal === 'hajm_farq') {
      if (!a.obyekt_id) throw new Error(`amal="${amal}" uchun \`obyekt_id\` majburiy.`);
      const fn = amal === 'bog_taklif' ? 't2_aosr_bog_taklif_v1' : amal === 'yetishmaydi' ? 't2_aosr_yetishmaydi_v1' : 't2_aosr_hajm_farq_v1';
      return mu.oqish(async (m) => {
        const ob = await obyektBormi(m, a.obyekt_id!);
        const kid = Number(ob.kompaniya_id);
        if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
        await azoTekshir(m, kid, aktor);
        const r = (await m.query<{ r: { ok?: boolean } & Record<string, unknown> }>(
          `select public.${fn}($1::bigint, $2::bigint, $3::bigint, $4::int) as r`, [aktor, kid, a.obyekt_id, a.limit ?? null])).rows[0]?.r;
        if (!r || r.ok === false) throw new Error(`${fn}: ${JSON.stringify(r ?? 'javob yo\'q')}`);
        return r;
      });
    }

    if (amal === 'sana_muammo') return mu.oqish((m) => aosrSanaMuammo(m, a, aktor, mu.kompaniyaDoira));

    const dry = quruq(a.dry_run);
    if (amal === 'bog_tasdiq' || amal === 'avto_qoralama') {
      if (!a.obyekt_id) throw new Error(`amal="${amal}" uchun \`obyekt_id\` majburiy.`);
      if (amal === 'bog_tasdiq' && !a.juftlar?.length) throw new Error('amal="bog_tasdiq" uchun `juftlar` majburiy.');
      return mu.yozish({ tool: 'aosr', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: amal === 'bog_tasdiq' ? `AOSR ommaviy bog': ${a.juftlar!.length} juft` : 'AOSR avto-qoralama (akt yo\'q ishlar)' }, async (m) => {
        const ob = await obyektBormi(m, a.obyekt_id!);
        const kid = Number(ob.kompaniya_id);
        await azoTekshir(m, kid, aktor);
        const res = amal === 'bog_tasdiq'
          ? await rpcOk(m, 't2_aosr_bog_ommaviy_v1', { p_actor_id: aktor, p_kompaniya_id: kid, p_obyekt_id: a.obyekt_id, p_juftlar: a.juftlar,
              p_hajm_yoz: a.hajm_yoz ?? true, p_dry_run: dry, p_operation_id: a.operation_id ?? randomUUID() }, aktor)
          : await rpcOk(m, 't2_aosr_avto_qoralama_v1', { p_actor_id: aktor, p_kompaniya_id: kid, p_obyekt_id: a.obyekt_id,
              p_dry_run: dry, p_operation_id: a.operation_id ?? randomUUID(), p_limit: a.limit ?? 100 }, aktor);
        return { obyekt_id: a.obyekt_id, natija: res };
      });
    }
    if (amal === 'komissiya_toldir') {
      if (!a.obyekt_id) throw new Error('amal="komissiya_toldir" uchun `obyekt_id` majburiy.');
      return mu.yozish({ tool: 'aosr', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: `AOSR komissiya to'ldirish: obyekt #${a.obyekt_id}` }, (m) => aosrKomissiyaToldir(m, a, aktor, mu.kompaniyaDoira, dry));
    }
    if (amal === 'fayl_biriktir') {
      if (!a.aosr_id) throw new Error('amal="fayl_biriktir" uchun `aosr_id` majburiy.');
      return mu.yozish({ tool: 'aosr', args: a, dryRun: dry, obyektId: async (m) => Number((await m.query<{ obyekt_id: number }>('select obyekt_id from public.t2_aosr where id = $1', [a.aosr_id])).rows[0]?.obyekt_id), izoh: `AOSR #${a.aosr_id}: ${a.fayl_tur ?? 'fayl'} biriktirish` }, (m) => aosrFaylBiriktir(m, a, aktor, mu.kompaniyaDoira));
    }
    if (amal === 'bogla') {
      if (!a.aosr_id || !a.bog?.length) throw new Error('amal="bogla" uchun `aosr_id` va `bog` majburiy.');
      const aosrOl = async (m: Parameters<Parameters<typeof mu.yozish>[1]>[0]) => {
        const r = (await m.query<{ id: number; obyekt_id: number; kompaniya_id: number; raqam: string | null; holat: string }>(
          'select id, obyekt_id, kompaniya_id, raqam, holat from public.t2_aosr where id = $1', [a.aosr_id])).rows[0];
        if (!r) throw new Error(`AOSR #${a.aosr_id} topilmadi.`);
        return r;
      };
      return mu.yozish({ tool: 'aosr', args: a, dryRun: dry, obyektId: async (m) => Number((await aosrOl(m)).obyekt_id), izoh: `AOSR #${a.aosr_id}: ${a.bog.length} bog'` }, async (m) => {
        const doc = await aosrOl(m);
        const kid = Number(doc.kompaniya_id);
        if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(kid)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
        await azoTekshir(m, kid, aktor);
        const res = await rpcOk(m, 't2_aosr_bog_hajm_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: kid,
          p_aosr_id: Number(doc.id),
          p_bog: a.bog,
          p_operation_id: a.operation_id ?? randomUUID(),
        }, aktor);
        return { aosr_id: Number(doc.id), raqam: doc.raqam, obyekt_id: Number(doc.obyekt_id), natija: res };
      });
    }

    if (!a.obyekt_id || !a.qator_ids?.length) throw new Error('amal="qoralama_yarat" uchun `obyekt_id` va `qator_ids` majburiy.');
    return mu.yozish({ tool: 'aosr', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: `AOSR qoralama: ${a.qator_ids.length} ish` }, async (m) => {
      const ob = await obyektBormi(m, a.obyekt_id!);
      const kid = Number(ob.kompaniya_id);
      await azoTekshir(m, kid, aktor);
      const res = await rpcOk(m, 't2_aosr_asos_qoralama_v1', {
        p_actor_id: aktor,
        p_kompaniya_id: kid,
        p_obyekt_id: a.obyekt_id,
        p_qator_ids: [...new Set(a.qator_ids)],
        p_operation_id: a.operation_id ?? randomUUID(),
        p_kim: `mcp:actor:${aktor}`,
        ...(a.qator_hajm?.length ? { p_hajm: Object.fromEntries(a.qator_hajm.map((x) => [String(x.qator_id), { hajm_natural: x.hajm_natural, birlik: x.birlik, jami_natural: x.jami_natural, hajm: x.hajm }])) } : {}),
        ...(a.parallel ? { p_parallel: true } : {}),
      }, aktor);
      return { obyekt_id: a.obyekt_id, natija: res };
    });
  },
});

// ───────────────────────────── 2. topshiriq_royxat + topshiriq ─────────────────────────────

async function topshiriqRoyxatOqish(
  m: Mijoz,
  a: { kompaniya_id: number; obyekt_id?: number; holat?: string; tur?: string; limit?: number },
  aktor: number,
  kompaniyaDoira: number[] | null | undefined,
) {
  if (kompaniyaDoira && !kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
  await azoTekshir(m, a.kompaniya_id, aktor);
  const params: unknown[] = [a.kompaniya_id];
  const shart = ['(kompaniya_id = $1 or ijrochi_kompaniya_id = $1)'];
  if (a.obyekt_id != null) { params.push(a.obyekt_id); shart.push(`obyekt_id = $${params.length}`); }
  if (a.holat) { params.push(a.holat); shart.push(`holat = $${params.length}`); }
  if (a.tur) { params.push(a.tur); shart.push(`tur = $${params.length}`); }
  const rows = (await m.query(
    `select id, kompaniya_id, obyekt_id, tur, ijrochi_kompaniya_id, ijrochi_foydalanuvchi_id, sarlavha, matn, muddat, holat, versiya, yaratildi, yangilandi
       from public.t2_topshiriq where ${shart.join(' and ')} order by id desc limit ${a.limit ?? 50}`,
    params)).rows;
  return { kompaniya_id: a.kompaniya_id, soni: rows.length, topshiriqlar: rows };
}

export const topshiriqRoyxat = tool({
  nom: 'topshiriq_royxat',
  tavsif: 'Kompaniya topshiriqlari ro\'yxati (`t2_topshiriq`) — faqat o\'qish (READ ONLY). Topshiriq berish yoki holatini o\'zgartirish uchun — `topshiriq`.',
  kirish: {
    kompaniya_id: z.number().int().positive(),
    obyekt_id: obyektIdS.optional(),
    tur: z.enum(['ish', 'reys', 'tamir', 'tekshiruv', 'tuzatish', 'boshqa']).optional(),
    holat: z.enum(['berildi', 'qabul_qilindi', 'rad', 'bajarilmoqda', 'bajarildi', 'tasdiqlandi', 'qaytarildi', 'bekor']).optional(),
    limit: z.number().int().positive().max(200).optional(),
  },
  yozadi: false,
  bajar: async (a, mu) => mu.oqish((m) => topshiriqRoyxatOqish(m, a, mu.aktorKerak(), mu.kompaniyaDoira)),
});

export const topshiriq = tool({
  nom: 'topshiriq',
  tavsif: 'Topshiriqlar (ish/reys/tamir/tekshiruv/tuzatish) ga yozish: faqat ko\'rish uchun — `topshiriq_royxat` dan foydalaning (`amal:"royxat"` eskirgan — `topshiriq_royxat` dan foydalaning). '
    + '`amal:"ber"` — yangi topshiriq berish (`t2_topshiriq_ber_v1`); '
    + '`amal:"otish"` — holatni o\'zgartirish (`qabul_qilindi|rad|bajarilmoqda|bajarildi|tasdiqlandi|qaytarildi|bekor`, `t2_topshiriq_otish_v1`).',
  kirish: {
    amal: z.enum(['royxat', 'ber', 'otish']).optional().describe('standart: royxat (eskirgan — topshiriq_royxat dan foydalaning)'),
    kompaniya_id: z.number().int().positive(),
    obyekt_id: obyektIdS.optional(),
    tur: z.enum(['ish', 'reys', 'tamir', 'tekshiruv', 'tuzatish', 'boshqa']).optional(),
    sarlavha: z.string().min(1).max(300).optional(),
    matn: z.string().max(4000).optional(),
    muddat: sanaS.optional(),
    ijrochi_kompaniya_id: z.number().int().positive().optional(),
    ijrochi_foydalanuvchi_id: z.number().int().positive().optional(),
    aloqa_id: z.number().int().positive().optional(),
    manba: z.record(z.string(), z.unknown()).optional(),
    meta: z.record(z.string(), z.unknown()).optional(),
    topshiriq_id: z.number().int().positive().optional(),
    holat: z.enum(['berildi', 'qabul_qilindi', 'rad', 'bajarilmoqda', 'bajarildi', 'tasdiqlandi', 'qaytarildi', 'bekor']).optional(),
    kutilgan_versiya: z.number().int().min(0).optional(),
    izoh: z.string().max(1000).optional(),
    dalil_hujjat_idlar: z.array(z.number().int().positive()).max(20).optional(),
    limit: z.number().int().positive().max(200).optional(),
    operation_id: opS,
    dry_run: dryRunT,
  },
  yozadi: true,
  bajar: async (a, mu) => {
    const aktor = mu.aktorKerak();
    if (mu.kompaniyaDoira && !mu.kompaniyaDoira.includes(a.kompaniya_id)) throw new Error('RUXSAT_YOQ: bu kompaniyaga ruxsat yo\'q.');
    const amal = a.amal ?? 'royxat';

    if (amal === 'royxat') {
      return mu.oqish((m) => topshiriqRoyxatOqish(m, a, aktor, mu.kompaniyaDoira));
    }

    const dry = quruq(a.dry_run);
    if (amal === 'ber') {
      if (!a.sarlavha) throw new Error('amal="ber" uchun `sarlavha` majburiy.');
      return mu.yozish({ tool: 'topshiriq', args: a, dryRun: dry, obyektId: a.obyekt_id, izoh: `topshiriq: ${qisqa(a.sarlavha, 70)}` }, async (m) => {
        await azoTekshir(m, a.kompaniya_id, aktor);
        const res = await rpcOk(m, 't2_topshiriq_ber_v1', {
          p_actor_id: aktor,
          p_kompaniya_id: a.kompaniya_id,
          p_operation_id: a.operation_id ?? randomUUID(),
          p_tur: a.tur ?? 'ish',
          p_ijrochi_kompaniya_id: a.ijrochi_kompaniya_id ?? a.kompaniya_id,
          p_ijrochi_foydalanuvchi_id: a.ijrochi_foydalanuvchi_id ?? null,
          p_aloqa_id: a.aloqa_id ?? null,
          p_obyekt_id: a.obyekt_id ?? null,
          p_sarlavha: a.sarlavha,
          p_matn: a.matn ?? null,
          p_muddat: a.muddat ?? null,
          p_manba: a.manba ?? null,
          p_meta: a.meta ?? null,
        }, aktor);
        return { kompaniya_id: a.kompaniya_id, sarlavha: a.sarlavha, natija: res };
      });
    }

    if (!a.topshiriq_id || !a.holat || a.holat === 'berildi') {
      throw new Error('amal="otish" uchun `topshiriq_id` va yangi `holat` (qabul_qilindi|rad|bajarilmoqda|bajarildi|tasdiqlandi|qaytarildi|bekor) majburiy.');
    }
    const tpOl = async (m: Parameters<Parameters<typeof mu.yozish>[1]>[0]) => {
      const r = (await m.query<{ id: number; obyekt_id: number | null; kompaniya_id: number; ijrochi_kompaniya_id: number | null; versiya: number; holat: string }>(
        'select id, obyekt_id, kompaniya_id, ijrochi_kompaniya_id, versiya, holat from public.t2_topshiriq where id = $1 and (kompaniya_id = $2 or ijrochi_kompaniya_id = $2)',
        [a.topshiriq_id, a.kompaniya_id])).rows[0];
      if (!r) throw new Error(`Topshiriq #${a.topshiriq_id} topilmadi.`);
      return r;
    };
    return mu.yozish({ tool: 'topshiriq', args: a, dryRun: dry, obyektId: async (m) => (await tpOl(m)).obyekt_id ?? null, izoh: `topshiriq #${a.topshiriq_id} -> ${a.holat}` }, async (m) => {
      await azoTekshir(m, a.kompaniya_id, aktor);
      const t = await tpOl(m);
      const res = await rpcOk(m, 't2_topshiriq_otish_v1', {
        p_actor_id: aktor,
        p_kompaniya_id: a.kompaniya_id,
        p_operation_id: a.operation_id ?? randomUUID(),
        p_topshiriq_id: Number(t.id),
        p_kutilgan_versiya: a.kutilgan_versiya ?? Number(t.versiya),
        p_holat: a.holat,
        p_izoh: a.izoh ?? null,
        p_dalil_hujjat_idlar: a.dalil_hujjat_idlar ?? null,
      }, aktor);
      return { topshiriq_id: Number(t.id), eski_holat: t.holat, yangi_holat: a.holat, natija: res };
    });
  },
});

export const IJRO_TOPSHIRIQ_TOOLLAR = [aosrRoyxat, aosr, topshiriqRoyxat, topshiriq];
