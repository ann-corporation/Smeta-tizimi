/** docs/NAZORAT_2.md dagi to'qima misollar — supabase/tests/nazorat-2-pglite.mjs dagi server natijasi bilan bir xil raqamlar. */
import type { QotganXom } from '../pul-va-zarar/turlar';
import type { YopishTahlil } from '../taminot-nazorat/solishtirma';
import type { GrafikXom, KechikishXom, KechIshXom, MaterialXom, OyXom } from './turlar';

export const BUGUN = '2026-12-23';
const ish = (x: Partial<KechIshXom> & Pick<KechIshXom, 'bosqich'>): KechIshXom => ({ nom: null, obyekt_id: 1, obyekt: 'A', dan: null, muddat: null, kech: null, summa: null, summa_qqs_bilan: null, ...x });

export const kechikishNamuna = (): KechikishXom => ({
  generated_at: '2026-12-23T08:00:00Z', jami: { ochiq: 6, kechikkan: 5, sanasiz: 0, kim_soni: 5 }, f2_yoq_qolgan: 0, f2_nomalum: 0,
  normalar: { topshiriq: 14, topshiriq_qabul: 3, murojaat: 7, imzo: 3, taqdim: 5, m29: 3, f2_tasdiq: 5, zayavka_tasdiq: 2, xarid: 7, yetkazish: 7, yetkazuvchi_tolov: 14, f2_yoq: 31, f3_yoq: 10, buyurtmachi_tolov: 30 },
  kimlar: [
    { kim_tur: 'kompaniya', kim: 'Buyurtmachi', ochiq: 1, kechikkan: 1, sanasiz: 0, eng_kun: 15, ishlar: [ish({ bosqich: 'buyurtmachi_tolov', nom: 'SH-1', obyekt_id: null, obyekt: null, kech: 15, summa_qqs_bilan: 112 })] },
    { kim_tur: 'kishi', kim: 'Karim', ochiq: 2, kechikkan: 1, sanasiz: 0, eng_kun: 10, ishlar: [ish({ bosqich: 'topshiriq', nom: 'Qolip o‘rnatish', muddat: '2026-12-13', kech: 10 }), ish({ bosqich: 'topshiriq', nom: 'Sxema chizish', kech: -9 })] },
    { kim_tur: 'rol', kim: 'pto', ochiq: 1, kechikkan: 1, sanasiz: 0, eng_kun: 9, ishlar: [ish({ bosqich: 'f2_yoq', nom: 'A', kech: 9, summa: 120 })] },
    { kim_tur: 'rol', kim: 'zayavka_tasdiqlovchi', ochiq: 1, kechikkan: 1, sanasiz: 0, eng_kun: 4, ishlar: [ish({ bosqich: 'zayavka_tasdiq', nom: 'Kabel', kech: 4 })] },
    { kim_tur: 'kompaniya', kim: 'Beton zavodi', ochiq: 1, kechikkan: 1, sanasiz: 0, eng_kun: 3, ishlar: [ish({ bosqich: 'yetkazish', nom: 'Kafel', muddat: '2026-12-20', kech: 3, summa: 30 })] },
  ],
});

const q = (nomi: string, birligi: string, asos: number, haqiqiy: number, farq: number, narx: number | null, summa: number | null) =>
  ({ obyekt_id: 1, obyekt: 'A', nomi, birligi, asos, haqiqiy, farq, narx, narx_sana: narx == null ? null : '2026-12-03', summa });
