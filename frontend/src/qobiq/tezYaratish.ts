/**
 * «+» menyusining qo'shimcha yorliqlari (faqat sayt): MAVJUD ekranlarga o'tish, yangi forma yo'q. Sahifa ko'rinmasa yoki
 * yozish huquqi bo'lmasa band chiqmaydi. «Hujjat/papka» bu menyuda yo'q (QobiqShell testi shuni talab qiladi). Asosiy ikki band (obyekt, chat) `qobiq-reestr.json` da qoladi (ilovalar bilan umumiy).
 */
import { useRuxsat } from '../umumiy/kontekst/useRuxsat';
import type { NavKontekst } from '../lib/nav/navFiltr';
import { sahifaKalitKorinadi, type QoshishKorinadi } from './reestr';

export function useTezYaratish(nk: NavKontekst): QoshishKorinadi[] {
  const fakt = useRuxsat('fakt.write');
  const ombor = useRuxsat('warehouse.write');
  const xarid = useRuxsat('procurement.write');
  const bandlar: (QoshishKorinadi & { sahifa: string; mumkin: boolean })[] = [
    { kod: 'fakt', nom: 'Fakt kiritish', sahifa: 'fakt', qobiqYol: '/q/a/fakt', mumkin: fakt },
    { kod: 'zayavka', nom: 'Zayavka (material so‘rash)', sahifa: 'logistika', qobiqYol: '/q/a/logistika', mumkin: ombor },
    { kod: 'topshiriq', nom: 'Topshiriq berish', sahifa: 'topshiriqlar', qobiqYol: '/q/a/topshiriqlar', mumkin: true },
    { kod: 'yuk', nom: 'Yuk chaqirish', sahifa: 'yuk-birjasi', qobiqYol: '/q/a/yuk-birjasi?yangi=1', mumkin: xarid },
  ];
  return bandlar.filter((b) => b.mumkin && sahifaKalitKorinadi(b.sahifa, nk)).map(({ kod, nom, qobiqYol }) => ({ kod, nom, qobiqYol }));
}
