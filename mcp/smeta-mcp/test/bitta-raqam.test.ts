/**
 * docs/BITTA_RAQAM.md — A1 va C2 regressiyasi (sintetik, haqiqiy baza yo'q).
 * A1: obyekt F-2 ustamali jami bitta javobda ikki xil chiqardi: daraxt hamma F-2 ga obyektning bitta podvalini, yadro har aktning o'z podvalini qo'llaydi.
 * C2: kompaniya F-2 jamiga namuna (sinov) obyekt aktlari kirardi.
 */
import { describe, expect, it } from 'vitest';
import { toolChaqir } from '../src/tool';
import { f2Jami } from '../src/tools/jami';
import { obyektHolat } from '../src/tools/obyekt';
import { mockMuhit } from './mock';

const q = (x: Record<string, unknown>) => ({ obyekt_id: 900, daraja: 0, kod: null, birlik: null, hajm: null, narx: null, kat: null, qoshimcha: false, zamena: false, versiya: 1, norma: null, replaces_line_id: null, ...x });
const QATORLAR = [
  q({ id: 1, ota_id: null, tartib: 1, tur: 'rz', nom: 'BO\'LIM' }),
  q({ id: 2, ota_id: 1, tartib: 2, tur: 'bl', nom: 'ISH', birlik: 'м3', hajm: 10 }),
  q({ id: 3, ota_id: 2, tartib: 3, tur: 'mat', nom: 'MATERIAL', birlik: 'т', hajm: 10, narx: 10, kat: 'МАТ' }),
];
const HOLAT = [
  { qator_id: 1, ota_id: null, tur: 'rz', smeta_hajm: null, smeta_summa: null },
  { qator_id: 2, ota_id: 1, tur: 'bl', smeta_hajm: 10, fakt_hajm: 5, smeta_summa: null },
  { qator_id: 3, ota_id: 2, tur: 'mat', nom: 'MATERIAL', birlik: 'т', kat: 'МАТ', smeta_hajm: 10, smeta_narx: 10, smeta_summa: 100, fakt_hajm: 5, fakt_summa: 50, f2_hajm: 4, f2_summa: 40, qoldiq_hajm: 6, qoldiq_summa: 60, almashtirilgan_hajm: 0 },
];
/** Yadro: F-2 har aktning o'z podvali bilan (shartli 1.10), smeta/fakt obyekt podvali bilan (1.20). */
const PAKET: Record<string, Record<string, unknown>> = {
  smeta: { ustamasiz: 100, ustamali: 120, qqs_bilan: 134.4, ustamasiz_qism: 0, nk_manba: 'shartnoma' },
  f2: { ustamasiz: 40, ustamali: 44, qqs_bilan: 49.28, ustamasiz_qism: 0, nk_manba: 'akt_podvali' },
  fakt: { ustamasiz: 50, ustamali: 60, qqs_bilan: 67.2, ustamasiz_qism: 0, nk_manba: 'shartnoma' },
};
const baza = (paket: typeof PAKET) => (sql: string, p: unknown[]) => {
  if (sql.includes('from public.t2_obyekt where id')) return [{ id: 900, nom: 'Sinov', kompaniya_id: 1 }];
  if (sql.includes('t2_obyekt_nakrutka_v1')) return [{ n: { ok: false, code: 'TEST' } }];
  if (sql.includes('_t2_summa_paket_v1')) return paket[String(p[1])] ? [{ p: paket[String(p[1])] }] : [];
  if (sql.includes('from public.t2_qator_holat')) return HOLAT;
  if (sql.includes('from public.t2_qator where obyekt_id')) return QATORLAR;
  return [];
};
const ochish = (r: { content: Array<{ text: string }> }) => JSON.parse(r.content[0].text);

describe('A1: obyekt_holat — bitta savolga bitta raqam', () => {
  it('jami smeta/F2/fakt = yadro_jami tiyingacha (ustamasiz, ustamali, QQS)', async () => {
    const { mu } = mockMuhit(baza(PAKET));
    const r = ochish(await toolChaqir(obyektHolat, mu, { obyekt_id: 900, nakopitelniy: false }));
    for (const k of ['smeta', 'f2', 'fakt'] as const) {
      expect(r.jami[k].ustamasiz).toBe(r.yadro_jami[k].ustamasiz);
      expect(r.jami[k].ustamali).toBe(r.yadro_jami[k].ustamali);
      expect(Math.round((r.jami[k].ustamali + r.jami[k].nds) * 100) / 100).toBe(r.yadro_jami[k].qqs_bilan);
    }
    expect(r.jami.f2.ustamali).toBe(44);
    expect(r.jami.manba).toMatch(/^yadro/);
    // Daraxt yo'qolmaydi, lekin boshqa nom bilan — «jami» deb ikkinchi raqam yo'q.
    expect(r.daraxt_jami.f2.ustamasiz).toBe(40);
    expect(r.solishtirish.olchovlar.f2.qatorlar[0].holat).toBe('mos');
  });
  it('yadro o\'qilmasa — daraxt raqami, manbasi ochiq yozilgan', async () => {
    const { mu } = mockMuhit(baza({}));
    const r = ochish(await toolChaqir(obyektHolat, mu, { obyekt_id: 900, nakopitelniy: false }));
    expect(r.jami.f2.ustamasiz).toBe(40);
    expect(r.jami.manba).toMatch(/^daraxt/);
    expect(r.daraxt_jami).toBeUndefined();
  });
  it('bo\'lim so\'ralsa — obyekt jami bo\'lim nomi ostida chiqmaydi', async () => {
    const { mu } = mockMuhit(baza({ ...PAKET, f2: { ...PAKET.f2, ustamasiz: 999 } }));
    const r = ochish(await toolChaqir(obyektHolat, mu, { obyekt_id: 900, bolim_id: 1, nakopitelniy: false }));
    expect(r.bolim.f2.ustamasiz).toBe(40);
  });
});

describe('C2: f2_jami — namuna (sinov) obyekt kompaniya jamiga kirmaydi', () => {
  it('namuna akti so\'rovda chiqarib tashlanadi', async () => {
    const aktlar = [{ id: 1, shartnoma_id: 7, namuna: false }, { id: 2, shartnoma_id: 7, namuna: true }];
    const { mu } = mockMuhit((sql, p) => {
      if (sql.includes('from public.t2_akt a')) return sql.includes('not coalesce(o.namuna, false)') ? aktlar.filter((a) => !a.namuna) : aktlar;
      if (sql.includes('t2_kesh_akt_summa_v1')) return [{ j: { ok: true, paket: { ustamasiz: 10 * Number(p[0]), ustamali: 11, qqs: 1, qqs_bilan: 12 } } }];
      return [];
    });
    const r = ochish(await toolChaqir(f2Jami, mu, { kompaniya_id: 1 }));
    expect(r.jami.aktlar).toBe(1);
    expect(r.jami.ustamasiz).toBe(10);
  });
});
