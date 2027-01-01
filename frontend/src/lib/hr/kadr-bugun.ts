/**
 * Kadrlar xodimining birinchi ekrani: bugun nima kutilmoqda. Toza hisob, faqat mavjud o'qishlardan (HR ro'yxati, oy tabeli, guvohnomalar).
 * Tizimda yo'q narsa taxmin qilinmaydi: buyruq berilgani yozilmaydi (faqat shu qurilmada yozilgan raqam bilinadi), mehnat shartnomasi tugash sanasi va
 * shaxs hujjati muddati uchun maydon yo'q — ekran buni ochiq aytadi.
 */
import { t } from '../../i18n/til';
import type { HrOy, HrXodim } from '../../api/t2-hr';
import { GUVOHNOMA } from '../hse/katalog';
import { oxirgiGuvohnomalar, type HseGuvohnoma } from '../hse/kengaytma';
import { kunQosh, manbaHolati, tartibla, type IshQatori, type IshRoyxati, type Manba } from '../idora/ish-royxati';
import { oldingiOy } from '../buxgalteriya/topilma';
import { muddatiOtganlar, tabelBoshliqlari } from './tekshir';
import type { HrHujjatTuri } from './hujjat/kirish';

export type KadrHujjatIshi = { kadrId: number; ism: string; tur: Exclude<HrHujjatTuri, 'tabel'>; sana: string };
export type KadrBugun = IshRoyxati & { hujjatlar: Record<string, KadrHujjatIshi[]>; otganOy: string };
/** Buyruq kerak bo'lgan oyna: shuncha kun oldin va keyin. */
export const BUYRUQ_ORQAGA = 30;
export const BUYRUQ_OLDINGA = 14;

export function kadrBugun(k: {
  bugun: string; xodimlar: readonly HrXodim[]; buOy: Manba<HrOy>; otganOy: Manba<HrOy>; guvohnomalar: Manba<readonly HseGuvohnoma[]>;
  /** Shu qurilmada hujjat raqami yozilganmi (buyruq rasmiylashtirilgan deb olinadi). */
  raqamBor: (kadrId: number, tur: HrHujjatTuri) => boolean;
}): KadrBugun {
  const q: IshQatori[] = []; const hujjatlar: Record<string, KadrHujjatIshi[]> = {};
  const hr = k.xodimlar.filter((x) => x.hr_bor);
  const oy = oldingiOy(k.bugun);
  const ism = (id: number) => k.xodimlar.find((x) => x.kadr_id === id)?.ism ?? `#${id}`;

  /* O'tgan oy tabeli: shu oyda ishlagan har xodimniki tasdiqlangan bo'lishi kerak. */
  if (k.otganOy) {
    const dan = `${oy}-01`, gacha = `${oy}-31`;
    const ochiq = hr.filter((x) => (!x.qabul_sana || x.qabul_sana <= gacha) && (!x.bosh_sana || x.bosh_sana >= dan)
      && k.otganOy!.tabel.find((z) => z.kadr_id === x.kadr_id)?.holat !== 'tasdiqlangan');
    if (ochiq.length) q.push({ id: 'tabel_yopilmagan', ohang: 'ogir', soni: ochiq.length, matn: t('O‘tgan oy tabeli tasdiqlanmagan'), izoh: t('Tasdiqlanmaguncha buxgalter ish haqini hisoblay olmaydi') });
  }
  if (k.buOy) {
    const bosh = tabelBoshliqlari(hr, k.buOy.kunlar, k.buOy.tabel, k.buOy.tatillar, k.bugun);
    if (bosh.length) q.push({ id: 'tabel_boshliq', ohang: 'ogoh', soni: bosh.length, matn: t('Shu oy tabelida belgilanmagan kunlar bor'), izoh: bosh.slice(0, 3).map((x) => x.ism).join(', ') });
  }
  if (k.guvohnomalar) {
    const g = muddatiOtganlar(oxirgiGuvohnomalar([...k.guvohnomalar]), k.bugun);
    const qator = (id: string, x: typeof g, matn: string) => { if (x.length) q.push({ id, ohang: x.some((y) => y.otgan) ? 'ogir' : 'ogoh', soni: x.length, matn, yol: '/admin/hr?tab=mehnat&bolim=guvohnoma',
      izoh: x.slice(0, 3).map((y) => `${ism(y.kadrId)}${y.tur === 'tibbiy' ? '' : ` (${t(GUVOHNOMA(y.tur)?.uz ?? y.tur)})`}: ${(y.amalGacha as string).split('-').reverse().join('.')}`).join(', ') }); };
    qator('tibbiy', g.filter((x) => x.tur === 'tibbiy'), t('Tibbiy ko‘rik muddati o‘tgan yoki 30 kunda tugaydi'));
    qator('guvohnoma', g.filter((x) => x.tur !== 'tibbiy'), t('Guvohnoma muddati o‘tgan yoki 30 kunda tugaydi'));
  }
  const kartasiz = k.xodimlar.length - hr.length;
  if (kartasiz) q.push({ id: 'kartasiz', ohang: 'ogoh', soni: kartasiz, matn: t('Xodimning HR kartasi to‘ldirilmagan'), izoh: t('Kartasiz xodim tabelga va ish haqiga tushmaydi') });

  /* Buyruqlar: sanasi yaqin yoki yaqinda o'tgan, raqami hali yozilmagan. */
  const oyna = (s: string | null | undefined): s is string => !!s && s >= kunQosh(k.bugun, -BUYRUQ_ORQAGA) && s <= kunQosh(k.bugun, BUYRUQ_OLDINGA);
  const buyruq = (id: string, matn: string, x: KadrHujjatIshi[]) => {
    const r = x.filter((y) => !k.raqamBor(y.kadrId, y.tur));
    if (r.length) { hujjatlar[id] = r; q.push({ id, ohang: 'ogoh', soni: r.length, matn, izoh: t('Ismni bosing: hujjat tayyor ochiladi') }); }
  };
  buyruq('qabul', t('Yangi xodim: qabul buyrug‘i va shartnomasini tekshiring'), hr.filter((x) => oyna(x.qabul_sana)).map((x) => ({ kadrId: x.kadr_id, ism: x.ism, tur: 'qabul_buyruq', sana: x.qabul_sana as string })));
  buyruq('boshash', t('Ishdan bo‘shash: buyrug‘ini tekshiring'), hr.filter((x) => oyna(x.bosh_sana)).map((x) => ({ kadrId: x.kadr_id, ism: x.ism, tur: 'bosh_buyruq', sana: x.bosh_sana as string })));
  const tatil = new Map<number, KadrHujjatIshi>();
  for (const x of k.buOy?.tatillar ?? []) if (x.tur === 'otpusk' && x.holat !== 'bekor' && oyna(x.dan)) tatil.set(x.kadr_id, { kadrId: x.kadr_id, ism: ism(x.kadr_id), tur: 'tatil_buyruq', sana: x.dan });
  buyruq('tatil', t('Shu oy ta’til: buyrug‘ini tekshiring'), [...tatil.values()]);

  return { qatorlar: tartibla(q), hujjatlar, otganOy: oy,
    ...manbaHolati([[k.otganOy, t('o‘tgan oy tabeli')], [k.buOy, t('shu oy tabeli')], [k.guvohnomalar, t('guvohnoma va tibbiy ko‘rik')]]) };
}
