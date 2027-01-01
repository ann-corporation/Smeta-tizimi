/**
 * «Pul qayerda qotgan» — server javobidan xulosa (docs/PUL_VA_ZARAR.md §1–2). Toza funksiya; pul arifmetikasi faqat hisob-yadro.
 * 1–3 joy sotuv narxida (buyurtmachidan olinmagan), 4–5 tannarxda (o'zimiz bog'lab qo'ygan) — bitta songa qo'shilmaydi.
 */
import { t } from '../../i18n/til';
import { pulMatni } from '../format-yagona';
import { ayirma2, qqsAjrat2, yigindi2 } from '../hisob-yadro';
import type { QotganXom, Son } from './turlar';

export type JoyId = 'f2siz' | 'f3siz' | 'tolanmagan' | 'material' | 'avans';
export type JoyQator = { kalit: string; nom: string; izoh: string | null; summa: Son; qqsBilan: Son; kun: number | null; yol: string };
export type Joy = {
  id: JoyId; nom: string; savol: string;
  /** Asosiy summa, QQS siz. null — noma'lum. */
  summa: Son; /** Kelgan to'lov ayrilmagan summa (faqat f3siz). */ yalpi?: Son; /** Ogohlantirish emas, tushuntirish. */ malumot?: string; ustamasiz: Son; qqsBilan: Son; soni: number; kun: number | null;
  /** Yana hisobga kirmagan (narxi yoki summasi noma'lum) qism bor: rasmda shtrix. */
  toliqEmas: boolean;
  top: JoyQator[]; izohlar: string[]; amal: string; yol: string;
};
export type QotganNatija = {
  bosh: string; ikkinchi: string | null; ogoh: string | null;
  buyurtmachida: number; ozimizda: number; joylar: Joy[]; birinchi: { matn: string; amal: string; yol: string } | null;
};

/** Sanadan bugungacha necha kun. Sana yo'q yoki kelajakda — null / 0. */
export function kunlarSoni(dan: string | null | undefined, bugun: string): number | null {
  if (!dan) return null;
  const f = (Date.parse(bugun) - Date.parse(dan.slice(0, 10))) / 86_400_000;
  return Number.isFinite(f) ? Math.max(0, Math.floor(f)) : null;
}

/** Pul matni: sukutda to'liq raqam (yordamchi, hujjat); ekrandagi xulosa qisqa raqam beradi (lib/vizual/matn.ts). */
export type PulMatn = (x: number) => string;
const somToliq: PulMatn = (x) => `${pulMatni(x, 0)} ${t('so‘m')}`;
const obyektYol = (yol: string, id: number | null | undefined) => (id ? `${yol}?obyekt=${id}` : yol);

