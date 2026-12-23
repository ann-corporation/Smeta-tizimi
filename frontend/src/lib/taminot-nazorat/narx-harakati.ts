/**
 * NARX HARAKATI — ko'p yillik obyekt uchun: smeta narxi, katalog narxi (chorak bo'yicha) va HAQIQIY xarid narxi (chorak bo'yicha, narxli
 * kirimlardan), qolgan (bajarilmagan) hajm uchun farq pulda. Smeta narxi va qoldiq hajm — mavjud narx dinamikasi paketidan (lib/narx-dinamika,
 * t2_narx_dinamika keshi); bu yerda qayta hisoblanmaydi. Hamma narx QQS siz, ustamasiz. Noma'lum = null.
 *
 * Xarid narxi KOMPANIYANING hamma kirimlaridan olinadi: ombor kirimlarining aksariyati markaziy omborga yoziladi va obyekti ko'rsatilmaydi.
 */
import { ayir, jami, kop2 } from '../hisob-yadro';
import type { NarxDinamikaPaket } from '../narx-dinamika/tiplar';
import { guruhla, materialKaliti, narxlar, type Kirim } from './hisob';
import { choragi, choraklar, foizFarq, mediana } from './statistika';

export type KatalogNarx = { nomi: string; birligi: string | null; narx: number; chorak: string };
export type HarakatResurs = {
  kalit: string; nomi: string; birligi: string; smeta: number; qoldiqHajm: number;
  choraklar: { chorak: string; haqiqiy: number | null; katalog: number | null; faktura: number | null; kirimSoni: number }[];
  /** Eng oxirgi narxli chorakdagi haqiqiy narx (mediana) va o'sha chorak. */
  haqiqiy: number | null; haqiqiyChorak: string | null; katalog: number | null; katalogChorak: string | null;
  farqFoiz: number | null;
  /** (haqiqiy - smeta) x qoldiq hajm; + qimmatlashdi, - arzonladi. Haqiqiy narx noma'lum — null. */
  qoldiqFarq: number | null;
  /** Shu materialning narxi yozilmagan kirimlari — aynan shular narx kutyapti. */
  narxsizKirimlar: number[];
};
export type NarxHarakati = {
  resurslar: HarakatResurs[]; choraklar: string[];
  malum: number; nomalum: number; qoldiqFarq: number | null;
  /** Narxi noma'lum resurslar qoldig'i smeta narxida (qancha pul hali tekshirilmagan). */
  nomalumQoldiqSmeta: number | null;
  /** Paket ro'yxati kesilgan (server faqat eng katta resurslarni beradi). */
  kesilgan: boolean;
};

export function narxHarakatiQur(paket: Pick<NarxDinamikaPaket, 'resurslar' | 'nomalum_resurslar' | 'kesilgan'>, kirimlar: readonly Kirim[], katalog: readonly KatalogNarx[] = [], fakturalar: readonly { kalit: string | null; narx: number; sana: string | null }[] = []): NarxHarakati {
  const kg = guruhla(kirimlar, (x) => materialKaliti(x.nomi, x.birligi));
  const ktg = guruhla(katalog, (x) => materialKaliti(x.nomi, x.birligi));
  const fg = guruhla(fakturalar.filter((x) => x.sana), (x) => x.kalit);
  const resurslar: HarakatResurs[] = [];
  for (const r of [...paket.resurslar, ...paket.nomalum_resurslar]) {
    const kalit = materialKaliti(r.nom, r.birlik);
    // Ish haqi va mashina soatida ombor kirimi bo'lmaydi; smeta narxi yo'q resurs bilan solishtirib bo'lmaydi.
    if (!kalit || r.kat === 'ЧЕЛ' || r.kat === 'МАШ' || !(r.baza_narx > 0)) continue;
    const ks = kg.get(kalit) ?? [];
    const narxli = guruhla(ks.filter((x) => x.narx != null), (x) => choragi(x.sana));
    const kat = guruhla(ktg.get(kalit) ?? [], (x) => x.chorak), fak = guruhla(fg.get(kalit) ?? [], (x) => choragi(x.sana!));
    const hamma = [...new Set([...narxli.keys(), ...kat.keys(), ...fak.keys()])].sort();
    const ch = hamma.length ? choraklar(hamma[0], hamma[hamma.length - 1]).map((c) => ({
      chorak: c, haqiqiy: mediana(narxlar(narxli.get(c) ?? [])), katalog: mediana((kat.get(c) ?? []).map((x) => x.narx)), faktura: mediana((fak.get(c) ?? []).map((x) => x.narx)), kirimSoni: narxli.get(c)?.length ?? 0,
    })) : [];
    const oxH = [...ch].reverse().find((c) => c.haqiqiy != null) ?? null, oxK = [...ch].reverse().find((c) => c.katalog != null) ?? null;
    const haqiqiy = oxH?.haqiqiy ?? null;
    resurslar.push({
      kalit, nomi: r.nom!, birligi: r.birlik!, smeta: r.baza_narx, qoldiqHajm: r.qoldiq_hajm, choraklar: ch,
      haqiqiy, haqiqiyChorak: oxH?.chorak ?? null, katalog: oxK?.katalog ?? null, katalogChorak: oxK?.chorak ?? null,
      farqFoiz: foizFarq(haqiqiy, r.baza_narx),
      qoldiqFarq: haqiqiy == null ? null : kop2(ayir(haqiqiy, r.baza_narx), r.qoldiq_hajm),
      narxsizKirimlar: ks.filter((x) => x.narx == null).map((x) => x.id),
    });
  }
  const malum = resurslar.filter((r) => r.qoldiqFarq != null), nomalum = resurslar.filter((r) => r.qoldiqFarq == null);
  resurslar.sort((a, b) => Math.abs(b.qoldiqFarq ?? 0) - Math.abs(a.qoldiqFarq ?? 0) || kop2(b.smeta, b.qoldiqHajm) - kop2(a.smeta, a.qoldiqHajm) || a.nomi.localeCompare(b.nomi));
  const hch = [...new Set(resurslar.flatMap((r) => r.choraklar.map((c) => c.chorak)))].sort();
  return {
    resurslar, choraklar: hch.length ? choraklar(hch[0], hch[hch.length - 1]) : [], malum: malum.length, nomalum: nomalum.length,
    qoldiqFarq: malum.length ? jami(malum.map((r) => r.qoldiqFarq!)) : null,
    nomalumQoldiqSmeta: nomalum.length ? jami(nomalum.map((r) => kop2(r.smeta, r.qoldiqHajm))) : null,
    kesilgan: paket.kesilgan.malum_jami > paket.kesilgan.malum_royxatda || paket.kesilgan.nomalum_jami > paket.kesilgan.nomalum_royxatda,
  };
}
