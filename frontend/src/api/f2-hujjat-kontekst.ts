/**
 * Ф-2 hujjati uchun obyekt konteksti — imzolovchilar va shartnoma (shartnoma liniyasidan), nakrutka, podval.
 * F2 tayyorlash va F2 tarixi bir xil manbadan foydalanadi (bitta hujjat — bitta shakl).
 */
import { shartnomaLiniyaOl } from './t2-shartnoma-liniya';
import { t2ObyektNakrutka, type NakrutkaKoeffitsientlar } from './t2-nakrutka';
import { obyektPodvaliOqi, ustamaKontekstXatosi } from './t2-nakrutka-podval';
import { obyektImzoNomlari, profildanImzoSukut, shartnomaImzoNomlari, shartnomaRahbarlari, profildanImzoOz, type ImzoOzProfil } from '../lib/obyekt-imzochi';
import { obyektImzochilarOl } from './obyekt-imzochi';
import { kompaniyaSozlamaOl, kompaniyaSozlamaYoz, type KompaniyaSozlama } from './kompaniya-sozlama-yuklovchi';
import { imzoKontragentlarOl, imzoProfilOl } from './hujjat-imzo-manba';
import { dizaynTozala, hujjatDizayniniOrnat, hujjatDizayniniSaqla, type ImzoNomlar } from '../lib/hujjat-yozuvchi';

/**
 * Kompaniya «Hujjat dizayni» (`hujjat.dizayn._uslub`) → hujjat yozuvchining brauzer nusxasi (egasi 2026-11-06:
 * «dizayn sozlamasi bu hujjatga ta'sir qilmayapti»). Ilgari faqat «Hujjatlar dizayni» sahifasi ochilganda sinxronlanardi —
 * boshqa qurilmada/sessiyada F2 sukut dizayn bilan chiqardi. Endi har hujjat konteksti o'qilganda server qiymati qo'llanadi.
 */
export function kompaniyaDizayniniQoy(soz: Pick<KompaniyaSozlama, 'sozlamalar'> | null | undefined): void {
  if (!soz) return; // server o'qilmadi — joriy nusxa qoladi (jim sukutga tushilmaydi)
  const sv = soz.sozlamalar['hujjat.dizayn']?.qiymat;
  const u = sv && typeof sv === 'object' ? (sv as Record<string, unknown>)._uslub : null;
  if (u && typeof u === 'object') {
    const d = dizaynTozala(u);
    hujjatDizayniniSaqla(d);   // brauzer: keyingi generatorlar localStorage dan o'qiydi
    hujjatDizayniniOrnat(d);   // Worker (localStorage yo'q): shu so'rov uchun modul holati — server dvigateli ham kompaniya dizaynini qo'llaydi
  }
}

const imzoSukutUruglandi = new Set<number>();
/**
 * `hujjat.imzo_tomonlari` hech qachon saqlanmagan bo'lsa — kompaniya profilidan (rahbar → tuzuvchi, bosh hisobchi → tekshiruvchi)
 * olinadi: qaytariladi (shu hujjat uchun) va ruxsat bo'lsa bir marta jimgina saqlanadi. Saqlangan qiymat hech qachon o'zgarmaydi.
 */
export function imzoSukutUrugla(kompaniyaId: number, soz: Pick<KompaniyaSozlama, 'sozlamalar' | 'yozish_mumkin'> | null | undefined, oz: ImzoOzProfil | null): ImzoNomlar | null {
  if (!soz) return null; // sozlama o'qilmadi — «hech qachon saqlanmagan» deb bo'lmaydi
  if (soz.sozlamalar['hujjat.imzo_tomonlari']) return null; // yozuv bor (hatto tozalangan) — foydalanuvchi qarori, qayta urug'lanmaydi
  const sukut = profildanImzoSukut(oz);
  if (sukut && soz.yozish_mumkin && !imzoSukutUruglandi.has(kompaniyaId)) {
    imzoSukutUruglandi.add(kompaniyaId);
    void kompaniyaSozlamaYoz({ kompaniya_id: kompaniyaId, kalit: 'hujjat.imzo_tomonlari', qiymat: { ...sukut } }).catch(() => imzoSukutUruglandi.delete(kompaniyaId));
  }
  return sukut;
}

/** Faqat dizaynni sinxronlash (kontekstsiz eksport yo'llari uchun, masalan F2 tayyorlash). Xato — jim (joriy nusxa qoladi). */
export async function hujjatDizayniniYukla(kompaniyaId: number | null | undefined): Promise<void> {
  if (kompaniyaId == null) return;
  kompaniyaDizayniniQoy(await kompaniyaSozlamaOl(kompaniyaId).catch(() => null));
}
import type { Podval } from '../lib/nakrutka-konstruktor';
import type { SvodYaxlit } from '../lib/svod-yaxlit';

/**
 * svodYaxlit — svod yaxlit bo'limlari: smeta darajasidagi hujjatlar (LRV) VA F2 akti (`f2AktTayyorla`: belgili bo'lim qatorlari
 * ustamasiz, faqat QQS — server `_t2_f2_ustamali` kesim.svod va imzolangan hujjat bilan bir xil) foydalanadi.
 */
