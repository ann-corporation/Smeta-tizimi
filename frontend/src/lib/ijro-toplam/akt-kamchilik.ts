/**
 * ijro-toplam/akt-kamchilik.ts — reestrdagi HAR AKT bo'yicha nima yetishmaydi: ijro sxemasi, sifat hujjati, laboratoriya protokoli,
 * imzo, hajm nomosligi. Faqat mavjud qoidalar (labTalablari, aktHajmlari, imzoHolati); o'qilmagan manba bo'yicha hech narsa deyilmaydi.
 */
import { imzoHolati, qoralamaSababi } from '../aosr-hayot';
import type { AktHajmXarita } from '../akt-hajm';
import { materialKalit, materialSertifikatlari } from '../aosr-sertifikat';
import { labYetishmaydi, LAB_TALAB_NOM, materialTokenlar } from '../ijro-qoida';
import type { AktYetishmas, Manbalar } from './toplam';

type Meta = readonly { id: number; ota_id: number | null; tur: string | null; nom: string | null }[];
const HUJJATLI = /(?:сертификат|паспорт|декларация)\s*№\s*\S/i;

export function aktKamchiliklari(m: Pick<Manbalar, 'aosr' | 'aosrBog' | 'lab' | 'sxema' | 'nazorat'>, meta: Meta, hajm: AktHajmXarita | null): Map<number, AktYetishmas[]> {
  const out = new Map<number, AktYetishmas[]>();
  if (!m.aosr.ok) return out;
  const metaX = new Map(meta.map((x) => [x.id, x] as const));
  const bolalar = new Map<number, Meta[number][]>();
  for (const x of meta) if (x.ota_id != null && x.tur !== 'bl' && x.tur !== 'rz') bolalar.set(x.ota_id, [...(bolalar.get(x.ota_id) ?? []), x]);
  const sxemaAkt = new Set<number>(); const sxemaIsh = new Set<number>();
  if (m.sxema.ok) for (const s of m.sxema.q) { if (s.aosrId) sxemaAkt.add(s.aosrId); if (s.qatorId) sxemaIsh.add(s.qatorId); }
  for (const a of m.aosr.q) {
    if (a.holat === 'bekor') continue;
    const y: AktYetishmas[] = [];
    const bog = m.aosrBog.get(a.id) ?? [];
    const imzo = imzoHolati(a);
    if (imzo === 'belgisiz' || qoralamaSababi(a)) y.push({ kod: 'imzo' });
    if (a.tur !== 'sinov' && a.tur !== 'ustanovka') {
      if (m.sxema.ok && !sxemaAkt.has(a.id) && !bog.some((q) => sxemaIsh.has(q))) y.push({ kod: 'sxema' });
      if (m.nazorat.ok) {
        const materiallar = bog.map((q) => metaX.get(q)).filter((x) => x && x.tur !== 'bl' && x.tur !== 'rz') as Meta[number][];
        const yozuvlar = m.nazorat.q;
        /* Bog'langan material qatori bo'lsa — qator bo'yicha; bo'lmasa aktning 3-bandidagi har material matni bo'yicha. */
        const yoq = materiallar.length ? materiallar.filter((x) => !materialSertifikatlari({ qator_id: x.id, nom: x.nom }, yozuvlar, x.ota_id).length && !materialTokenlar(a.materiallar).some((s) => s.includes(String(x.nom ?? '\u0000').trim()) && HUJJATLI.test(s))).map((x) => x.nom ?? '')
          : materialTokenlar(a.materiallar).filter((s) => {
            if (HUJJATLI.test(s)) return false;
            const nom = s.split(' — ')[0];
            /* Raqam akt matnida yo'q, lekin hujjat ishda yoki uning shu nomli material qatorida bor — «yo'q» deyilmaydi. */
            return !bog.some((ish) => [{ id: -1, nom }, ...(bolalar.get(ish) ?? []).filter((x) => materialKalit(x.nom) === materialKalit(nom))]
              .some((x) => materialSertifikatlari({ qator_id: x.id, nom: x.nom }, yozuvlar, ish).length > 0));
          }).map((s) => s.split(' — ')[0]);
        if (yoq.length) y.push({ kod: 'sertifikat', soni: yoq.length });
      }
      if (m.lab.ok) {
        const talab = labYetishmaydi(a, m.lab.q.filter((l) => l.holat !== 'bekor' && l.aosr_ids.includes(a.id)).map((l) => l.sinov_turi));
        if (talab.length) y.push({ kod: 'protokol', matn: talab.map((t) => LAB_TALAB_NOM[t]).join(', ') });
      }
    }
    const h = hajm?.akt.get(a.id);
    if (h?.ortiq.length) y.push({ kod: 'hajm_ortiq', soni: h.ortiq.length });
    if (h?.kam.length) y.push({ kod: 'hajm_kam', soni: h.kam.length });
    if (h?.nomalum.length) y.push({ kod: 'hajm_nomalum', soni: h.nomalum.length });
    if (y.length) out.set(a.id, y);
  }
  return out;
}
