/**
 * useKunSinx — umumiy jurnalning kunlik qismi: brauzer qoralamasi + server (lib/jurnallar/sinx.ts qoidalari).
 * Har tahrir darhol brauzerga yoziladi; serverga kechiktirib (yoki tasdiqda darhol) yuboriladi; yuborilmagani navbatda qoladi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { jurnalOl, kunSaqla, kunlarImport, jurnalKodMatni, type JurnalMalumot } from '../../../api/t2-jurnallar';
import { birlashtir, kochadiganKunlar, kochdiKalit, navbatOl, navbatYoz } from '../../../lib/jurnallar/sinx';
import { qoshimchaOl, qoshimchaYoz, type KunQoshimcha, type QoshimchaXarita } from '../../../lib/ish-jurnali/qoshimcha';

export type SinxHolat = { server: 'yuklanmoqda' | 'ishlaydi' } | { server: 'yoq'; sabab: string };
const ombor = () => globalThis.localStorage;
const KECHIKISH = 1200;

export function useKunSinx(kompaniyaId: number, obyektId: number | null, dan: string, gacha: string, qatorIds: readonly number[] | null) {
  const [xarita, setXarita] = useState<QoshimchaXarita>({});
  const [malumot, setMalumot] = useState<JurnalMalumot | null>(null);
  const [holat, setHolat] = useState<SinxHolat>({ server: 'yuklanmoqda' });
  const [ogoh, setOgoh] = useState<string | null>(null);
  const [yangilash, setYangilash] = useState(0);
  const versiya = useRef(new Map<string, number>());
  const zanjir = useRef<Promise<void>>(Promise.resolve());
  const taymer = useRef(new Map<string, ReturnType<typeof setTimeout>>());
  const ulangan = useRef(false);

  useEffect(() => {
    versiya.current = new Map(); ulangan.current = false; setMalumot(null); setOgoh(null); setHolat({ server: 'yuklanmoqda' });
    setXarita(obyektId != null ? qoshimchaOl(ombor(), kompaniyaId, obyektId) : {});
  }, [kompaniyaId, obyektId]);

  /* Navbatga qo'yilgan kunni yuboradi (ketma-ket: o'z tahririmiz o'zimizga «eskirgan versiya» bo'lmasin). */
  const yubor = useCallback((oid: number, sana: string) => {
    zanjir.current = zanjir.current.then(async () => {
      const navbat = navbatOl(ombor(), kompaniyaId, oid);
      if (!(sana in navbat)) return;
      const q = qoshimchaOl(ombor(), kompaniyaId, oid)[sana];
      if (!q) return;
      const r = await kunSaqla(kompaniyaId, oid, sana, versiya.current.get(sana) ?? navbat[sana], q);
      const hozir = navbatOl(ombor(), kompaniyaId, oid);
      if (r.ok === true) {
        versiya.current.set(sana, r.kun.versiya);
        const keyin = qoshimchaOl(ombor(), kompaniyaId, oid)[sana];
        if (JSON.stringify(keyin) === JSON.stringify(q)) { delete hozir[sana]; navbatYoz(ombor(), kompaniyaId, oid, hozir); }
        setOgoh(null);
        return;
      }
      if (r.code === 'VERSIYA_ESKI' && r.server) {
        // Boshqa odam ham yozgan: matningiz saqlanadi; keyingi tasdiq/tahrir ongli ravishda ustiga yozadi.
        versiya.current.set(sana, r.server.versiya);
        hozir[sana] = r.server.versiya; navbatYoz(ombor(), kompaniyaId, oid, hozir);
      }
      setOgoh(r.code === 'VERSIYA_ESKI' ? 'Bu kunga boshqa odam ham yozgan. Matnni tekshirib, qayta tasdiqlang.' : jurnalKodMatni(r.code));
    }).catch(() => { /* navbatda qoladi */ });
  }, [kompaniyaId]);

  const tayyor = qatorIds != null;
  const idKalit = (qatorIds ?? []).join(',');
  useEffect(() => {
    if (obyektId == null || !tayyor) return;
    let b = false;
    const oid = obyektId;
    const ids = idKalit ? idKalit.split(',').map(Number) : [];
    void (async () => {
      let r = await jurnalOl(kompaniyaId, oid, dan, gacha, ids);
      if (b) return;
      if (r.ok === false) { setMalumot(null); setHolat({ server: 'yoq', sabab: jurnalKodMatni(r.code) }); return; }
      // Bir martalik ko'chirish: brauzerdagi kunlar serverga (serverda bori ustiga yozilmaydi; brauzerdagisi o'chirilmaydi).
      if (!ombor()?.getItem(kochdiKalit(kompaniyaId, oid))) {
        const kunlar = kochadiganKunlar(qoshimchaOl(ombor(), kompaniyaId, oid));
        const imp = kunlar.length ? await kunlarImport(kompaniyaId, oid, kunlar) : null;
        if (!imp || imp.ok === true) {
          try { ombor()?.setItem(kochdiKalit(kompaniyaId, oid), '1'); } catch { /* xotira yopiq */ }
          if (imp) {
            const navbat = navbatOl(ombor(), kompaniyaId, oid);
            for (const s of imp.yozildi) delete navbat[s];
            navbatYoz(ombor(), kompaniyaId, oid, navbat);
            if (imp.yozildi.length) { r = await jurnalOl(kompaniyaId, oid, dan, gacha, ids); if (b || r.ok === false) return; }
          }
        }
      }
      const javob = r as JurnalMalumot;
      for (const k of javob.kunlar) versiya.current.set(k.sana, k.versiya);
      ulangan.current = true;
      setMalumot(javob); setHolat({ server: 'ishlaydi' });
      setXarita(birlashtir(qoshimchaOl(ombor(), kompaniyaId, oid), javob.kunlar, navbatOl(ombor(), kompaniyaId, oid)));
      for (const sana of Object.keys(navbatOl(ombor(), kompaniyaId, oid))) yubor(oid, sana);
    })();
    return () => { b = true; };
  }, [kompaniyaId, obyektId, dan, gacha, tayyor, idKalit, yangilash, yubor]);

  const yoz = useCallback((sana: string, q: KunQoshimcha, darhol = false) => {
    if (obyektId == null) return;
    const oid = obyektId;
    const yangi = { ...qoshimchaOl(ombor(), kompaniyaId, oid), [sana]: q };
    qoshimchaYoz(ombor(), kompaniyaId, oid, yangi);
    setXarita((x) => ({ ...x, [sana]: q }));
    const navbat = navbatOl(ombor(), kompaniyaId, oid);
    if (!(sana in navbat)) { navbat[sana] = versiya.current.get(sana) ?? null; navbatYoz(ombor(), kompaniyaId, oid, navbat); }
    clearTimeout(taymer.current.get(sana));
    if (!ulangan.current) return;
    if (darhol) yubor(oid, sana); else taymer.current.set(sana, setTimeout(() => yubor(oid, sana), KECHIKISH));
  }, [kompaniyaId, obyektId, yubor]);

  return { xarita, malumot, holat, ogoh, yoz, qayta: useCallback(() => setYangilash((n) => n + 1), []) };
}