export type F2HujjatKonteksti = { imzo: ImzoNomlar; shartnoma: string | null; nakrutka: Partial<NakrutkaKoeffitsientlar> | null; podval: Podval | null; svodYaxlit?: SvodYaxlit | null; nkManba?: string | null;
  /** Ustama/podval o'qilmadi — sabab (smeta darajasidagi hujjatlar bloklanadi; null — hammasi o'qildi). */
  xato?: string | null };

/**
 * Imzo: obyektdagi tayinlangan imzochi > shartnoma tomoni > bo'sh; tuzuvchi/tekshiruvchi — kompaniya sukuti.
 * F2 tayyorlash, F2 tarixi va oylik paket bir xil imzochilarni chiqaradi (bitta resolver: lib/obyekt-imzochi).
 */
export async function f2HujjatKonteksti(kompaniyaId: number, obyektId: number): Promise<F2HujjatKonteksti> {
  const [liniya, nk, imz, soz, profil] = await Promise.all([
    shartnomaLiniyaOl(kompaniyaId).catch(() => null), t2ObyektNakrutka(obyektId).catch(() => null),
    obyektImzochilarOl(kompaniyaId, obyektId).catch(() => null), kompaniyaSozlamaOl(kompaniyaId).catch(() => null),
    imzoProfilOl(kompaniyaId),
  ]);
  let shartnoma: string | null = null;
  if (liniya?.ok) {
    const ob = liniya.natija.obyektlar.find((o) => o.id === obyektId);
    const asosiy = liniya.natija.shartnomalar.find((s) => s.id === ob?.asosiy_shartnoma_id);
    shartnoma = asosiy ? `№ ${asosiy.raqam}${asosiy.nom ? ` — ${asosiy.nom}` : ''}` : null;
  }
  /* Kontragentlar ro'yxati faqat shartnoma tomonining rahbari shartnomaning o'zida yozilmagan bo'lsa kerak. */
  const rahbarsiz = !!liniya?.ok && liniya.natija.shartnomalar.some((s) => (s.asosiy || s.obyektlar.includes(obyektId)) && s.tomonlar.some((t) => !(typeof t.rekvizit?.rahbar === 'string' && t.rekvizit.rahbar.trim())));
  const kontragentlar = rahbarsiz ? await imzoKontragentlarOl(kompaniyaId) : null;
  kompaniyaDizayniniQoy(soz);
  const oz = profildanImzoOz(profil);
  const saqlangan = soz?.sozlamalar['hujjat.imzo_tomonlari']?.qiymat;
  const sukut = saqlangan && typeof saqlangan === 'object' ? saqlangan as ImzoNomlar : imzoSukutUrugla(kompaniyaId, soz, oz);
  const ozTomon = imz?.ok ? imz.natija.mening_tomonim : null;
  const imzo = obyektImzoNomlari({
    imzochilar: imz?.ok ? imz.natija.imzochilar : null,
    shartnoma: liniya?.ok ? shartnomaImzoNomlari(liniya.natija, obyektId) : null,
    rahbarlar: liniya?.ok ? shartnomaRahbarlari(liniya.natija, obyektId, kontragentlar) : null,
    kompaniya: sukut,
    oz, ozTomon,
  });
  // «Podval yo'q» va «o'qilmadi» farqlanadi: o'qish xatosi xato da (jim standartga tushilmaydi).
  const pod = nk?.ok ? await obyektPodvaliOqi(kompaniyaId, obyektId, nk.shartnoma_id ?? null, nk.nakrutka_podval_id ?? null) : null;
  const podval = pod?.ok ? pod.podval : null;
  return { imzo, shartnoma, nakrutka: nk?.ok ? nk.koeffitsientlar ?? null : null, podval, svodYaxlit: nk?.ok ? nk.svod_yaxlit ?? null : null, nkManba: nk?.ok ? nk.nk_manba ?? null : null,
    xato: ustamaKontekstXatosi(nk, pod) };
}

/** F2 hujjati "kimligi" — bir xil F2 (obyekt + oy + raqam) uchun token bir marta olinadi, qayta chiqarish bepul. */
export function f2HujjatKaliti(obyektId: number, oy: string, raqam: string | null | undefined, aktId?: number | null): string | null {
  const r = (raqam ?? '').trim();
  if (r) return `f2:${obyektId}:${oy.slice(0, 7)}:${r}`.slice(0, 200);
  /* Raqamsiz (qoralama) saqlangan F-2: akt bo'yicha barqaror kalit (2026-11-21: avval bayt xeshi edi — fon har yangilaganda (QR/versiya)
     token QAYTA yechilardi). Bitta F-2 = obyekt + oy. Saqlanmagan ko'rinish (akt yo'q) - null (chaqiruvchi mazmun xeshini oladi). */
  return aktId ? `f2:${obyektId}:${oy.slice(0, 7)}:akt${aktId}` : null;
}
