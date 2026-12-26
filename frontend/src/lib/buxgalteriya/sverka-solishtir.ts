/**
 * Kontragent bilan akt-sverka: uning aktidan qo'yilgan qatorlarni bizning daftar bilan solishtirish. Toza TS.
 * Uning debeti bizning kreditimiz — summalar ishorasiz (modul) solishtiriladi; qo'shish/ayirish hisob-yadro orqali.
 */
import { ayirma2 } from '../hisob-yadro/yaxlit';

export type Yozuv = { sana: string; summa: number; matn: string | null };
export type Holat = 'mos' | 'sana_farq' | 'summa_farq' | 'faqat_men' | 'faqat_ular';
export type Juft = { holat: Holat; biz: Yozuv | null; ular: Yozuv | null; farq: number | null };

/** «25.12.2026<tab yoki ;>1 200 000,50» yoki «2026-12-25 1200000.50». Tushunilmagan qatorlar alohida qaytadi. */
export function aktMatniOqi(matn: string): { qatorlar: Yozuv[]; tushunilmadi: string[] } {
  const qatorlar: Yozuv[] = [], tushunilmadi: string[] = [];
  for (const xom of matn.split(/\r?\n/)) {
    const s = xom.trim();
    if (!s) continue;
    const m = /^(?:(\d{1,2})\.(\d{1,2})\.(\d{4})|(\d{4})-(\d{2})-(\d{2}))(?:\s*[;\t|]\s*|\s+)(.+)$/.exec(s);
    const qism = m ? m[7].split(/[;\t|]/).map((x) => x.trim()).filter(Boolean) : [];
    let summa: number | null = null, i = qism.length - 1;
    for (; i >= 0; i--) {
      const t = qism[i].replace(/[\s  ]/g, '').replace(/,(\d{1,2})$/, '.$1').replace(/,/g, '');
      if (/^-?\d+(\.\d+)?$/.test(t)) { summa = Math.abs(Number(t)); break; }
    }
    if (!m || summa == null || !summa) { tushunilmadi.push(s); continue; }
    const sana = m[4] ? `${m[4]}-${m[5]}-${m[6]}` : `${m[3]}-${m[2].padStart(2, '0')}-${m[1].padStart(2, '0')}`;
    qatorlar.push({ sana, summa, matn: qism.filter((_, j) => j !== i).join(' · ') || null });
  }
  return { qatorlar, tushunilmadi };
}

/** Avval sana+summa, keyin faqat summa, keyin faqat sana bo'yicha juftlaydi; qolganlari bir tomonda. */
export function sverkaJuftla(biz: readonly Yozuv[], ular: readonly Yozuv[]): Juft[] {
  const qolgan = new Set(ular.map((_, i) => i));
  const natija: Array<Juft | null> = biz.map(() => null);
  const otish = (mos: (a: Yozuv, b: Yozuv) => boolean, holat: Holat) => {
    biz.forEach((a, i) => {
      if (natija[i]) return;
      const j = [...qolgan].find((n) => mos(a, ular[n]));
      if (j == null) return;
      qolgan.delete(j);
      natija[i] = { holat, biz: a, ular: ular[j], farq: ayirma2(a.summa, ular[j].summa) };
    });
  };
  otish((a, b) => a.sana === b.sana && a.summa === b.summa, 'mos');
  otish((a, b) => a.summa === b.summa, 'sana_farq');
  otish((a, b) => a.sana === b.sana, 'summa_farq');
  return [
    ...biz.map((a, i): Juft => natija[i] ?? { holat: 'faqat_men', biz: a, ular: null, farq: a.summa }),
    ...[...qolgan].map((j): Juft => ({ holat: 'faqat_ular', biz: null, ular: ular[j], farq: ayirma2(0, ular[j].summa) })),
  ];
}
