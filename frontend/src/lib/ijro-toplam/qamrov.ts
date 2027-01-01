/**
 * ijro-toplam/qamrov.ts — smeta bo'yicha «hujjat bilan qoplangan / qoplanmagan». Yangi normativ jadval YO'Q: talab faqat
 * tizimda bor qoidalardan — yashirin ish belgisi (АОСР), laboratoriya talabi (lib/ijro-qoida: labTalablari). Holatlar
 * lib/quruvchi/ijro-toliqlik dan (bitta hisob). Faqat fakti bor ishlar.
 */
import { LAB_TALAB_NOM, labTalablari } from '../ijro-qoida';
import type { AktHajm, EskiHajm } from '../akt-hajm';
import type { IjroXarita } from '../quruvchi/sifat';
import { ijroToliqlik, type AosrKirish, type LabKirish, type QamrovKirish } from '../quruvchi/ijro-toliqlik';
import { RAZDELSIZ, type RazdelInfo } from '../razdel-xaritasi';
import type { Yozuv } from './toplam';

export type Yetishmaslik = { ogirlik: number; sabab: string; /** Lab talab turi nomlari (sabab matniga qo'shiladi). */ qoshimcha?: string };
export type QamrovIsh = {
  qatorId: number; kod: string | null; nom: string; razdel: RazdelInfo; qoplangan: boolean; yetishmaydi: Yetishmaslik[];
  birlik: string | null; faktHajm: number; hajm: AktHajm | null;
  /** Yashirin ish, haqiqiy AOSR umuman yo'q. */ aktsiz: boolean;
  /** Yagona kamchilik — akt hajmi yozilmagan: «yo'q» ham, «qoplangan» ham deyilmaydi. */ nomalum: boolean;
  /** Fakti to'liq qaytarilgan, akti qolgan: sonlarga kirmaydi, ro'yxatda ko'rinadi. */ qaytarilgan: boolean;
};
export type RazdelQamrov = { razdel: RazdelInfo; jami: number; qoplangan: number };
export type Qamrov = { ishlar: QamrovIsh[]; razdellar: RazdelQamrov[]; jami: number; qoplangan: number; /** Akti bor, hajmi noma'lum. */ nomalum: number;
  /** Kirish nazorati bog'lanmagan ishlar (o'qilmagan bo'lsa — null). */ sertifikatBogsiz: number | null };

/** Hajm matni: saqlangan aniqlikda (6 xonagacha — faqat suzuvchi nuqta shovqini tashlanadi), vergul bilan; noma'lum — bo'sh. «1000 м3» da 0,0014 = 1,4 м3. */
export const hajmMatni = (v: number | null | undefined): string => (v == null ? '' : (Math.round(v * 1e6) / 1e6).toLocaleString('en-US', { useGrouping: false, maximumFractionDigits: 6 }).replace('.', ','));

