/**
 * Tayyor hujjatlar to'plami: revizyalar reyestri va so'rovlar (RFI) jurnali. Faqat serverdan kelgan ma'lumot; rasmiy matn ruscha.
 */
import { sanaRu } from '../ekran-blank';
import { amalToplam, amaldami } from './chizma-ruxsat';
import { almashtirganRevizya } from './chizma-davom';
import type { ToplamKorinishi } from '../../api/t2-loyihachi';
import type { MurojaatQisqa } from '../../api/t2-tomon';

export const REESTR_BOSHI = ['Объект', 'Лист', 'Стадия', 'Изм.', 'Статус', 'Дата', 'Файл', 'Содержание изменения'];
export function reestrQatorlari(toplamlar: readonly ToplamKorinishi[]): string[][] {
  return [...toplamlar]
    .sort((a, b) => (a.obyekt_nom ?? '').localeCompare(b.obyekt_nom ?? '', 'ru') || a.marka.localeCompare(b.marka, 'ru') || a.varaq.localeCompare(b.varaq, 'ru', { numeric: true }))
    .flatMap((t) => {
      const eski = almashtirganRevizya(amalToplam(t));
      return [...t.revizyalar].sort((a, b) => a.revizya - b.revizya).map((r) => [
        t.obyekt_nom ?? '—', `${t.marka}-${t.varaq}`, t.bosqich === 'PD' ? 'П' : 'РД', String(r.revizya),
        r.holat === 'bekor' ? 'аннулирован' : r.holat === 'qoralama' ? 'проект' : !amaldami(r, t.egasi) ? 'на согласовании' : eski.has(r.id) ? `заменён изм. ${eski.get(r.id)}` : 'в производстве работ',
        sanaRu(r.ruxsat_vaqti), r.fayl ?? '—', r.ozgarish_izohi ?? '—',
      ]);
    });
}

export const RFI_BOSHI = ['№', 'Дата', 'Объект', 'Вопрос', 'Контрагент', 'Направление', 'Срок', 'Статус'];
const RFI_HOLAT: Record<string, string> = { qoralama: 'проект', ochiq: 'открыт', bajarildi: 'отвечен', yopildi: 'закрыт', bekor: 'отменён' };
export function rfiQatorlari(murojaatlar: readonly MurojaatQisqa[]): string[][] {
  return [...new Map(murojaatlar.filter((m) => m.turi === 'savol').map((m) => [m.id, m])).values()]
    .sort((a, b) => a.id - b.id)
    .map((m) => [String(m.id), sanaRu(m.yaratildi), m.obyekt_nom ?? '—', m.sarlavha, m.qarshi_nom ?? '—', m.menga ? 'входящий' : 'исходящий',
      sanaRu(m.muddat), `${RFI_HOLAT[m.holat] ?? m.holat}${m.kechikkan ? ', просрочен' : ''}`]);
}
