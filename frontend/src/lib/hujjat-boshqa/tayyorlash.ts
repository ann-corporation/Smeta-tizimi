/**
 * hujjat-boshqa/tayyorlash.ts — kartadagi «Hujjat» tugmasi uchun: mavjud o'quvchilardan kerakli ma'lumotni yig'ib hujjat quradi.
 * Yangi server funksiya yo'q. Bir marta kiritish: imzochilar, shartnoma, rekvizit — o'zi olinadi (birMartaYukla, kompaniya profili, kontragent reestri).
 */
import { birMartaYukla } from '../hujjat-aylanish/bir-marta-yuklash';
import { kompaniyaProfilOl } from '../../api/kompaniya-profil-yuklovchi';
import { smetaOzgarishQatlamOl, type QoshimchaGuruh, type ZamenaGuruh } from '../../api/t2-ozgarish';
import type { BitimKarta } from '../../api/t2-sotuv';
import type { BuxTolov } from '../../api/t2-bux-hisob';
import type { BajarilmadiQator } from '../../api/t2-bajarilmadi';
import type { IjaraAkt, IjaraKun, IjaraQisqa, IjaraTafsilot } from '../../api/t2-texnika-ijara';
import { bugunToshkent } from '../aosr-sana';
import { profildanRekvizit, type HujjatNatija } from './umumiy';
import { tomonlarYukla } from './yuklash';
import { tolovTopshiriqHujjat } from './tolov-topshiriq';
import { dopKelishuvHujjat } from './dop-kelishuv';
import { korrektirovkaKelishuvHujjat, korrektirovkaVedomostHujjat } from './korrektirovka';
import type { Korrektirovka, ShartnomaQismlar } from '../../api/t2-korrektirovka';
import { zamenaAktiHujjat } from './zamena-akti';
import { bajarilmadiAktiHujjat } from './bajarilmadi-akti';
import { esm7Hujjat } from './esm7';
import { sotuvAktHujjat } from './sotuv-akt';

const kontekstOl = (kid: number, obyektId: number | null) => birMartaYukla(kid, obyektId, null, bugunToshkent());

export async function tolovHujjatTayyorla(kid: number, x: BuxTolov, obyektNom?: string | null): Promise<HujjatNatija> {
  const [tomon, kontekst] = await Promise.all([tomonlarYukla(kid, x.kontragent_id, x.kontragent), kontekstOl(kid, x.obyekt_id)]);
  return tolovTopshiriqHujjat({
    tolov: { id: x.id, sana: x.sana, summa: x.summa, tur: x.tur, yonalish: x.yonalish, hujjat_raqam: x.hujjat_raqam, izoh: x.izoh, shartnoma_raqam: x.shartnoma_raqam, kontragent: x.kontragent },
    tolovchi: tomon.tolovchi, oluvchi: tomon.oluvchi, qqsTolovchi: tomon.qqsTolovchi, shartnomaSana: kontekst.shartnoma?.sana ?? null, kontekst, obyektNom: obyektNom ?? kontekst.obyektNom ?? null,
  });
}
export async function dopKelishuvTayyorla(kid: number, obyektId: number, qator: QoshimchaGuruh, obyektNom?: string | null): Promise<HujjatNatija> {
  return dopKelishuvHujjat({ qator, kontekst: await kontekstOl(kid, obyektId), obyektNom: obyektNom ?? null });
}
/** Korrektirovka paketi: ro'yxat (`vedomost`) yoki bir nechta ishli qo'shimcha kelishuv (`kelishuv`, ilovasi bilan). */
export async function korrektirovkaHujjatTayyorla(tur: 'vedomost' | 'kelishuv', kid: number, obyektId: number, paket: Korrektirovka, shartnoma: ShartnomaQismlar | null): Promise<HujjatNatija> {
  const k = { paket, shartnoma, kontekst: await kontekstOl(kid, obyektId) };
  return tur === 'vedomost' ? korrektirovkaVedomostHujjat(k) : korrektirovkaKelishuvHujjat(k);
}
export async function zamenaHujjatTayyorla(kid: number, obyektId: number, qator: ZamenaGuruh, obyektNom?: string | null): Promise<HujjatNatija> {
  return zamenaAktiHujjat({ qator, kontekst: await kontekstOl(kid, obyektId), obyektNom: obyektNom ?? null });
}
/** Bajarilmagan qiymat yozuvda yo'q: o'zgarish qatlamidagi shu yozuv summasi (server hisobi). Topilmasa/xato bo'lsa — noma'lum (null), 0 emas. */
export async function bajarilmadiHujjatTayyorla(kid: number, obyektId: number, qator: BajarilmadiQator, obyektNom?: string | null): Promise<HujjatNatija> {
  const [kontekst, qatlam] = await Promise.all([kontekstOl(kid, obyektId), smetaOzgarishQatlamOl(obyektId).catch(() => null)]);
  const g = qatlam && qatlam.ok && Array.isArray(qatlam.natija.bajarilmadi?.qatorlar) ? qatlam.natija.bajarilmadi.qatorlar.find((z) => z.id === qator.id) : null;
  return bajarilmadiAktiHujjat({ qator, summa: typeof g?.summa === 'number' ? g.summa : null, kontekst, obyektNom: obyektNom ?? null });
}
export async function esm7HujjatTayyorla(kid: number, p: { ijara: IjaraTafsilot['ijara']; qisqa: IjaraQisqa | null; kunlar: readonly IjaraKun[]; akt: IjaraAkt | null; oy: string }): Promise<HujjatNatija> {
  return esm7Hujjat({ ...p, kontekst: await kontekstOl(kid, p.ijara.obyekt_id) });
}
/** Karta ekranda allaqachon yuklangan (BitimKarta): qayta so'ralmaydi; faqat sotuvchi rekvizitlari (kompaniya profili) olinadi. */
export async function sotuvAktTayyorla(kid: number, karta: BitimKarta): Promise<HujjatNatija> {
  const profil = await kompaniyaProfilOl(kid);
  const rek = profildanRekvizit(profil);
  return sotuvAktHujjat({ karta, sotuvchi: rek, sotuvchiImzochi: rek.rahbar ? [profil.rahbar_lavozimi, rek.rahbar].filter(Boolean).join(' ') : null });
}
