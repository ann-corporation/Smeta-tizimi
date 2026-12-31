/**
 * Direktor pulti tepasidagi xulosa: kompaniya bugun qanday turibdi — besh gap. Toza hisob: sahifa allaqachon o'qigan pult va panel, ustiga buxgalteriyaning
 * ikki mavjud o'qishi (shu oy to'lovlari, to'lov muddatlari). Yangi formula yo'q; noma'lum — «noma'lum» deyiladi, 0 emas.
 */
import { t } from '../../i18n/til';
import type { RahbarPult } from '../../api/t2-rahbar-pult';
import type { RahbarPanel } from '../../api/t2-rahbar-panel';
import type { BuxTolovMuddat, BuxTolovRoyxat } from '../../api/t2-bux-hisob';
import { yigindi2Qatiy } from '../hisob-yadro/yaxlit';
import type { Manba } from '../idora/ish-royxati';

export type XulosaHolati = 'yuklanmoqda' | 'toza' | 'ogoh' | 'ogir' | 'nomalum';
export type XulosaPul = { nom: string; summa: number | null; sabab?: string };
export type XulosaQatori = { id: 'qaror' | 'pul' | 'ish' | 'obyekt' | 'kechikish'; savol: string; holat: XulosaHolati; gap: string; pul?: XulosaPul[]; izoh?: string; havolalar: Array<{ nom: string; yol: string }> };

const SABAB: Record<string, () => string> = {
  fakt_topshirilmagan: () => t('bajarilgan ish F-2 ga kirmagan'), f2_faktdan_oshgan: () => t('F-2 bajarilgandan ko‘p'), smetadan_oshgan: () => t('hajm smetadan oshgan'),
  f3_chiqarilmagan: () => t('F-3 chiqarilmagan'), sklad_manfiy: () => t('omborda minus qoldiq'),
};

/** Shu oy yo'nalish bo'yicha pul. Yozuv yo'q yoki ro'yxat to'liq kelmagan bo'lsa — noma'lum. Qaytarim yo'nalishi serverda hisobga olingan, shuning uchun modul. */
export function oyPuli(r: BuxTolovRoyxat, yonalish: 'kirim' | 'chiqim'): number | null {
  if (!r.tolovlar.length || r.tolovlar.length >= r.limit) return null;
  return yigindi2Qatiy(r.tolovlar.filter((x) => x.yonalish === yonalish).map((x) => (x.summa != null && x.tur === 'qaytarim' ? Math.abs(x.summa) : x.summa)));
}

/** Server ro'yxatlari qirqib beriladi (xavfli obyekt 5 ta, tasdiq 50 ta): chegaraga yetgan son «kamida». */
const XAVFLI_CHEGARA = 5, TASDIQ_CHEGARA = 50;

