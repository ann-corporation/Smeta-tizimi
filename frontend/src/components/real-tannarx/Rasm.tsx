import { t } from '../../i18n/til';
import type { Son } from '../../lib/real-tannarx/turlar';
import { qisqa } from '../../lib/vizual/matn';
import { JuftUstun } from '../vizual/Chizma';

/** Xulosa ostidagi juft ustun: tayyor ikki raqam yonma-yon. Ikkalasi ham noma'lum bo'lsa solishtiradigan narsa yo'q, rasm chizilmaydi. */
function Juft({ nomlar, a, b, yomon }: { nomlar: [string, string]; a: Son; b: Son; yomon: boolean }) {
  if (a == null && b == null) return null;
  return <div className="my-1" data-testid="tannarx-rasm"><JuftUstun m={{ tur: 'juft', asosNomi: nomlar[0], haqiqiyNomi: nomlar[1], asos: a, haqiqiy: b, birlik: null }} yomon={yomon} matn={(v) => (v == null ? t('noma’lum') : qisqa(v))} /></div>;
}
export const SmetaHaqiqiy = ({ y }: { y: { smeta: Son; haqiqiy: Son; farq: Son } }) => <Juft nomlar={[t('Material, smetada'), t('Material, haqiqiy')]} a={y.smeta} b={y.haqiqiy} yomon={(y.farq ?? 0) > 0} />;
export const SmetaBugun = ({ q }: { q: { malumBaza: Son; malumJoriy: Son; farq: Son } }) => <Juft nomlar={[t('Smetada'), t('Bugun')]} a={q.malumBaza} b={q.malumJoriy} yomon={(q.farq ?? 0) > 0} />;
export const YutildiYoqotildi = ({ d }: { d: { tekshirildi: number; foyda: Son; zarar: Son } }) => (d.tekshirildi === 0 ? null : <Juft nomlar={[t('Yutildi'), t('Yo‘qotildi')]} a={d.foyda} b={d.zarar} yomon />);
