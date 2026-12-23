/**
 * Tor rol darvozasi (KompaniyaProvider ichida, /admin va /q da): yagona ishi haydovchilik bo'lgan odamga oddiy qobiq o'rniga tor qobiqni chizadi.
 * Kompaniya a'zosi va superadmin uchun hech qanday so'rov ketmaydi va hech narsa o'zgarmaydi (agar «Haydovchi rejimi»ni o'zi yoqmagan bo'lsa).
 * Aniqlab bo'lmasa (server xatosi) — oddiy qobiq: hech kimning ishi yashirilmaydi; oldin haydovchi deb aniqlangan qurilmada esa tor qobiq qoladi.
 */
import { lazy, Suspense, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { SahifaYuklanmoqda } from '../../umumiy/ui/SahifaYuklanmoqda';
import { appEmbedMi } from '../../lib/app-embed';
import { ytProfil, type TashuvchiProfil } from '../../api/t2-yuk-tashish';
import { ishJoylarim } from '../../api/t2-ish-joyi';
import { qobiqOynaMi } from '../reestr';
import { TOR_HAYDOVCHI, torBoshYol, torHolat, torKorinadi, torTab, type TorHolat, type TorIshJoyi } from './torRol';
import { chegara, TorKontekst, torProfilTingla, torXotira, type TorKontekstQiymat } from './torKontekst';

const TorQobiqSahifa = lazy(() => import('./TorQobiqSahifa'));
const Q = TOR_HAYDOVCHI;

type Aniq = { uid: number; holat: TorHolat; profil: TashuvchiProfil | null };

export function TorDarvoza({ children }: { children: ReactNode }) {
  const k = useKompaniya();
  const joy = useLocation();
  const navigate = useNavigate();
  const embed = appEmbedMi();   // Android: ilovaning o'z qobig'i bor
  const oyna = qobiqOynaMi();   // Qobiq ichidagi oyna: qobiqni tashqi sahifa chizadi
  const uid = k.foydalanuvchi?.id ?? null;
  const superadmin = !!k.superadmin;
  const [, qayta] = useState(0);
  const [aniq, setAniq] = useState<Aniq | null>(null);
  const [urinish, setUrinish] = useState(0);

  const royxat = k.kompaniyalar ?? [];
  const azoSoni = royxat.length;
  /* Boshqa ishi borligi a'zoliklardan ko'rinib turibdi — server so'ralmaydi. */
  const nomzod = uid != null && !superadmin && royxat.every((a) => a.turi === 'shaxsiy');
  const tanlov = uid == null ? null : torXotira.tanlov(uid);
  const kerak = uid != null && !embed && !oyna && (nomzod || tanlov === 'tor');

  useEffect(() => {
    if (uid == null || !kerak) return;
    if (torXotira.yoq(uid)) { setAniq({ uid, holat: 'YOQ', profil: null }); return; }
    let tirik = true;
    void (async () => {
      const p = await chegara(ytProfil());
      let yangi: Aniq;
      if (!p?.ok) yangi = { uid, holat: torXotira.holat(uid) ?? 'YOQ', profil: null };
      else {
        const profil = p.natija.tashuvchi;
        let joylar: TorIshJoyi[] = [];
        if (profil && !nomzod) joylar = [{ turi: 'tashkilot', obyektlar: null, azolar: null }];
        else if (profil && azoSoni > 0) {
          const j = await chegara(ishJoylarim());
          /* Ish joylari o'qilmadi: shaxsiy joyida obyekti bor-yo'qligi noma'lum — oldin aniqlangani, bo'lmasa oddiy qobiq (yashirmaymiz). */
          joylar = j ? j.ishJoylari : torXotira.holat(uid) === 'FAQAT' ? [] : [{ turi: 'shaxsiy', obyektlar: null, azolar: null }];
        }
        yangi = { uid, holat: torHolat(superadmin, joylar, profil != null), profil };
        torXotira.yoqQoy(uid, yangi.holat === 'YOQ'); torXotira.holatQoy(uid, yangi.holat);
      }
      if (tirik) setAniq(yangi);
    })();
    return () => { tirik = false; };
  }, [uid, kerak, nomzod, azoSoni, superadmin, urinish]);

  /* Haydovchi sahifasi profilni o'qidi: endi ro'yxatdan o'tgan bo'lsa holat qayta aniqlanadi, aks holda faqat ism va yulduz yangilanadi. */
  const joriy = aniq && aniq.uid === uid ? aniq : null;
  useEffect(() => torProfilTingla((p) => {
    if (uid == null || !p) return;
    if (joriy?.profil) setAniq({ ...joriy, profil: p });
    else if (kerak) { torXotira.yoqQoy(uid, false); setUrinish((n) => n + 1); }
  }), [uid, joriy, kerak]);

  const holat: TorHolat = joriy?.holat ?? (uid != null ? torXotira.holat(uid) : null) ?? 'YOQ';
  const pathname = joy.pathname.replace(/\/+$/, '');
  /* Kompaniyasiz odam «Haydovchi bo'lish»da turibdi: shakl ham toza ekranda, qurilish menyusisiz. */
  const royxatda = nomzod && kerak && joriy != null && holat === 'YOQ' && pathname === torBoshYol(Q);
  const tor = kerak && (torKorinadi(holat, tanlov) || royxatda);
  const kutadi = k.yuklanmoqda && uid == null ? !embed && !oyna && torXotira.songi() : kerak && !joriy && !tor && uid != null && torXotira.holat(uid) == null && (!torXotira.yoq(uid) || pathname === torBoshYol(Q));
  const aniqlandi = uid != null && !kutadi && !oyna && !embed;
  useEffect(() => { if (aniqlandi) torXotira.songiQoy(tor); }, [aniqlandi, tor]);

  const faqat = holat === 'FAQAT' || royxatda;
  const otish = useCallback((kod: string) => { const x = Q.tablar.find((y) => y.kod === kod); if (x) navigate(x.yol); }, [navigate]);
  const och = useCallback(() => {
    if (uid == null) return;
    torXotira.tanlovQoy(uid, 'tor'); torXotira.yoqQoy(uid, false);
    if (oyna) { (window.top ?? window).location.assign(torBoshYol(Q)); return; }
    qayta((n) => n + 1); navigate(torBoshYol(Q));
  }, [uid, oyna, navigate]);
  const yop = useCallback(() => {
    if (uid == null) return;
    torXotira.tanlovQoy(uid, holat === 'FAQAT' ? 'toliq' : null);
    qayta((n) => n + 1); navigate(faqat ? '/admin/kompaniya' : '/admin/yuk-birjasi?m=haydovchi');
  }, [uid, holat, faqat, navigate]);

  const tab = tor ? torTab(Q, joy.pathname, joy.search)?.kod ?? null : null;
  const qiymat = useMemo<TorKontekstQiymat | null>(() => (embed ? null : { rejim: tor ? 'tor' : 'oddiy', tab, faqat, otish, och, yop }), [embed, tor, tab, faqat, otish, och, yop]);

  let ichki: ReactNode = children;
  if (tor) ichki = <Suspense fallback={<SahifaYuklanmoqda />}><TorQobiqSahifa q={Q} tabsiz={royxatda} ism={joriy?.profil?.ism ?? k.foydalanuvchi?.ism ?? ''} reyting={joriy?.profil ? { ortacha: joriy.profil.reyting_ortacha } : null} /></Suspense>;
  else if (kutadi) ichki = <SahifaYuklanmoqda />;
  return <TorKontekst.Provider value={qiymat}>{ichki}</TorKontekst.Provider>;
}
