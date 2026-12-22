/**
 * WP-01 «bitta savolga bitta raqam» (R-01, R-02, R-03, R-04, R-06, I-11) — sintetik obyekt/shartnoma, haqiqiy baza yo'q.
 * Har savol: hamma o'quvchi bir xil raqam (tiyingacha), daraja yozuvi bor, manbalar farq qilsa — solishtirish qatori to'g'ri.
 */
import { describe, expect, it } from 'vitest';
import { toolChaqir } from '../src/tool';
import { f2Jami } from '../src/tools/jami';
import { shartnomaSvod } from '../src/tools/moliya';
import { obyektHolat } from '../src/tools/obyekt';
import { bolimlarHolati, DARAJA, farqSom, obyektSolishtir, shartnomaSolishtir, solishtir, tiyinYigindi } from '../src/yagona-raqam';
import { mockMuhit } from './mock';

const QATORLAR = [
  { id: 1, obyekt_id: 900, ota_id: null, daraja: 0, tartib: 1, tur: 'rz', kod: null, nom: 'BO\'LIM A', birlik: null, hajm: null, narx: null, kat: null, qoshimcha: false, zamena: false, versiya: 1, norma: null, replaces_line_id: null },
  { id: 2, obyekt_id: 900, ota_id: 1, daraja: 1, tartib: 2, tur: 'bl', kod: 'E1-1', nom: 'ISH', birlik: 'м3', hajm: 10, narx: null, kat: null, qoshimcha: false, zamena: false, versiya: 1, norma: null, replaces_line_id: null },
  { id: 3, obyekt_id: 900, ota_id: 2, daraja: 2, tartib: 3, tur: 'rs', kod: '1-1', nom: 'MEHNAT', birlik: 'чел.-ч', hajm: 10, narx: 10.01, kat: 'ЧЕЛ', qoshimcha: false, zamena: false, versiya: 1, norma: 1, replaces_line_id: null },
  { id: 4, obyekt_id: 900, ota_id: 2, daraja: 2, tartib: 4, tur: 'mat', kod: '2-1', nom: 'MATERIAL', birlik: 'т', hajm: 1, narx: 50, kat: 'МАТ', qoshimcha: false, zamena: false, versiya: 1, norma: 0.1, replaces_line_id: null },
];
const HOLAT = [
  { qator_id: 1, ota_id: null, tur: 'rz', smeta_hajm: null, smeta_summa: null },
  { qator_id: 2, ota_id: 1, tur: 'bl', smeta_hajm: 10, fakt_hajm: 5, smeta_summa: null },
  { qator_id: 3, ota_id: 2, tur: 'rs', kod: '1-1', nom: 'MEHNAT', birlik: 'чел.-ч', kat: 'ЧЕЛ', smeta_hajm: 10, smeta_narx: 10.01, smeta_summa: 100.1, fakt_hajm: 5, fakt_summa: 50.05, f2_hajm: 4, f2_summa: 40.04, qoldiq_hajm: 6, qoldiq_summa: 60.06, almashtirilgan_hajm: 0 },
  // R-04: F-2 bor, fakt summasi NULL (noma'lum) — 0 deb ayirilmasligi kerak.
  { qator_id: 4, ota_id: 2, tur: 'mat', kod: '2-1', nom: 'MATERIAL', birlik: 'т', kat: 'МАТ', smeta_hajm: 1, smeta_narx: 50, smeta_summa: 50, fakt_hajm: null, fakt_summa: null, f2_hajm: 0.5, f2_summa: 25, qoldiq_hajm: 0.5, qoldiq_summa: 25, almashtirilgan_hajm: 0 },
];
// Sintetik yadro paketi: daraxt bilan tiyingacha teng ustamasiz (smeta 150.10, F-2 65.04, fakt 50.05).
const PAKET: Record<string, Record<string, unknown>> = {
  smeta: { ustamasiz: 150.1, ustamali: 180.12, qqs_bilan: 201.73, ustamasiz_qism: 0, nk_manba: 'shartnoma' },
  f2: { ustamasiz: 65.04, ustamali: 78.05, qqs_bilan: 87.42, ustamasiz_qism: 0, nk_manba: 'shartnoma' },
  fakt: { ustamasiz: 50.05, ustamali: 60.06, qqs_bilan: 67.27, ustamasiz_qism: 0, nk_manba: 'shartnoma' },
};