export function qamrovHisobi(p: {
  qamrov: readonly QamrovKirish[]; aosrlar: readonly AosrKirish[]; aosrBog: ReadonlyMap<number, readonly number[]>;
  /** null — laboratoriya o'qilmadi: lab talabi tekshirilmaydi (yo'q deb hisoblanmaydi). */
  lab: readonly LabKirish[] | null;
  xarita?: IjroXarita | null; razdel: ReadonlyMap<number, RazdelInfo>;
  aosrHajm?: ReadonlyMap<number, ReadonlyMap<number, number | null>> | null;
  eskiHajm?: EskiHajm | null;
  faolIshlar?: ReadonlyMap<number, { kod?: string | null; nom: string | null; birlik?: string | null }>;
}): Qamrov {
  const t = ijroToliqlik({ qamrov: p.qamrov, aosrlar: p.aosrlar, aosrBog: p.aosrBog, lab: p.lab ?? [], xarita: p.xarita, aosrHajm: p.aosrHajm, eskiHajm: p.eskiHajm, faolIshlar: p.faolIshlar });
  const ishlar: QamrovIsh[] = [];
  for (const q of t.qatorlar) {
    const talab = p.lab ? labTalablari(q.nom) : [];
    if (!q.yashirin && !talab.length && q.aosr === 'kerak_emas') continue; // hujjat talab qilinmaydi
    const y: Yetishmaslik[] = [];
    if (q.aosr === 'yoq') y.push({ ogirlik: 100, sabab: 'AOSR yo‘q (yashirin ish)' });
    if (q.hajm?.holat === 'ortiq') y.push({ ogirlik: 95, sabab: 'Fakt akt hajmidan kam — aktni tekshiring' });
    if (q.hajm?.holat === 'kam') y.push({ ogirlik: 85, sabab: 'Fakt aktdan keyin o‘sgan — qolgan hajmga akt kerak', qoshimcha: `${hajmMatni(q.hajm.farq)} ${q.birlik ?? ''}`.trim() });
    if (q.lab.mosEmas) y.push({ ogirlik: 90, sabab: 'Laboratoriya natijasi mos emas' });
    if (q.sertifikat === 'rad') y.push({ ogirlik: 80, sabab: 'Material rad etilgan' });
    if (q.sertifikat === 'hujjatsiz') y.push({ ogirlik: 70, sabab: 'Material sifat hujjatisiz' });
    if (q.aosr === 'yangi' || q.aosr === 'bor_holat_nomalum') y.push({ ogirlik: 60, sabab: 'AOSR imzolanmagan' });
    if (talab.length && !q.lab.mos && !q.lab.mosEmas) y.push({ ogirlik: 50, sabab: q.lab.kutilmoqda ? 'Laboratoriya natijasi kutilmoqda' : 'Laboratoriya protokoli yo‘q', qoshimcha: talab.map((x) => LAB_TALAB_NOM[x]).join(', ') });
    if (q.sxema === 'yoq') y.push({ ogirlik: 40, sabab: 'Ijro sxemasi yo‘q' });
    if (q.sxema === 'chetda') y.push({ ogirlik: 30, sabab: 'Ijro sxemasida chetlanish' });
    if (q.hajm?.holat === 'nomalum') y.push({ ogirlik: 20, sabab: 'Akt hajmi noma’lum' });
    ishlar.push({ qatorId: q.qatorId, kod: q.kod, nom: q.nom, razdel: p.razdel.get(q.qatorId) ?? RAZDELSIZ, qoplangan: !y.length, yetishmaydi: y.sort((a, b) => b.ogirlik - a.ogirlik),
      birlik: q.birlik, faktHajm: q.faktHajm, hajm: q.hajm, aktsiz: q.aosr === 'yoq', nomalum: y.length === 1 && q.hajm?.holat === 'nomalum', qaytarilgan: q.faktHajm === 0 });
  }
  ishlar.sort((a, b) => (b.yetishmaydi[0]?.ogirlik ?? 0) - (a.yetishmaydi[0]?.ogirlik ?? 0) || (a.kod ?? '').localeCompare(b.kod ?? '', 'ru', { numeric: true }) || a.qatorId - b.qatorId);
  const rz = new Map<number, RazdelQamrov>();
  const sanaladi = ishlar.filter((i) => !i.qaytarilgan);
  for (const i of sanaladi) {
    const k = i.razdel.id ?? 0;
    const r = rz.get(k) ?? { razdel: i.razdel, jami: 0, qoplangan: 0 };
    r.jami++; if (i.qoplangan) r.qoplangan++;
    rz.set(k, r);
  }
  const yolCmp = (a: number[], b: number[]) => { for (let i = 0; i < Math.max(a.length, b.length); i++) { const d = (a[i] ?? -1) - (b[i] ?? -1); if (d) return d; } return 0; };
  return { ishlar, razdellar: [...rz.values()].sort((a, b) => yolCmp(a.razdel.yol, b.razdel.yol)), jami: sanaladi.length, qoplangan: sanaladi.filter((i) => i.qoplangan).length,
    nomalum: sanaladi.filter((i) => i.nomalum).length, sertifikatBogsiz: t.sertifikatBogsiz };
}

/** Smeta ishiga bog'lanmagan dalolatnoma va protokollar — PTO mavjud bog'lash amali bilan biriktiradi. */
export const boglanmaganlar = (yozuvlar: readonly Yozuv[]): Yozuv[] =>
  yozuvlar.filter((y) => !y.qatorIds.length && ['aosr', 'oraliq', 'sinov', 'lab'].includes(y.bolim));
