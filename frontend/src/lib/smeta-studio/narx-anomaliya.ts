/**
 * WP-11 narx yaxlitligi (N-01, N-02, N-03, N-07, N-08): narxlash navbatida ko'rinadigan farqlar. FAQAT aniqlash va ko'rsatish:
 * hech qaysi narx o'zgarmaydi, pul formulasi yo'q. Qoidalar serverdagi `t2_narx_anomaliya_v1` bilan bir xil (kod kaliti, nol narx
 * hisobga olinmaydi, kg/t bitta guruh, median bilan nisbat).
 */

export type NarxQatori = { key: string; kod: string | null; nom: string; birlik: string | null; narx: number | null };
export type NarxFarq = { kod: string; birlik: string; narxlar: Array<{ narx: number; soni: number }>; qatorKeylari: string[] };
export type NarxChetlangan = { key: string; kod: string; birlik: string; narx: number; median: number; nisbat: number; sabab: 'masshtab_1000' | 'median_nisbat' };

/** N-08: raqamli kodning bosh nollari tushiriladi («003456» = «3456»); boshqasi katta harf, probelsiz. Server `_t2_kod_kalit_v1` bilan bir xil. */
export function kodKaliti(kod: string | null | undefined): string | null {
  const t = String(kod ?? '').trim();
  if (!t) return null;
  if (/^\d+$/.test(t)) return t.replace(/^0+/, '') || '0';
  return t.replace(/\s+/g, '').toUpperCase();
}

const birlikKaliti = (b: string | null) => String(b ?? '').replace(/[.\s]/g, '').toUpperCase();
const KG = new Set(['KG', '\u041a\u0413']);
const TONNA = new Set(['T', '\u0422', 'TN', '\u0422\u041d']);
const kgOmil = (bk: string): number | null => (KG.has(bk) ? 1 : TONNA.has(bk) ? 1000 : null);
const narxli = (r: NarxQatori): r is NarxQatori & { narx: number } => typeof r.narx === 'number' && Number.isFinite(r.narx) && r.narx > 0;
const y2 = (x: number) => Math.round(x * 100) / 100;

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b), m = s.length >> 1;
  return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}

/** N-01 / N-07: bir kod (yoki nom) + bir birlik, lekin bir nechta narx. Nol/noma'lum narx qatnashmaydi. */
export function birKodIkkiNarx(rows: readonly NarxQatori[], kalit: 'kod' | 'nom' = 'kod'): NarxFarq[] {
  const g = new Map<string, { kod: string; birlik: string; narx: Map<number, number>; keys: string[] }>();
  for (const r of rows) {
    if (!narxli(r)) continue;
    const k: string | null = kalit === 'kod' ? kodKaliti(r.kod) : (String(r.nom ?? '').trim().replace(/\s+/g, ' ').toUpperCase() || null);
    if (!k) continue;
    const bk = birlikKaliti(r.birlik), id = `${k}|${bk}`;
    const e = g.get(id) ?? { kod: k, birlik: bk, narx: new Map<number, number>(), keys: [] as string[] };
    const n = y2(r.narx);
    e.narx.set(n, (e.narx.get(n) ?? 0) + 1); e.keys.push(r.key); g.set(id, e);
  }
  return [...g.values()].filter((e) => e.narx.size > 1)
    .map((e) => ({ kod: e.kod, birlik: e.birlik, narxlar: [...e.narx].map(([narx, soni]) => ({ narx, soni })).sort((a, b) => b.soni - a.soni || a.narx - b.narx), qatorKeylari: e.keys }))
    .sort((a, b) => b.qatorKeylari.length - a.qatorKeylari.length || a.kod.localeCompare(b.kod));
}

