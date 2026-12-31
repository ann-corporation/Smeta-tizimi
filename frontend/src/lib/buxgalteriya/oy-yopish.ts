/** Oy yopish ustasining qadamlari: mavjud server tekshiruvi (davr), bank mosligi va «tekshiruv oldi» bandlaridan. Toza TS. */
import { t } from '../../i18n/til';
import { davrHisobla, type DavrTekshirXom } from '../bux-kuchli/davr-tekshir';
import { bankMosligi, tekshiruvBandlari } from './tekshiruv';
import type { BuxJurnal, BuxOsv, BuxTolovRoyxat } from '../../api/t2-bux-hisob';

export type QadamBand = { id: string; nom: string; soni: number | null; summa: number | null; yol: string | null; ost: string | null };
export type Qadam = { id: 'provodka' | 'hujjat' | 'bank' | 'tekshiruv' | 'yopish'; nom: string; holat: 'toza' | 'qoldi' | 'nomalum'; izoh: string | null; bandlar: QadamBand[] };

export function oyOraligi(oy: string): { dan: string; gacha: string } {
  const y = Number(oy.slice(0, 4)), m = Number(oy.slice(5, 7));
  return { dan: `${oy}-01`, gacha: `${oy}-${String(new Date(Date.UTC(y, m, 0)).getUTCDate()).padStart(2, '0')}` };
}

export function oyQadamlari(k: {
  oy: string; davr: DavrTekshirXom | null; osv: BuxOsv | null; jurnal: BuxJurnal | null; tolov: BuxTolovRoyxat | null; yopiq: boolean; tayyor: number;
}): Qadam[] {
  const { dan, gacha } = oyOraligi(k.oy);
  const q = `&dan=${dan}&gacha=${gacha}`;
  const n = k.davr ? davrHisobla(k.davr) : null;
  const bandQil = (b: NonNullable<typeof n>['qoldi'][number]): QadamBand => ({ id: b.kod, nom: b.nom, soni: b.soni, summa: b.summa, yol: b.yol, ost: b.ost ?? b.amal });
  const qadam = (id: Qadam['id'], nom: string, bandlar: QadamBand[], nomalum: string | null): Qadam =>
    ({ id, nom, bandlar, holat: bandlar.length ? 'qoldi' : nomalum ? 'nomalum' : 'toza', izoh: bandlar.length ? null : nomalum });
  const davrYoq = n ? null : t('Server tekshiruvini o‘qib bo‘lmadi.');

  const provodka = (n?.qoldi ?? []).filter((b) => b.kod.startsWith('PROVODKASIZ')).map(bandQil);
  if (k.tayyor > 0 && !provodka.length) provodka.push({ id: 'tayyor', nom: t('Hujjatlardan yozilmagan provodka (hamma davr bo‘yicha)'), soni: k.tayyor, summa: null, yol: null, ost: null });
  const hujjat = (n?.qoldi ?? []).filter((b) => !b.kod.startsWith('PROVODKASIZ') && b.kod !== 'OLDINGI_OY_OCHIQ').map(bandQil);
  const hujjatNomalum = davrYoq ?? (n && n.nomalum.length ? t('{n} ta bandni tekshirib bo‘lmadi.', { n: n.nomalum.length }) : null);

  const bank: QadamBand[] = [];
  const m = bankMosligi(k.osv, k.tolov);
  if (m.holat === 'farq') bank.push({ id: 'bank_farq', nom: t('Bank hisobi to‘lovlar ro‘yxatiga teng emas'), soni: m.provodkasiz || null, summa: m.farq, yol: `/admin/buxgalteriya?tab=tekshiruv${q}`, ost: null });
  for (const r of (k.osv?.qatorlar ?? []).filter((x) => /^5[012]/.test(x.kod) && x.yopilish < 0)) {
    bank.push({ id: `manfiy_${r.kod}`, nom: t('{kod} qoldig‘i manfiy', { kod: r.kod }), soni: null, summa: r.yopilish, yol: `/admin/buxgalteriya?tab=kartochka&hisob=${r.kod}${q}`, ost: null });
  }

  const tekshir = tekshiruvBandlari(k.osv, k.jurnal?.qatorlar ?? null, k.jurnal?.jami ?? 0, k.tolov).filter((b) => b.id !== 'bank_mos' && b.id !== 'manfiy_pul');
  const tBand = tekshir.filter((b) => b.holat === 'farq').map((b): QadamBand => ({ id: b.id, nom: b.nom, soni: b.qatorlar.length, summa: null, yol: `/admin/buxgalteriya?tab=tekshiruv${q}`, ost: null }));
  const tNomalum = tekshir.find((b) => b.holat === 'nomalum')?.sabab ?? null;

  const oldingi = (n?.qoldi ?? []).filter((b) => b.kod === 'OLDINGI_OY_OCHIQ').map(bandQil);
  const yopish: Qadam = k.yopiq
    ? { id: 'yopish', nom: t('Davrni yopish'), holat: 'toza', izoh: t('Bu oy yopilgan.'), bandlar: [] }
    : { id: 'yopish', nom: t('Davrni yopish'), holat: 'qoldi', izoh: null,
      bandlar: [...oldingi, { id: 'yop', nom: t('Oyni qulflash (yopilgan oyga yozuv kirmaydi)'), soni: null, summa: null, yol: '/admin/buxgalteriya?tab=davr', ost: null }] };

  return [
    qadam('provodka', t('Hamma hujjat provodkaga tushganmi'), provodka, davrYoq),
    qadam('hujjat', t('Hujjatlar to‘liqmi (F-3, ESF, narx, ish haqi)'), hujjat, hujjatNomalum),
    qadam('bank', t('Bank va kassa tengmi'), bank, m.holat === 'nomalum' ? m.sabab : null),
    qadam('tekshiruv', t('Takror va xato yozuvlar'), tBand, tNomalum),
    yopish,
  ];
}
