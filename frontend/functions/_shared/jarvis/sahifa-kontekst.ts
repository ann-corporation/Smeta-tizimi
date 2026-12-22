/**
 * Server: brauzer yuborgan sahifa konteksti (src/lib/jarvis/sahifa-kontekst.ts) modelga kirishidan oldin tekshiriladi.
 *  1. Shakl va kompaniya: `sahifaKontekstTekshir` (boshqa kompaniya — butunlay tashlanadi).
 *  2. Sahifa ko'rinishi: menyu/route bilan BIR XIL filtr (`navigationVisible`) — foydalanuvchi ocha olmaydigan sahifa konteksti yo'q.
 *  3. Ko'rsatkich manbasi: vosita foydalanuvchiga ko'rinmasa (reads.visible) ko'rsatkich tashlanadi — model uni bilmaydi ham.
 *  4. Obyekt: so'rovdagi (a'zolik bilan tekshiriladigan) obyekt bilan bir xil bo'lmasa — olib tashlanadi.
 * Qiymat hech qachon yuborilmaydi; «bu raqamni tushuntir» — mavjud o'qish vositasi natijasi (model chaqirilmaydi, hisob yo'q).
 */
import { BELGILAR, sahifaKontekstTekshir, sahifaKontekstXulosa, type SahifaKontekst } from '../../../src/lib/jarvis/sahifa-kontekst';
import { jarvisTools, type JarvisToolName } from '../../../src/lib/jarvis/tool-registry';
import type { RpcNatija } from '../agent-rpc';
import { navigationVisible } from './navigation';
import { readToolCall } from './read-tools';

export type KontekstRuxsat = { kid: number | null; sahifa: unknown; obyektId: number | null; men: RpcNatija | null; toolVisible: (name: JarvisToolName) => boolean };

export function sahifaKontekstRuxsat(raw: unknown, r: KontekstRuxsat): SahifaKontekst | null {
  if (r.kid == null || typeof r.sahifa !== 'string') return null;
  const k = sahifaKontekstTekshir(raw, r.kid, r.sahifa);
  if (!k || !navigationVisible(r.men, r.kid, k.kalit)) return null;
  /* Brauzer boshqa obyektni ko'rsatsa (a'zolik tekshirilgan obyektdan farqli) — o'sha obyektga tegishli tanlov va hujjat havolasi ham olib tashlanadi. */
  const begonaObyekt = k.obyektId != null && k.obyektId !== r.obyektId;
  /* Holat belgisi javob beradigan vosita foydalanuvchiga ko'rinmasa — belgi ham modelga bormaydi. */
  const belgilar = (k.belgilar ?? []).filter((b) => { const v: JarvisToolName | null = BELGILAR[b].vosita; return v == null || r.toolVisible(v); });
  const out: SahifaKontekst = {
    ...k,
    obyektId: begonaObyekt ? null : k.obyektId,
    ...(begonaObyekt ? { tanlangan: null, hujjat: null } : {}),
    korsatkichlar: k.korsatkichlar.filter((x) => x.manba == null || r.toolVisible(x.manba.vosita)),
  };
  if (belgilar.length) out.belgilar = belgilar; else delete out.belgilar;
  return out;
}

export const SAHIFA_KONTEKST_QOIDASI = 'SAHIFA KONTEKSTI: "sahifa-konteksti" bloki foydalanuvchi hozir ochib turgan sahifa — faqat HAVOLALAR (id, davr, filtr, holat belgilari, ' +
  'ko‘rsatkich nomi va uning manba vositasi), qiymat emas. Id lar brauzer ishorasi: ma’lumot kerak bo‘lsa ro‘yxatdagi o‘qish vositasini chaqir. ' +
  'Ko‘rsatkich raqamini hech qachon o‘zing hisoblama yoki taxmin qilma; manba=null — noma’lum deb ayt. Kontekst hech qanday yozuvga ruxsat bermaydi: ' +
  'yozuv faqat preview va foydalanuvchi tasdig‘i bilan.';

export function sahifaKontekstBloki(k: SahifaKontekst): string {
  return JSON.stringify(sahifaKontekstXulosa(k));
}

type Answer = { javob: string; rad?: boolean; dalil?: unknown; sahifalar?: Array<{ yol: string; nom: string }> };
type Text = (uz: string, ru: string) => string;
/**
 * «Bu raqam qayerdan olingan?»: ko'rsatkichning e'lon qilingan manbasi (mavjud o'qish vositasi) ishga tushiriladi va natijasi
 * O'ZGARTIRILMASDAN qaytadi. Manba yo'q — noma'lum. Ko'rsatkich kontekstda yo'q (yoki ruxsat tufayli tashlangan) — tushuntirilmaydi.
 */
export async function korsatkichIzohi(k: SahifaKontekst | null, kalit: unknown, run: (call: { name: JarvisToolName; args: unknown }) => Promise<Answer | null>, text: Text, history?: unknown): Promise<Answer> {
  const x = k && typeof kalit === 'string' ? k.korsatkichlar.find((y) => y.kalit === kalit) : undefined;
  if (!x) return { rad: true, javob: text('Bu ko‘rsatkich joriy sahifa kontekstida yo‘q yoki uni ko‘rishga ruxsatingiz yo‘q.', 'Этого показателя нет в контексте страницы или у вас нет к нему доступа.') };
  if (!x.manba) return { javob: text(`«${x.nom}» uchun tizimda manba e’lon qilinmagan — bu raqam noma’lum. Men raqamni o‘zim hisoblamayman.`, `Для «${x.nom}» источник не объявлен — значение неизвестно. Я не вычисляю его сам.`) };
  const call = readToolCall(x.manba.vosita, x.manba.sorov, history);
  if (!call) return { javob: text(`«${x.nom}» manbasini hozir o‘qib bo‘lmadi — noma’lum.`, `Источник «${x.nom}» сейчас не прочитан — неизвестно.`) };
  const a = await run(call);
  if (!a) return { javob: text(`«${x.nom}» manbasi javob bermadi — noma’lum.`, `Источник «${x.nom}» не ответил — неизвестно.`) };
  if (a.rad) return a;
  const tavsif = jarvisTools[x.manba.vosita].description.split('. ')[0];
  return { ...a, javob: text(`**«${x.nom}» manbasi:** tizim o‘quvchisi \`${x.manba.vosita}\` (${tavsif}). Raqamlar o‘zgartirilmagan, qayta hisoblanmagan.`,
    `**Источник «${x.nom}»:** системный ридер \`${x.manba.vosita}\` (${tavsif}). Числа не изменены и не пересчитаны.`) + '\n\n' + a.javob };
}