/** N-02 / N-03: kodning o'z medianasidan `nisbat` martadan ko'p farq qiluvchi narx (kg va t — bitta guruh; ~1000 marta — birlik masshtabi xatosi). Kamida 3 qator kerak. */
export function narxChetlanishi(rows: readonly NarxQatori[], nisbat = 10): NarxChetlangan[] {
  const g = new Map<string, Array<{ r: NarxQatori & { narx: number }; bn: number; kod: string; massa: boolean; bk: string }>>();
  for (const r of rows) {
    if (!narxli(r)) continue;
    const kod = kodKaliti(r.kod); if (!kod) continue;
    const bk = birlikKaliti(r.birlik), f = kgOmil(bk), id = `${kod}|${f != null ? 'MASSA' : bk}`;
    const l = g.get(id) ?? []; l.push({ r, bn: r.narx / (f ?? 1), kod, massa: f != null, bk }); g.set(id, l);
  }
  const out: NarxChetlangan[] = [];
  for (const l of g.values()) {
    if (l.length < 3) continue;
    const m = median(l.map((x) => x.bn)); if (!(m > 0)) continue;
    for (const x of l) {
      const q = x.bn / m, k = q >= 1 ? q : 1 / q;
      if (k < nisbat) continue;
      out.push({ key: x.r.key, kod: x.kod, birlik: x.bk, narx: x.r.narx, median: m, nisbat: Math.round(k * 100) / 100,
        sabab: x.massa && q >= 500 && q <= 2000 || x.massa && q >= 0.0005 && q <= 0.002 ? 'masshtab_1000' : 'median_nisbat' });
    }
  }
  return out.sort((a, b) => b.nisbat - a.nisbat);
}

export type NarxAnomaliyaJavobi = {
  ok: true; jami: Record<string, number>; birKodIkkiNarx: unknown[]; birlikMasshtab: unknown[]; shubhaliChetlangan: unknown[]; shubhaliBirXil: unknown[];
  obyektIchidaIkkiNarx: unknown[]; normaNarxsiz: unknown[]; normaXatolari: { takrorResurs: unknown[]; mashinaSoatKatta: unknown[]; mehnatFarqi: unknown[] };
};

/** API chegarasi: `t2_narx_anomaliya_v1` javobi tekshiriladi — kutilgan ro'yxat massiv bo'lmasa oddiy xato (sahifa yiqilmaydi). */
export function anomaliyaJavobi(data: unknown): NarxAnomaliyaJavobi {
  const d = data as Record<string, unknown> | null;
  if (!d || typeof d !== 'object' || d.ok === false) throw new Error(`narx anomaliya: server rad etdi (${String((d as { code?: unknown } | null)?.code ?? 'javob yo\'q')})`);
  const arr = (v: unknown, nom: string): unknown[] => { if (!Array.isArray(v)) throw new Error(`narx anomaliya: «${nom}» ro'yxat emas`); return v; };
  const sh = (d.shubhali_narx ?? null) as Record<string, unknown> | null, nx = (d.norma_xatolari ?? null) as Record<string, unknown> | null;
  const jami = d.jami;
  if (!jami || typeof jami !== 'object') throw new Error('narx anomaliya: «jami» yo\'q');
  return {
    ok: true, jami: jami as Record<string, number>,
    birKodIkkiNarx: arr(d.bir_kod_ikki_narx, 'bir_kod_ikki_narx'), birlikMasshtab: arr(d.birlik_masshtab, 'birlik_masshtab'),
    shubhaliChetlangan: arr(sh?.chetlangan, 'shubhali_narx.chetlangan'), shubhaliBirXil: arr(sh?.bir_xil_narx_turli_kod, 'shubhali_narx.bir_xil_narx_turli_kod'),
    obyektIchidaIkkiNarx: arr(d.obyekt_ichida_ikki_narx, 'obyekt_ichida_ikki_narx'), normaNarxsiz: arr(d.norma_narxsiz, 'norma_narxsiz'),
    normaXatolari: { takrorResurs: arr(nx?.takror_resurs, 'norma_xatolari.takror_resurs'), mashinaSoatKatta: arr(nx?.mashina_soat_katta, 'norma_xatolari.mashina_soat_katta'), mehnatFarqi: arr(nx?.mehnat_farqi, 'norma_xatolari.mehnat_farqi') },
  };
}
