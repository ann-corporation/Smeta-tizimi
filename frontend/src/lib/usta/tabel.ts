/** Brigadir davomati (sof hisob): bitta kunning belgilari oy tabeliga qo'shiladi, boshqa kunlar tegilmaydi. K - keldi, N - kelmadi. */
import type { HrOtkazildi, HrTabelQator } from '../../api/t2-hr';
import { t } from '../../i18n/til';
import { TABEL_NOMI } from '../hr/hisob';
import type { NavbatYozuv } from './navbat';

export type TabelBelgi = 'K' | 'N';
type Qator = Pick<HrTabelQator, 'kadr_id' | 'kunlar'>;
/**
 * Navbatdagi davomat. `asos` - belgilayotganda ma'lum bo'lgan qiymatlar (kadr -> ruxsat etilganlar, '' - belgisiz): kechikkan yozuv kadrlar
 * tuzatishini bosmasin. Eski yozuvda asos yo'q - belgisiz kun deb olinadi. `ismlar` - rad xabari uchun. `op` - qisman saqlangandan keyingi urinish raqami.
 */
export type TabelYuk = { sana: string; belgilar: Record<string, TabelBelgi>; asos?: Record<string, string[]>; ismlar?: Record<string, string>; op?: string };
export type TabelQoldi = Omit<HrOtkazildi, 'sabab'> & { sabab: HrOtkazildi['sabab'] | 'ish_haqi' };
const kunRaqami = (sana: string) => String(Number(sana.slice(8, 10)));
const YOQ = '';
const asosi = (asos: TabelYuk['asos'], kadr: string): string[] => asos?.[kadr] ?? [YOQ];

/** Serverga ketadigan qatorlar: odamning oydagi mavjud belgilari + shu kun; `kun_asos` bo'yicha server shu kunni qulf ostida qayta tekshiradi. */
export const kunBelgisi = (tabel: readonly Qator[], sana: string, belgilar: Readonly<Record<string, TabelBelgi>>, asos?: TabelYuk['asos']) =>
  Object.entries(belgilar).map(([k, harf]) => ({ kadr_id: Number(k), kunlar: { ...(tabel.find((x) => x.kadr_id === Number(k))?.kunlar ?? {}), [kunRaqami(sana)]: harf }, holat: 'qoralama' as const, kun_asos: { [kunRaqami(sana)]: asosi(asos, k) } }));

/** Kim yoziladi, kim yo'q: serverda belgilayotganda ko'rilmagan boshqa belgi turgan bo'lsa ustidan yozilmaydi. Belgisiz kunni server hal qiladi (odam ko'chgan bo'lishi ham mumkin). */
export function tabelAjrat(tabel: readonly Qator[], p: TabelYuk): { yoziladi: Record<string, TabelBelgi>; zid: TabelQoldi[] } {
  const kun = kunRaqami(p.sana); const yoziladi: Record<string, TabelBelgi> = {}; const zid: TabelQoldi[] = [];
  for (const [k, harf] of Object.entries(p.belgilar)) {
    const hozir = tabel.find((x) => x.kadr_id === Number(k))?.kunlar[kun] ?? YOQ;
    if (hozir && hozir !== harf && !asosi(p.asos, k).includes(hozir)) zid.push({ kadr_id: Number(k), sabab: 'ozgargan', hozir: { [kun]: hozir } });
    else yoziladi[k] = harf;
  }
  return { yoziladi, zid };
}

/** Belgilash paytidagi asos: oxirgi ma'lum server qiymati + shu odamning hali ketmagan o'z belgilari (ular serverda bo'lib qolsa, begona o'zgarish emas). */
export function tabelAsosi(kadrlar: readonly string[], server: Readonly<Record<number, string>>, sana: string, navbat: readonly NavbatYozuv[]): Record<string, string[]> {
  const ketmagan = navbat.filter((y) => y.tur === 'tabel' && !y.xato && y.payload.sana === sana).map((y) => (y.payload as TabelYuk).belgilar);
  return Object.fromEntries(kadrlar.map((k) => [k, [...new Set([server[Number(k)] ?? YOQ, ...ketmagan.flatMap((b) => (b[k] ? [b[k]] : []))])]]));
}

export const tabelQoldiYuk = (p: TabelYuk, qoldi: readonly TabelQoldi[], op: string): TabelYuk => {
  const id = new Set(qoldi.map((x) => String(x.kadr_id)));
  return { ...p, belgilar: Object.fromEntries(Object.entries(p.belgilar).filter(([k]) => id.has(k))), op };
};

/** Brigadirga: kim yozilmadi, nega va hozir nima yozilgan. */
export function tabelXabari(p: TabelYuk, qoldi: readonly TabelQoldi[], saqlandi: number): string {
  const kun = kunRaqami(p.sana);
  const odam = (q: TabelQoldi): string => {
    const ism = p.ismlar?.[String(q.kadr_id)] ?? t('{n}-raqamli xodim', { n: q.kadr_id });
    if (q.sabab === 'obyekt_emas') return t('{ism} - endi sizning obyektingizda emas', { ism });
    if (q.sabab === 'brigada_emas') return t('{ism} - endi sizning brigadangizda emas', { ism });
    if (q.sabab === 'topilmadi') return t('{ism} - xodimlar ro‘yxatida topilmadi', { ism });
    if (q.sabab === 'tabel_tasdiqlangan') return t('{ism} - bu oy tabeli tasdiqlangan', { ism });
    if (q.sabab === 'ish_haqi') return t('{ism} - bu oy ish haqi tasdiqlangan', { ism });
    const h = q.hozir?.[kun]; const nom = h ? (TABEL_NOMI as Record<string, string>)[h] : undefined;
    return h ? t('{ism} - boshqa odam o‘zgartirgan, hozir «{belgi}»', { ism, belgi: nom ? t(nom) : h }) : t('{ism} - boshqa odam belgini olib tashlagan', { ism });
  };
  return [t('Davomat yozilmadi ({sana}): {odamlar}.', { sana: p.sana.split('-').reverse().join('.'), odamlar: qoldi.map(odam).join('; ') }),
    ...(saqlandi > 0 ? [t('Qolgan {n} kishi saqlandi.', { n: saqlandi })] : []), t('Noto‘g‘ri bo‘lsa, kadrlar bo‘limiga ayting.')].join(' ');
}

/** Ekrandagi bugungi belgilar: serverdagi holat, ustidan hali ketmagan (navbatdagi) belgilar - oxirgi bosilgani ustun. */
export function kunHolati(tabel: readonly Qator[], sana: string, navbat: readonly NavbatYozuv[]): Record<number, string> {
  const h: Record<number, string> = {};
  for (const x of tabel) { const b = x.kunlar[kunRaqami(sana)]; if (b) h[x.kadr_id] = b; }
  for (const y of navbat) if (y.tur === 'tabel' && !y.xato && y.payload.sana === sana) for (const [k, b] of Object.entries(y.payload.belgilar as Record<string, TabelBelgi>)) h[Number(k)] = b;
  return h;
}