function obyektBaza(paket: Record<string, Record<string, unknown>> = PAKET) {
  return (sql: string, p: unknown[]) => {
    if (sql.includes('from public.t2_obyekt where id')) return [{ id: 900, nom: 'Sinov obyekti', kompaniya_id: 1 }];
    if (sql.includes('t2_obyekt_nakrutka_v1')) return [{ n: { ok: false, code: 'TEST' } }];
    if (sql.includes('_t2_summa_paket_v1')) return paket[String(p[1])] ? [{ p: paket[String(p[1])] }] : [];
    if (sql.includes('from public.t2_qator_holat')) return HOLAT;
    if (sql.includes('from public.t2_qator where obyekt_id')) return QATORLAR;
    return [];
  };
}
const ochish = (r: { content: Array<{ text: string }> }) => JSON.parse(r.content[0].text);

describe('yordamchilar: tiyingacha, NULL ≠ 0', () => {
  it('farqSom va tiyinYigindi suzuvchi nuqta xatosisiz', () => {
    expect(farqSom(0.3, 0.1 + 0.2)).toBe(0);
    expect(farqSom(100.1, 100.09)).toBe(0.01);
    expect(farqSom(null, 5)).toBeNull();
    expect(tiyinYigindi([0.1, 0.2, 100.07])).toBe(100.37);
    expect(tiyinYigindi([1, null])).toBeNull();
  });
  it('solishtir: biri noma\'lum — «solishtirib_bolmadi», 0 deb olinmaydi; darajasi yozilgan', () => {
    const q = solishtir('ustamali', { nom: 'A', qiymat: null }, { nom: 'B', qiymat: 10 });
    expect(q.holat).toBe('solishtirib_bolmadi');
    expect(q.farq).toBeNull();
    expect(q.daraja_matn).toBe(DARAJA.ustamali);
    expect(q.sabab).toMatch(/A noma'lum/);
  });
});

describe('R-02/R-03: obyekt_holat — daraxt jami va yadro jami nomlangan va solishtirilgan', () => {
  it('teng bo\'lsa — «mos», tiyingacha bir xil raqam, rasmiy manba nomlangan', async () => {
    const { mu } = mockMuhit(obyektBaza());
    const r = ochish(await toolChaqir(obyektHolat, mu, { obyekt_id: 900, nakopitelniy: false }));
    expect(r.jami.smeta.ustamasiz).toBe(150.1);
    expect(r.yadro_jami.smeta.ustamasiz).toBe(150.1);
    expect(r.jami.f2.ustamasiz).toBe(r.yadro_jami.f2.ustamasiz);
    expect(r.jami.fakt.ustamasiz).toBe(r.yadro_jami.fakt.ustamasiz);
    expect(r.solishtirish.rasmiy).toBe('yadro_jami');
    for (const k of ['smeta', 'f2', 'fakt']) {
      const us = r.solishtirish.olchovlar[k].qatorlar.find((q: { daraja: string }) => q.daraja === 'ustamasiz');
      expect(us.holat).toBe('mos');
      expect(us.farq).toBe(0);
    }
    // Daraxt ustamasi o'qilmadi (TEST) — ustamali taqqoslanmadi, «mos» deb ko'rsatilmaydi.
    const ul = r.solishtirish.olchovlar.f2.qatorlar.find((q: { daraja: string }) => q.daraja === 'ustamali');
    expect(ul.holat).toBe('solishtirib_bolmadi');
    expect(r.solishtirish.olchovlar.f2.holat).toBe('solishtirib_bolmadi');
    expect(r.yadro_jami.manba).toMatch(/rasmiy/);
    expect(r.jami.manba).toMatch(/daraxt/);
    expect(r.yadro_jami.darajalar.qqs_bilan).toBe(DARAJA.qqs_bilan);
  });
  it('farq bo\'lsa — farq = daraxt − yadro (tiyin), sababi yozilgan', async () => {
    const { mu } = mockMuhit(obyektBaza({ ...PAKET, f2: { ...PAKET.f2, ustamasiz: 65.05 } }));
    const r = ochish(await toolChaqir(obyektHolat, mu, { obyekt_id: 900, nakopitelniy: false }));
    const us = r.solishtirish.olchovlar.f2.qatorlar[0];
    expect(us.holat).toBe('farq');
    expect(us.farq).toBe(-0.01);
    expect(us.sabab).toMatch(/Rasmiy — yadro/);
    expect(r.solishtirish.olchovlar.f2.holat).toBe('farq');
    expect(r.solishtirish.olchovlar.smeta.qatorlar[0].holat).toBe('mos');
  });
  it('yadro paketi qaytmasa — solishtirib_bolmadi (yashil emas)', async () => {
    const { mu } = mockMuhit(obyektBaza({}));
    const r = ochish(await toolChaqir(obyektHolat, mu, { obyekt_id: 900, nakopitelniy: false }));
    expect(r.solishtirish.olchovlar.smeta.holat).toBe('solishtirib_bolmadi');
  });
  it('ustamali darajada sabab: ustamasiz teng bo\'lsa farq ustama bosqichida, foiz manbasi aytiladi', () => {
    const s = obyektSolishtir({ f2: { ustamasiz: 10, ustamali: 12 } }, { f2: { ustamasiz: 10, ustamali: 12.5, qqs_bilan: 14, ustamasiz_qism: 0, nk_manba: 'shartnoma' } }, 'standart kaskad');
    const ul = s.olchovlar.f2.qatorlar[1];
    expect(ul.farq).toBe(-0.5);
    expect(ul.sabab).toMatch(/Ustamasiz teng/);
    expect(ul.sabab).toMatch(/shartnoma/);
  });
});

describe('R-04: fakt summasi noma\'lum qatorlar soxta minus bermaydi', () => {
  it('F-2 bor, fakt NULL barg qatorlar sanaladi va izohlanadi; fakt jami ularni 0 deb ayirmaydi', async () => {
    const { mu } = mockMuhit(obyektBaza());
    const r = ochish(await toolChaqir(obyektHolat, mu, { obyekt_id: 900, nakopitelniy: false }));
    expect(r.fakt_nomalum.soni).toBe(1);
    expect(r.fakt_nomalum.izoh).toMatch(/0 deb ayirilmaydi/);
    expect(r.jami.fakt.ustamasiz).toBe(50.05);
  });
});

describe('I-11: bo\'sh va «so\'ralmagan» farqlanadi', () => {
  it('daraja 0 — soralmagan (bo\'lim soni bilan), daraja 1 — bor', async () => {
    const { mu } = mockMuhit(obyektBaza());
    const r0 = ochish(await toolChaqir(obyektHolat, mu, { obyekt_id: 900, daraja: 0, nakopitelniy: false }));
    expect(r0.bolimlar).toEqual([]);
    expect(r0.bolimlar_holati.holat).toBe('soralmagan');
    expect(r0.bolimlar_holati.izoh).toMatch(/1 ta bo'lim bor/);
    const r1 = ochish(await toolChaqir(obyektHolat, mu, { obyekt_id: 900, daraja: 1, nakopitelniy: false }));
    expect(r1.bolimlar_holati.holat).toBe('bor');
  });
  it('so\'ralgan, lekin yo\'q — «yoq»', () => {
    expect(bolimlarHolati(2, 0, 0).holat).toBe('yoq');
  });
});

describe('R-01/R-06: shartnoma_svod — svod F-2 darajasi va aktma-akt solishtirish', () => {
  const SVOD = {
    ok: true,
    shartnomalar: [{
      id: 10, loyiha_id: 5, raqam: 'SH-1', jami_nds_bilan: 1000,
      obyektlar: [{ id: 900, nom: 'Sinov obyekti' }], ds: [], f3: [], tolovlar: [],
      f2: [
        { akt_id: 55, obyekt_id: 900, oy: '2026-10-01', raqam: '1', hujjat_jami: 100.1 },
        { akt_id: 56, obyekt_id: 900, oy: '2026-11-01', raqam: '2', hujjat_jami: 200 },
        { akt_id: 57, obyekt_id: 900, oy: '2026-12-01', raqam: '3', hujjat_jami: 0.3 },
      ],
    }],
  };
  const AKT: Record<number, Record<string, unknown>> = {
    55: { ustamasiz: 100.1, ustamali: 120.12, qqs: 14.41, qqs_bilan: 134.53, narxsiz_soni: 0 },
    56: { ustamasiz: 199.99, ustamali: 239.99, qqs: 28.8, qqs_bilan: 268.79, narxsiz_soni: 0 },
    57: { ustamasiz: 0.3, ustamali: 0.36, qqs: 0.04, qqs_bilan: 0.4, narxsiz_soni: 0 },
  };
  const baza = (o: { nazoratYoq?: boolean } = {}) => (sql: string, p: unknown[]) => {
    if (sql.includes('t2_actor_kompaniya_azo_tekshir')) return [{ r: 'owner' }];
    if (sql.includes('t2_shartnoma_svod_v1')) return [{ r: SVOD }];
    if (sql.includes('t2_kesh_akt_summa_v1')) { const pk = AKT[Number(p[0])]; return [{ j: pk ? { ok: true, paket: pk } : { ok: false } }]; }
    if (sql.includes('t2_akt_correction_link')) return [{ id: 57 }];
    if (sql.includes('t2_kesh_raqam_nazorat_v1')) {
      if (o.nazoratYoq) return Object.assign(new Error('function public.t2_kesh_raqam_nazorat_v1 does not exist'), { code: '42883' });
      return [{ r: { ok: true, obyektlar: [{ obyekt_id: 900, holat: 'tayyor' }], topilmalar: [
        { akt_id: 56, kod: 'reestr_jami', holat: 'farq', miqdor: 5, sabab: 'reestr bilan farq' },
        { akt_id: 55, kod: 'narxsiz_qator', holat: 'farq', miqdor: null },
        { akt_id: 55, kod: 'qogoz_jami', holat: 'mos', miqdor: 0 },
      ] } }];
    }
    if (sql.includes('from public.t2_akt a join public.t2_obyekt o')) return SVOD.shartnomalar[0].f2.map((x) => ({ id: x.akt_id, raqam: x.raqam, oy: x.oy, holat: 'tasdiqlangan', shartnoma_id: 10, obyekt_id: 900, obyekt: 'Sinov obyekti' }));
    return [];
  };

  it('solishtirsiz: har pul maydonining darajasi yozilgan (svod F-2 — ustamasiz)', async () => {
    const { mu } = mockMuhit(baza());
    const r = ochish(await toolChaqir(shartnomaSvod, mu, { kompaniya_id: 1 }));
    expect(r.darajalar['f2[].hujjat_jami']).toMatch(/^ustamasiz/);
    expect(r.darajalar.jami_nds_bilan).toBe(DARAJA.qqs_bilan);
    expect(r.solishtirish).toBeUndefined();
  });

  it('solishtir: svod F-2 va aktma-akt — farq tiyingacha, farqli akt sababi bilan; aktma-akt = f2_jami (bir xil yadro)', async () => {
    const { mu } = mockMuhit(baza());
    const r = ochish(await toolChaqir(shartnomaSvod, mu, { kompaniya_id: 1, solishtir: true }));
    const s = r.solishtirish.shartnomalar[0];
    expect(s.svod_f2.qiymat).toBe(300.4);
    expect(s.svod_f2.daraja).toBe('ustamasiz');
    expect(s.akt_yigindi).toMatchObject({ ustamasiz: 300.39, ustamali: 360.47, qqs_bilan: 403.72, aktlar: 3 });
    expect(s.qatorlar[0]).toMatchObject({ holat: 'farq', farq: 0.01 });
    expect(s.holat).toBe('farq');
    expect(s.rasmiy).toBe('qaror_kutilmoqda');
    const id = s.farqli_aktlar.map((x: { akt_id: number }) => x.akt_id);
    expect(id).toEqual([56, 57]);
    const a56 = s.farqli_aktlar[0];
    expect(a56.farq_ustamasiz).toBe(0.01);
    expect(a56.sabab.join(' ')).toMatch(/reestr_jami \(5\)/);
    const a57 = s.farqli_aktlar[1];
    expect(a57.almashtirilgan).toBe(true);
    expect(a57.farq_ustamasiz).toBe(0);
    // «Bajarilgan F-2 jami» savoliga boshqa o'quvchi (f2_jami) — aynan shu raqam.
    const fj = ochish(await toolChaqir(f2Jami, mu, { kompaniya_id: 1, shartnoma_id: 10 }));
    expect(fj.jami.ustamali).toBe(s.akt_yigindi.ustamali);
    expect(fj.jami.qqs_bilan).toBe(s.akt_yigindi.qqs_bilan);
    expect(fj.jami.ustamasiz).toBe(s.akt_yigindi.ustamasiz);
  });

  it('raqam nazorati funksiyasi yo\'q bo\'lsa — javob yiqilmaydi, «solishtirib_bolmadi»', async () => {
    const { mu } = mockMuhit(baza({ nazoratYoq: true }));
    const r = await toolChaqir(shartnomaSvod, mu, { kompaniya_id: 1, solishtir: true });
    expect(r.isError).toBeFalsy();
    const j = ochish(r);
    expect(j.solishtirish.raqam_nazorati[0].holat).toBe('solishtirib_bolmadi');
    expect(j.solishtirish.shartnomalar[0].akt_yigindi.aktlar).toBe(3);
  });

  it('javob { ok: true } bo\'lsa — bo\'sh ro\'yxat, yiqilmaydi; f2 ro\'yxat bo\'lmasa — oddiy xato', async () => {
    const { mu } = mockMuhit((sql) => (sql.includes('t2_shartnoma_svod_v1') ? [{ r: { ok: true } }] : sql.includes('azo_tekshir') ? [{ r: 'owner' }] : []));
    const r = ochish(await toolChaqir(shartnomaSvod, mu, { kompaniya_id: 1, solishtir: true }));
    expect(r.shartnomalar).toEqual([]);
    expect(r.solishtirish.shartnomalar).toEqual([]);
    const { mu: mu2 } = mockMuhit((sql) => (sql.includes('t2_shartnoma_svod_v1') ? [{ r: { ok: true, shartnomalar: [{ id: 1, f2: { ok: true } }] } }] : sql.includes('azo_tekshir') ? [{ r: 'owner' }] : []));
    const x = await toolChaqir(shartnomaSvod, mu2, { kompaniya_id: 1, solishtir: true });
    expect(x.isError).toBe(true);
  });

  it('svodda hujjat_jami yo\'q bo\'lsa — svod F-2 noma\'lum, taqqoslanmaydi', () => {
    const s = shartnomaSolishtir([{ akt_id: 1, obyekt_id: 1, raqam: '1', oy: null, hujjat_jami: null }], new Map([[1, { ustamasiz: 5, ustamali: 6, qqs_bilan: 7 }]]), new Set(), new Map());
    expect(s.svod_f2.qiymat).toBeNull();
    expect(s.qatorlar[0].holat).toBe('solishtirib_bolmadi');
    expect(s.farqli_aktlar[0].sabab[0]).toMatch(/hujjat_jami yo'q/);
  });
});
