/**
 * ijro-toplam/jurnal.ts — topshirish to'plamiga jurnallar: MAVJUD yozuvchilar (jurnalYoz, maxsusJurnalYoz, kirishJurnalYoz) chaqiriladi,
 * ikkinchi shakl yo'q. Umumiy jurnal oy-oy bo'linadi (model bir martada 62 kundan uzun davrni olmaydi).
 */
import { jurnalYigish, type ManbaToplam } from '../ish-jurnali/yigish';
import type { QoshimchaXarita, KunQoshimcha } from '../ish-jurnali/qoshimcha';
import type { TitulKirish } from '../jurnallar/hujjat';
import type { JurnalYozuv } from '../jurnallar/taklif';
import { JURNAL_TURLARI } from '../jurnallar/turlar';
import { oyChegarasi, oySur } from '../jurnallar/oy';
import type { NazoratYozuv } from '../quruvchi/sifat';

export type JurnalFayli = { bytes: Uint8Array; faylNomi: string };
export type JurnalYasovchi = { kalit: string; yasa: () => Promise<JurnalFayli[]> };
export type JurnalToliq = { kunlar: ReadonlyArray<KunQoshimcha & { sana: string }>; yozuvlar: readonly JurnalYozuv[] };
export type JurnalSuzgich = { dan?: string | null; gacha?: string | null; /** Tanlangan razdel ishlari. */ qatorlar?: ReadonlySet<number> | null };

/** Eng erta va eng kech kun orasidagi oylar; chekka oylar filtr davri bilan kesiladi. */
export function jurnalOylari(sanalar: readonly string[], s: JurnalSuzgich = {}): Array<{ dan: string; gacha: string }> {
  const q = sanalar.filter((x) => (!s.dan || x >= s.dan) && (!s.gacha || x <= s.gacha)).sort();
  if (!q.length) return [];
  const out: Array<{ dan: string; gacha: string }> = [];
  for (let oy = q[0].slice(0, 7); oy <= q[q.length - 1].slice(0, 7) && out.length < 240; oy = oySur(oy, 1)) {
    const c = oyChegarasi(oy);
    out.push({ dan: s.dan && s.dan > c.dan ? s.dan : c.dan, gacha: s.gacha && s.gacha < c.gacha ? s.gacha : c.gacha });
  }
  return out;
}

export function jurnalYasovchilar(p: {
  jurnal: JurnalToliq | null; nazorat: readonly NazoratYozuv[]; titul: TitulKirish; suzgich?: JurnalSuzgich;
  /** Umumiy jurnal manbalari (davr bo'yicha o'qish); berilmasa umumiy jurnal yasalmaydi. */
  umumiy?: (dan: string, gacha: string) => Promise<ManbaToplam>;
}): JurnalYasovchi[] {
  const s = p.suzgich ?? {};
  const davrda = (x: string) => (!s.dan || x >= s.dan) && (!s.gacha || x <= s.gacha);
  const qatorda = (id: number | null) => !s.qatorlar || (id != null && s.qatorlar.has(id));
  const out: JurnalYasovchi[] = [];
  const j = p.jurnal;
  const oylar = j ? jurnalOylari(j.kunlar.map((k) => k.sana), s) : [];
  if (j && oylar.length && p.umumiy && !s.qatorlar) {
    const xarita: QoshimchaXarita = Object.fromEntries(j.kunlar.map((k) => [k.sana, k]));
    const ol = p.umumiy;
    out.push({ kalit: 'jurnal:umumiy', yasa: async () => {
      const { jurnalYoz } = await import('../ish-jurnali/hujjat');
      const f: JurnalFayli[] = [];
      for (const o of oylar) {
        const manba = await ol(o.dan, o.gacha);
        if (!manba.fakt.ok) throw new Error('записи о выполненных работах не прочитаны');
        const model = jurnalYigish(manba, o.dan, o.gacha);
        const r = jurnalYoz({ model, qoshimcha: xarita, obyekt: p.titul.obyekt, manzil: p.titul.manzil, shartnoma: p.titul.shartnoma, raqam: p.titul.raqam, tomonlar: p.titul.tomonlar,
          masullar: p.titul.masullar.map((x) => ({ ...x, manba: null })) });
        f.push({ bytes: r.bytes, faylNomi: r.faylNomi });
      }
      return f;
    } });
  }
  for (const tur of j ? JURNAL_TURLARI : []) {
    const y = [...new Map(j!.yozuvlar.filter((x) => x.tur === tur && davrda(x.sana) && qatorda(x.qator_id)).map((x) => [x.id, x] as const)).values()];
    if (y.length) out.push({ kalit: `jurnal:${tur}`, yasa: async () => [(await import('../jurnallar/hujjat')).maxsusJurnalYoz(tur, y, p.titul)] });
  }
  const n = p.nazorat.filter((x) => davrda(x.kirimSana.slice(0, 10)) && qatorda(x.qatorId));
  if (n.length) out.push({ kalit: 'jurnal:kirish', yasa: async () => {
    const [{ kirishJurnalYoz }, { kirishJurnalHujjat }] = await Promise.all([import('../jurnallar/hujjat'), import('../quruvchi/sifat-hujjat')]);
    return [kirishJurnalYoz(kirishJurnalHujjat({ obyekt: p.titul.obyekt ?? '—', yozuvlar: n }), n.map((x) => x.kirimSana.slice(0, 10)), p.titul)];
  } });
  return out;
}
