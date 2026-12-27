/**
 * Yuborish navbati: xabar darhol oynada ko'rinadi, keyin server tasdiqlaydi. Aloqa bo'lmasa navbatda qoladi va o'zi qayta ketadi
 * (WebSocket tiklanganda, internet qaytganda, har 15 soniyada). klient_id server tomonda takrorni yutadi — xabar ikki marta tushmaydi.
 * Matn va hujjat kartasi varaq yopilsa ham saqlanadi; fayl faqat shu varaqda (brauzer uni qayta o'qiy olmaydi).
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { pushMarkaz } from '../push/pushMarkaz';
import { t } from '../i18n/til';
import { toast } from '../umumiy/ui/Toast';
import { faylYubor, suhbatApi } from './api';
import type { Harakat, Kutilayotgan, SuhbatHolat, Xabar } from './holat';
import { kechikish, urinishTugadi } from '../lib/qayta-urinish';
import { eskizYasa, hajmMatn, navbatOl, navbatYoz, xabarQisqa, xatoMatn } from './yordamchi';

export const QAYTA_MS = 15_000;
export type Navbat = {
  yubor(k: Kutilayotgan, fayl?: File): void; qayta(k: Kutilayotgan): void; olib(klient_id: string): void;
  foiz: Record<string, number>; rasm(klient_id: string): string | undefined;
};

export function useNavbat(h: SuhbatHolat, dispatch: (a: Harakat) => void, wsOchiq: boolean): Navbat {
  const hRef = useRef(h); hRef.current = h;
  const fayllar = useRef(new Map<string, { f: File; url: string | null }>());
  const ketmoqda = useRef(new Set<string>());
  const [foiz, setFoiz] = useState<Record<string, number>>({});
  const zanjir = useRef<Promise<void>>(Promise.resolve());

  const olibTashla = useCallback((id: string) => {
    const f = fayllar.current.get(id); if (f?.url) { const u = f.url; setTimeout(() => URL.revokeObjectURL(u), 1000); }
    fayllar.current.delete(id);
    setFoiz(z => { if (!(id in z)) return z; const n = { ...z }; delete n[id]; return n; });
  }, []);

  /** HTTP javobi: WebSocket yopiq bo'lsa ro'yxat qatorini ham shu yerda yangilaymiz. */
  const keldi = useCallback((x: Xabar) => {
    dispatch({ t: 'server', f: { t: 'xabar', xabar: x } });
    const e = hRef.current.royxat.find(r => r.suhbat === x.suhbat);
    if (e && !pushMarkaz.snap().ochiq && e.oxirgi_seq < x.seq) dispatch({ t: 'server', f: { t: 'royxat', element: { ...e, oxirgi_seq: x.seq, oxirgi_vaqt: x.vaqt, oxirgi_muallif: x.muallif, oxirgi_korinish: xabarQisqa(x), oqilgan: x.seq, oqilmagan: 0 } } });
  }, [dispatch]);

  const jonat = useCallback(async (k: Kutilayotgan) => {
    if (ketmoqda.current.has(k.klient_id)) return;
    ketmoqda.current.add(k.klient_id);
    try {
      if (k.fayl) {
        const f = fayllar.current.get(k.klient_id);
        if (!f) { dispatch({ t: 'kutilgan_xato', klient_id: k.klient_id, xato: 'FAYL_YOQOLDI' }); return; }
        const r = await faylYubor({ suhbat: k.suhbat, klient_id: k.klient_id, fayl: f.f, matn: k.matn, javob_seq: k.javob_seq, eskiz: k.fayl.rasm ? await eskizYasa(f.f) : null },
          n => setFoiz(z => ({ ...z, [k.klient_id]: n })));
        if (r.ok) { keldi(r.xabar); olibTashla(k.klient_id); return; }
        if (r.code === 'KVOTA_TUGADI') toast(`${xatoMatn(r.code)}${r.limit != null && r.ishlatilgan != null ? ` (${hajmMatn(r.ishlatilgan)} / ${hajmMatn(r.limit)}, ${r.kompaniya ? t('kompaniya diski') : t('shaxsiy disk')})` : ''}`, 'danger', undefined, 8000);
        dispatch({ t: 'kutilgan_xato', klient_id: k.klient_id, xato: r.code });
        return;
      }
      /* Oflayn — urinish emas. Har yuborish sanaladi: chegaradan oshsa sababi bilan to'xtaydi (faqat tugma qayta yuboradi). */
      if (typeof navigator !== 'undefined' && navigator.onLine === false) return;
      const hozir = Date.now();
      if (k.urinish && urinishTugadi(k.urinish, k.birinchi ?? hozir, hozir)) { dispatch({ t: 'kutilgan_xato', klient_id: k.klient_id, xato: 'URINISH_TUGADI' }); return; }
      const urinish = (k.urinish ?? 0) + 1;
      dispatch({ t: 'kutilgan_urinish', klient_id: k.klient_id, urinish, birinchi: k.birinchi ?? hozir, keyingi: hozir + kechikish(urinish) });
      if (!k.karta && pushMarkaz.yubor({ t: 'yubor', suhbat: k.suhbat, klient_id: k.klient_id, matn: k.matn, javob_seq: k.javob_seq })) return;
      const r = k.karta ? await suhbatApi.kartaYubor(k.suhbat, k.klient_id, k.karta, k.matn || null, k.javob_seq) : await suhbatApi.yubor(k.suhbat, k.klient_id, k.matn, k.javob_seq);
      if (r.ok && r.xabar) keldi(r.xabar);
      else if (!r.ok && r.code !== 'TARMOQ') dispatch({ t: 'kutilgan_xato', klient_id: k.klient_id, xato: r.code });
    } finally { ketmoqda.current.delete(k.klient_id); }
  }, [dispatch, keldi, olibTashla]);
  /** Fayllar tanlangan tartibida, birin-ketin ketadi; matn kutib turmaydi. */
  const boshla = useCallback((k: Kutilayotgan) => { if (k.fayl) zanjir.current = zanjir.current.then(() => jonat(k)); else void jonat(k); }, [jonat]);
  /** Taymer kechikishga rioya qiladi; aloqa tiklanganda (WS/online) darhol yuboriladi. */
  const hammasi = useCallback((darhol: boolean) => { for (const k of hRef.current.kutilayotgan) if (!k.xato && !k.fayl && (darhol || !k.keyingi || k.keyingi <= Date.now())) void jonat(k); }, [jonat]);

  // Saqlangan navbat (oldingi varaqdan) — bir marta o'qiladi, keyin har o'zgarishda yoziladi
  const oqildi = useRef<number | null>(null);
  useEffect(() => {
    if (h.men == null) return;
    if (oqildi.current === h.men) { navbatYoz(h.men, h.kutilayotgan); return; }
    oqildi.current = h.men;
    for (const k of navbatOl(h.men)) { dispatch({ t: 'kutilmoqda', k }); if (!k.xato) void jonat(k); }
  }, [h.men, h.kutilayotgan, dispatch, jonat]);

  useEffect(() => { if (wsOchiq) hammasi(true); }, [wsOchiq, hammasi]);
  const kutmoqda = h.kutilayotgan.some(k => !k.xato && !k.fayl);
  useEffect(() => {
    if (!kutmoqda) return;
    const i = setInterval(() => hammasi(false), QAYTA_MS);
    const onlayn = () => hammasi(true);
    window.addEventListener('online', onlayn);
    return () => { clearInterval(i); window.removeEventListener('online', onlayn); };
  }, [kutmoqda, hammasi]);

  const yubor = useCallback((k: Kutilayotgan, fayl?: File) => {
    if (fayl) fayllar.current.set(k.klient_id, { f: fayl, url: k.fayl?.rasm ? URL.createObjectURL(fayl) : null });
    dispatch({ t: 'kutilmoqda', k }); boshla(k);
  }, [dispatch, boshla]);
  const qayta = useCallback((k: Kutilayotgan) => { dispatch({ t: 'kutilgan_qayta', klient_id: k.klient_id }); boshla({ ...k, xato: undefined, urinish: undefined, birinchi: undefined, keyingi: undefined }); }, [dispatch, boshla]);
  const olib = useCallback((id: string) => { dispatch({ t: 'kutilgan_olib', klient_id: id }); olibTashla(id); }, [dispatch, olibTashla]);
  return { yubor, qayta, olib, foiz, rasm: id => fayllar.current.get(id)?.url ?? undefined };
}