export function qotganHisobla(x: QotganXom, bugun: string, som: PulMatn = somToliq): QotganNatija {
  const kun = (d: string | null) => kunlarSoni(d, bugun);

  const f2siz: Joy = {
    id: 'f2siz', nom: t('Ish bajarilgan, F-2 qilinmagan'), savol: t('Bajarilgan ish tasdiqlangan F-2 ga kirmagan'),
    summa: x.f2siz.soni === 0 && x.f2siz.nomalum_soni > 0 ? null : x.f2siz.ustamali, ustamasiz: x.f2siz.ustamasiz, qqsBilan: null, soni: x.f2siz.soni, kun: kun(x.f2siz.dan),
    toliqEmas: x.f2siz.nomalum_soni > 0 || x.f2siz.narxsiz_qator_soni > 0,
    top: x.f2siz.top.map((o) => ({ kalit: String(o.obyekt_id), nom: o.nom, summa: o.ustamali, qqsBilan: null, kun: kun(o.dan), yol: obyektYol('/admin/f2-tayyorlash', o.obyekt_id),
      izoh: o.qoralama_ustamali ? t('F-2 qoralamasi bor: {pul}', { pul: som(o.qoralama_ustamali) }) : null })),
    izohlar: [
      ...(x.f2siz.nomalum_soni > 0 ? [t('{n} ta obyektda summa noma’lum — jamiga kirmadi', { n: x.f2siz.nomalum_soni })] : []),
      ...(x.f2siz.narxsiz_qator_soni > 0 ? [t('{n} ta qator narxsiz — haqiqiy summa bundan katta', { n: x.f2siz.narxsiz_qator_soni })] : []),
    ],
    amal: t('F-2 tayyorlash'), yol: obyektYol('/admin/f2-tayyorlash', x.f2siz.top[0]?.obyekt_id),
  };

  const f3Yalpi = x.f3siz.soni > 0 && x.f3siz.nomalum_soni >= x.f3siz.soni ? null : x.f3siz.soni === 0 && x.f3siz.noaniq_soni > 0 ? null : x.f3siz.ustamali;
  // F-3 berilmagan bo'lsa ham buyurtmachi to'lagan qismi «olinmagan pul» emas: server uni shartnomaning o'z F-2 si nisbatida QQS sizga o'tkazib beradi.
  const kelgan = f3Yalpi != null && (x.f3siz.oldindan?.ustamali ?? 0) > 0 ? (x.f3siz.oldindan?.ustamali as number) : 0;
  const f3siz: Joy = {
    id: 'f3siz', nom: t('F-2 tasdiqlangan, F-3 berilmagan'), savol: t('Buyurtmachiga hisob va ESF chiqarilmagan'),
    summa: kelgan ? ayirma2(f3Yalpi, kelgan) : f3Yalpi, yalpi: f3Yalpi,
    malumot: kelgan ? t('F-2 jami {jami}, shundan {pul} buyurtmachidan kelgan (QQS bilan {qqs}): ayirildi', { jami: som(f3Yalpi as number), pul: som(kelgan), qqs: som(x.f3siz.oldindan?.qqs_bilan ?? 0) }) : undefined,
    ustamasiz: kelgan ? null : x.f3siz.ustamasiz, qqsBilan: null, soni: x.f3siz.soni, kun: kun(x.f3siz.dan),
    toliqEmas: x.f3siz.nomalum_soni > 0 || x.f3siz.noaniq_soni > 0 || (x.f3siz.oldindan?.nomalum_soni ?? 0) > 0,
    top: x.f3siz.top.map((o) => ({ kalit: String(o.obyekt_id), nom: o.nom, summa: o.ustamali, qqsBilan: null, kun: kun(o.dan), yol: obyektYol('/admin/nakopitelniy', o.obyekt_id),
      izoh: o.f3_tayyor ? t('{n} ta akt, F-3 qoralamasi bor', { n: o.akt_soni }) : t('{n} ta akt', { n: o.akt_soni }) })),
    izohlar: [
      ...((x.f3siz.oldindan?.nomalum_soni ?? 0) > 0 ? [t('{n} ta shartnomada kelgan to‘lov ayirilmadi: F-2 summasi noma’lum', { n: x.f3siz.oldindan?.nomalum_soni ?? 0 })] : []),
      ...(x.f3siz.nomalum_soni > 0 ? [t('{n} ta akt summasi noma’lum — jamiga kirmadi', { n: x.f3siz.nomalum_soni })] : []),
      ...(x.f3siz.noaniq_soni > 0 ? [t('{n} ta akt F-3 ga kirganmi — aniqlab bo‘lmaydi: F-3 aktga bog‘lanmagan', { n: x.f3siz.noaniq_soni })] : []),
      ...(x.f3siz.esf_yuborilmagan_soni > 0 ? [t('Yana {n} ta F-3 bor, lekin ESF yuborilmagan (summasi keyingi qatorda)', { n: x.f3siz.esf_yuborilmagan_soni })] : []),
    ],
    amal: t('F-3 chiqarish'), yol: obyektYol('/admin/nakopitelniy', x.f3siz.top[0]?.obyekt_id),
  };

  const sh = x.tolanmagan.shartnomalar.map((s) => ({ ...s, siz: s.nds_foiz == null ? null : qqsAjrat2(s.qarz_qqs_bilan, s.nds_foiz) }));
  const foizsiz = sh.filter((s) => s.siz == null).length;
  const shNom = (raqam: string | null, k: string | null) => [k, raqam ? `№ ${raqam}` : null].filter(Boolean).join(', ') || t('Shartnoma');
  const tolanmagan: Joy = {
    id: 'tolanmagan', nom: t('F-3 berilgan, buyurtmachi to‘lamagan'), savol: t('F-3 bo‘yicha to‘lanmagan'),
    summa: sh.length > 0 && foizsiz === sh.length ? null : yigindi2(sh.map((s) => s.siz)), ustamasiz: null,
    qqsBilan: yigindi2(sh.map((s) => s.qarz_qqs_bilan)), soni: x.tolanmagan.soni, kun: kun(x.tolanmagan.dan),
    toliqEmas: foizsiz > 0 || x.tolanmagan.nomalum_soni > 0,
    top: sh.slice(0, 5).map((s) => ({ kalit: String(s.shartnoma_id), nom: shNom(s.raqam, s.kontragent), summa: s.siz, qqsBilan: s.qarz_qqs_bilan, kun: kun(s.dan), yol: '/admin/qarzdorlik', izoh: null })),
    izohlar: [
      ...(foizsiz > 0 ? [t('{n} ta shartnomada QQS foizi noma’lum — QQS siz jamiga kirmadi', { n: foizsiz })] : []),
      ...(x.tolanmagan.nomalum_soni > 0 ? [t('{n} ta F-3 summasi kiritilmagan', { n: x.tolanmagan.nomalum_soni })] : []),
    ],
    amal: t('Qarzni ko‘rish'), yol: '/admin/qarzdorlik',
  };

  const material: Joy = {
    id: 'material', nom: t('Material olingan, hisobdan chiqarilmagan'), savol: t('Ombordagi qoldiq, haqiqiy kirim narxida'),
    summa: x.material.soni > 0 && x.material.top.every((m) => m.summa == null) ? null : x.material.summa, ustamasiz: null, qqsBilan: null, soni: x.material.soni, kun: kun(x.material.dan),
    toliqEmas: x.material.nomalum_soni > 0,
    top: x.material.top.map((m, i) => ({ kalit: `${m.nomi}:${i}`, nom: m.nomi, summa: m.summa, qqsBilan: null, kun: kun(m.dan), yol: obyektYol('/admin/m29', m.obyekt_id),
      izoh: [`${pulMatni(m.qoldiq, 3).replace(/,?0+$/, '')} ${m.birligi ?? ''}`.trim(), m.obyekt ?? t('markaziy ombor'), m.narxsiz ? t('narxi kiritilmagan') : null].filter(Boolean).join(' · ') })),
    izohlar: [
      ...(x.material.nomalum_soni > 0 ? [t('{n} ta materialning narxi kiritilmagan — haqiqiy summa bundan katta', { n: x.material.nomalum_soni })] : []),
      ...(x.material.ortiqcha_chiqim_soni > 0 ? [t('{n} ta material kirimdan ko‘p chiqarilgan — ombor yozuvini tekshiring', { n: x.material.ortiqcha_chiqim_soni })] : []),
    ],
    amal: t('M-29 qilish'), yol: obyektYol('/admin/m29', x.material.top[0]?.obyekt_id),
  };

  const avans: Joy = {
    id: 'avans', nom: t('Subpudratga avans berilgan, akt yo‘q'), savol: t('To‘langan pulga qabul qilingan ish yo‘q'),
    summa: x.avans.soni > 0 ? null : 0, ustamasiz: null, qqsBilan: x.avans.summa_qqs_bilan, soni: x.avans.soni, kun: kun(x.avans.dan),
    toliqEmas: x.avans.nomalum_soni > 0,
    top: x.avans.top.map((s) => ({ kalit: String(s.shartnoma_id), nom: shNom(s.raqam, s.kontragent), summa: null, qqsBilan: s.summa_qqs_bilan, kun: kun(s.dan), yol: '/admin/subpudrat', izoh: null })),
    izohlar: [
      ...(x.avans.soni > 0 ? [t('To‘lovda QQS foizi yozilmagan — shuning uchun jamiga qo‘shilmadi')] : []),
      ...(x.avans.nomalum_soni > 0 ? [t('{n} ta shartnomada akt summasi noma’lum', { n: x.avans.nomalum_soni })] : []),
    ],
    amal: t('Akt so‘rash'), yol: '/admin/subpudrat',
  };

  const joylar = [f2siz, f3siz, tolanmagan, material, avans];
  const buyurtmachida = yigindi2([f2siz.summa, f3siz.summa, tolanmagan.summa]);
  const ozimizda = yigindi2([material.summa]);
  // «Eng ko'pi» buyurtmachidagi pul ichidan: tannarxdagi ombor bilan sotuv narxi solishtirilmaydi.
  const eng = joylar.slice(0, 3).filter((j) => (j.summa ?? 0) > 0).sort((a, b) => (b.summa as number) - (a.summa as number))[0] ?? null;
  const nomalumBor = joylar.some((j) => j.summa == null && j.id !== 'avans') || joylar.some((j) => j.id !== 'avans' && j.izohlar.length > 0);
  const avansBor = x.avans.soni > 0 && (x.avans.summa_qqs_bilan ?? 0) > 0;

  const bosh = !eng && !(ozimizda > 0) && !avansBor
    ? nomalumBor ? t('Qancha pul qotganini hozircha aytib bo‘lmaydi: ma’lumot yetishmaydi.') : t('Qotib qolgan pul topilmadi.')
    : buyurtmachida > 0
      ? t('Buyurtmachidan hali olinmagan pul: {pul} (QQS siz).', { pul: som(buyurtmachida) })
      : t('Buyurtmachida qotgan pul topilmadi.');
  const qismlar = [
    eng ? t('Eng ko‘pi: {joy} — {pul}{kim}.', { joy: eng.nom.charAt(0).toLowerCase() + eng.nom.slice(1), pul: som(eng.summa as number), kim: eng.top[0] ? ` (${eng.top[0].nom})` : '' }) : null,
    ozimizda > 0 ? t('Ombordagi materialda {pul} turibdi.', { pul: som(ozimizda) }) : null,
    avansBor ? t('Subpudratda aktsiz avans: {pul} (QQS bilan).', { pul: som(x.avans.summa_qqs_bilan as number) }) : null,
  ].filter(Boolean);
  const birinchi = eng ?? (ozimizda > 0 ? material : avansBor ? avans : null);
  return {
    bosh, ikkinchi: qismlar.length ? qismlar.join(' ') : null,
    ogoh: nomalumBor && (eng || ozimizda > 0 || avansBor) ? t('Raqamlar to‘liq emas: ba’zi joyda ma’lumot kiritilmagan, haqiqiy summa bundan katta bo‘lishi mumkin.') : null,
    buyurtmachida, ozimizda, joylar,
    birinchi: birinchi ? { matn: birinchi.top[0]?.nom ?? birinchi.nom, amal: birinchi.amal, yol: birinchi.yol } : null,
  };
}