export const materialNamuna = (): MaterialXom => ({
  generated_at: '2026-12-23T08:00:00Z',
  royxat: {
    ortiq_olingan: { soni: 2, summa: 1800, narxsiz_soni: 1, top: [q('Armatura', 'т', 10, 12, 2, 900, 1800), q('Gips', 'кг', 20, 30, 10, null, null)] },
    ortiq_sarf: { soni: 1, summa: 275, narxsiz_soni: 0, top: [q('Beton', 'м3', 51, 56, 5, 55, 275)] },
    kam_sarf: { soni: 1, summa: 1800, narxsiz_soni: 0, top: [q('Armatura', 'т', 5, 3, 2, 900, 1800)] },
    faktsiz: { soni: 0, summa: 0, narxsiz_soni: 0, top: [] },
  },
  qamrov: { material_soni: 5, solishtirildi: 4, kirimsiz_soni: 0, birlik_boshqa_soni: 1, topilmadi_soni: 1, narxsiz_kirim_soni: 1 },
});
export const arzonNamuna = (): YopishTahlil => ({
  arzon: [{ kalit: 'a:1', ref: 1, nomi: 'Beton', birligi: 'м3', hajm: 500, narx: 50, foiz: -9.1, zarar: 2500, obyektId: 1, akt: '3',
    real: { narx: 55, sana: '2026-12-03', taminotchi: 'Beton zavodi', manba: 'kirim', nds: 'nds_siz', ishonch: 'kuzatilgan', hujjat: null } } as unknown as YopishTahlil['arzon'][number]],
  qimmat: [], zarar: 2500, foyda: null, tekshirildi: 4, nomalum: 1,
});

const rz = (id: number, nom: string, chel: number, x: Record<string, unknown> = {}) => ({ id, ota_id: null, daraja: 0, tartib: id, nom, kod: null, chel_soat: chel, summa: 1000, narxsiz: 0, fakt_summa: null, fakt_birinchi: null, fakt_oxirgi: null, ...x });
/** «A»: 1-razdel muddati o'tgan, 2-razdel oy chegarasidan o'tadi, 3-razdel yanvarda, 4-razdelda mehnat yo'q. «B»: boshlanish sanasi yo'q. */
export const grafikNamuna = (): GrafikXom => ({
  bugun: BUGUN, qolgan_soni: 0, obyektlar: [
    { ok: true, bugun: BUGUN, obyekt: { id: 1, nom: 'A' }, shartnoma_sana: '2026-12-01', sozlama: [{ razdel_id: 101, boshlanish_sana: '2026-12-21', brigada: null, smena_soat: null, kun: 16, versiya: 1 }],
      razdellar: [rz(100, 'Poydevor', 400), rz(101, 'Devor', 800), rz(102, 'Tom', 400), rz(103, 'Uskuna', 0)] },
    { ok: true, bugun: BUGUN, obyekt: { id: 2, nom: 'B' }, shartnoma_sana: null, sozlama: [], razdellar: [rz(200, 'Yo‘lak', 80)] },
  ],
});
export const oyNamuna = (): OyXom => ({
  generated_at: '2026-12-23T08:00:00Z',
  material: { soni: 4, olish_soni: 2, summa: 1232.5, narxsiz_soni: 0, smeta_narxli_soni: 1, nds_nomalum_soni: 0, top: [
    { nomi: 'Beton', birligi: 'м3', kerak: 25.5, qoldiq: 4, yolda: 0, olish: 21.5, narx: 55, narx_manba: 'xarid', summa: 1182.5, kech: true },
    { nomi: 'Sement', birligi: 'т', kerak: 2.5, qoldiq: 0, yolda: 0, olish: 2.5, narx: 20, narx_manba: 'smeta', summa: 50, kech: false }] },
  ish_haqi: { soni: 1, narxsiz_soni: 0, summa: 100 }, mashina: { soni: 0, narxsiz_soni: 0, summa: 0 }, katsiz_soni: 0, yetkazuvchi_qarz: { soni: 1, narxsiz_soni: 0, summa: 30 },
});
export const qarzNamuna = (sh = [{ shartnoma_id: 11, raqam: 'SH-1', kontragent: 'Buyurtmachi', qarz_qqs_bilan: 112, nds_foiz: 12 as number | null, dan: '2026-11-08' }]): QotganXom =>
  ({ tolanmagan: { soni: sh.length, nomalum_soni: 0, dan: null, shartnomalar: sh } } as unknown as QotganXom);