export function direktorXulosa(k: {
  pult: Manba<RahbarPult>; panel: Manba<RahbarPanel>; tolov: Manba<BuxTolovRoyxat>; muddat: Manba<BuxTolovMuddat>; bugun: string;
  /** F-2 ni o'zi tasdiqlay oladimi (rahbar rolida bu huquq yo'q: unga «sizdan» deyilmaydi). */
  tasdiqlaydi: boolean;
}): XulosaQatori[] {
  const kutish = (id: XulosaQatori['id'], savol: string, m: Manba<unknown>): XulosaQatori => ({ id, savol, holat: m === undefined ? 'yuklanmoqda' : 'nomalum', gap: m === undefined ? '' : t('Hozir noma’lum: ma’lumotni o‘qib bo‘lmadi.'), havolalar: [] });
  const out: XulosaQatori[] = [];

  const qs = k.tasdiqlaydi ? t('Sizning qaroringiz') : t('Tasdiq navbati');
  if (!k.panel) out.push(kutish('qaror', qs, k.panel));
  else {
    const f2 = k.panel.tasdiq_kutmoqda.filter((x) => x.tur === 'f2'), z = k.panel.tasdiq_kutmoqda.filter((x) => x.tur !== 'f2');
    const n = f2.length + z.length;
    out.push({ id: 'qaror', savol: qs, holat: n ? 'ogoh' : 'toza',
      izoh: n >= TASDIQ_CHEGARA ? t('Ro‘yxatda dastlabki {n} tasi: aslida ko‘proq bo‘lishi mumkin.', { n: TASDIQ_CHEGARA }) : undefined,
      gap: !n ? t('Tasdiq kutayotgan hujjat yo‘q.') : f2.length && z.length ? t('{a} ta F-2 va {b} ta zayavka tasdiq kutmoqda.', { a: f2.length, b: z.length }) : f2.length ? t('{n} ta F-2 tasdiq kutmoqda.', { n: f2.length }) : t('{n} ta zayavka tasdiq kutmoqda.', { n: z.length }),
      havolalar: [...(f2.length ? [{ nom: t('F-2 larni ochish'), yol: `/admin/f2-tarix${f2[0].obyekt_id ? `?obyekt=${f2[0].obyekt_id}` : ''}` }] : []), ...(z.length ? [{ nom: t('Zayavkalarni ochish'), yol: '/admin/xarid' }] : [])] });
  }

  const ps = t('Pul');
  if (k.tolov === undefined || k.muddat === undefined) out.push(kutish('pul', ps, undefined));
  else {
    const sabab = !k.tolov ? t('o‘qib bo‘lmadi') : !k.tolov.tolovlar.length ? t('shu oy to‘lov yozilmagan') : k.tolov.tolovlar.length >= k.tolov.limit ? t('yozuv juda ko‘p, to‘liq o‘qilmadi') : undefined;
    const kirdi = k.tolov ? oyPuli(k.tolov, 'kirim') : null, chiqdi = k.tolov ? oyPuli(k.tolov, 'chiqim') : null;
    const m = k.muddat;
    const hafta = m && m.muddatli_soni > 0 ? m.hafta_summa ?? 0 : null;
    const otgan = m?.royxat?.filter((x) => x.muddat != null && x.muddat < k.bugun).length ?? 0;
    out.push({ id: 'pul', savol: ps, holat: kirdi == null && chiqdi == null && hafta == null ? 'nomalum' : otgan ? 'ogir' : hafta ? 'ogoh' : 'toza',
      gap: kirdi == null || chiqdi == null ? t('Shu oyning puli noma’lum.') : kirdi >= chiqdi ? t('Shu oy kirgan pul chiqqan pulga yetdi.') : t('Shu oy chiqqan pul kirganidan ko‘p.'),
      pul: [{ nom: t('Shu oy kirdi'), summa: kirdi, sabab }, { nom: t('Shu oy chiqdi'), summa: chiqdi, sabab },
        { nom: t('7 kunda to‘lash kerak'), summa: hafta, sabab: !m ? t('o‘qib bo‘lmadi') : hafta == null ? (m.muddatsiz_soni > 0 ? t('to‘lov muddatlari yozilmagan') : t('ochiq qarz yozilmagan')) : undefined }],
      izoh: [otgan ? t('To‘lov muddati o‘tgan: {n} ta.', { n: otgan }) : '', hafta != null && m && m.muddatsiz_soni > 0 ? t('Yana {n} ta qarzda muddat yozilmagan.', { n: m.muddatsiz_soni }) : ''].filter(Boolean).join(' ') || undefined,
      havolalar: [{ nom: t('To‘lovlar'), yol: '/admin/moliya?tab=tolov' }, { nom: t('To‘lash kerak'), yol: '/admin/buxgalteriya?tab=hisobkitob&muddat=7' }] });
  }

  const is = t('Shu oy ishi');
  if (!k.pult) out.push(kutish('ish', is, k.pult));
  else {
    const p = k.pult.bajarildi_oy.paket;
    out.push({ id: 'ish', savol: is, holat: p ? 'toza' : 'nomalum', gap: p ? t('Tasdiqlangan F-2 bo‘yicha bajarilgan ish (QQS siz).') : t('Shu oy uchun tasdiqlangan F-2 summasi yo‘q.'),
      pul: p ? [{ nom: t('Ustamali'), summa: p.ustamali }, { nom: t('Ustamasiz'), summa: p.ustamasiz }] : undefined, havolalar: [{ nom: t('F-2 reestri'), yol: '/admin/f2-reestr' }] });
  }

  const os = t('Qaysi obyekt orqada');
  if (!k.pult) out.push(kutish('obyekt', os, k.pult));
  else {
    const x = k.pult.xavfli;
    const nega = (o: (typeof x)[number]) => { const s = o.sabablar.map((y) => SABAB[y]?.()).find(Boolean) ?? (o.kritik ? t('{n} ta jiddiy signal', { n: o.kritik }) : null); return s ? `${o.nom} (${s})` : o.nom; };
    out.push({ id: 'obyekt', savol: os, holat: x.length ? (x.some((o) => o.kritik > 0) ? 'ogir' : 'ogoh') : 'toza',
      gap: x.length ? `${t('E’tibor kerak')}: ${x.slice(0, 3).map(nega).join('; ')}${x.length > 3 ? ` ${x.length >= XAVFLI_CHEGARA ? t('va yana kamida {n} ta', { n: x.length - 3 }) : t('va yana {n} ta', { n: x.length - 3 })}` : ''}.` : t('Hujjat va hajm bo‘yicha muammoli obyekt topilmadi.'),
      izoh: t('Grafikdan orqada qolgani bu yerda hisoblanmaydi, uni «Bu oy nima kerak» ko‘rsatadi.'),
      havolalar: [...x.slice(0, 1).map((o) => ({ nom: t('Obyektni ochish'), yol: `/admin/holat/${o.obyekt_id}` })), { nom: t('Bu oy nima kerak'), yol: '/admin/moliya?tab=oy' }] });
  }

  const ks = t('Nima kechikdi');
  if (!k.pult) out.push(kutish('kechikish', ks, k.pult));
  else {
    const { predpisaniya: p, topshiriq: tp } = k.pult.kechikkan;
    const k60 = k.panel?.kartalar.debitor.yosh?.k60 ?? k.pult.qarz.debitor.yosh?.k60 ?? null;
    const bor = p.kechikkan + tp.kechikkan;
    out.push({ id: 'kechikish', savol: ks, holat: p.kechikkan || (k60 ?? 0) > 0 ? 'ogir' : tp.kechikkan ? 'ogoh' : 'toza',
      gap: bor ? t('Muddati o‘tgan: {a} ta ko‘rsatma, {b} ta topshiriq.', { a: p.kechikkan, b: tp.kechikkan }) : t('Muddati o‘tgan ko‘rsatma va topshiriq yo‘q.'),
      pul: [{ nom: t('Buyurtmachi 60 kundan beri to‘lamagan (QQS bilan)'), summa: k60, sabab: k60 == null ? t('to‘lov yozuvlari kiritilmagan') : undefined }],
      havolalar: [...(p.kechikkan ? [{ nom: t('Ko‘rsatmalar'), yol: '/admin/murojaatlar' }] : []), ...(tp.kechikkan ? [{ nom: t('Topshiriqlar'), yol: '/admin/topshiriqlar' }] : []), { nom: t('Qarzlar'), yol: '/admin/qarzdorlik' }] });
  }
  return out;
}
