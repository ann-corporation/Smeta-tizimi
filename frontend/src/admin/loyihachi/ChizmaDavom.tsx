/**
 * ChizmaDavom.tsx — WP-22: chizma reyestrining davomi. Yangi sahifa yo'q: bu bo'laklar mavjud sahifalarga (reyestr, АОСР, hajm olish) kiradi.
 *  - JavobsizSavollar: loyihachiga javobsiz savollar — bitta ro'yxat;
 *  - TaasirRoyxati: varaq revizyasi almashganda ta'sirlangan smeta qatorlari / АОСР / o'lchovlar;
 *  - LoyihachiIzohiKorinishi: loyihachi izohi (kim, qachon) varaq ishlatilgan joyda.
 * Pul ko'rsatilmaydi.
 */
import { useEffect, useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { javobsizSavollarOl, type Boglanish, type ToplamKorinishi } from '../../api/t2-loyihachi';
import type { MurojaatQisqa } from '../../api/t2-tomon';
import { bugunToshkent } from '../../lib/aosr-sana';
import { loyihachiIzohi, taasirRoyxati, varaqHolati } from '../../lib/loyihachi/chizma-davom';
import { olchovYukla } from '../../lib/loyihachi/chizma-olchov-saqlash';
import { t } from '../../i18n/til';
import { sana } from '../zakazchik/tomon-yordam';
import { RoyxatSkeleti, XatoQayta } from '../laboratoriya/holat';

/* ───────────── L-05 ───────────── */
export function JavobsizSavollar({ kompaniyaId }: { kompaniyaId: number }) {
  const [royxat, setRoyxat] = useState<Array<MurojaatQisqa & { kechikdi: boolean }> | null>(null);
  const [xato, setXato] = useState('');
  const [tick, setTick] = useState(0);
  useEffect(() => {
    let bekor = false;
    void (async () => {
      try {
        const r = await javobsizSavollarOl(kompaniyaId, bugunToshkent());
        if (bekor) return;
        if (r.ok) { setRoyxat(r.natija); setXato(''); } else setXato(r.error);
      } catch (e) { if (!bekor) setXato(e instanceof Error ? e.message : String(e)); }
    })();
    return () => { bekor = true; };
  }, [kompaniyaId, tick]);
  if (xato) return <XatoQayta matn={xato} qayta={() => { setXato(''); setRoyxat(null); setTick((x) => x + 1); }} />;
  if (!royxat) return <RoyxatSkeleti qatorlar={2} />;
  if (royxat.length === 0) return <p className="text-xs text-text-dim">{t('Javobsiz savol yo‘q')}</p>;
  /* Ikki yo'nalish alohida: menga kelgan (javob men berishim kerak) va men yozgan (javob kutyapman). */
  const guruhlar = [
    { nom: t('Menga kelgan — javob berishim kerak'), qatorlar: royxat.filter((s) => s.menga) },
    { nom: t('Men yozgan — javob kutilyapti'), qatorlar: royxat.filter((s) => !s.menga) },
  ].filter((g) => g.qatorlar.length > 0);
  const kechikkan = royxat.filter((s) => s.kechikdi);
  const eng = [...kechikkan].sort((a, b) => String(a.muddat).localeCompare(String(b.muddat)))[0];
  return (
    <div className="space-y-2 text-xs" data-testid="javobsiz-savollar">
      {eng && <p role="status" className="font-semibold text-warn">{t('{n} ta savol muddati o‘tgan. Eng eskisi: «{nom}» ({muddat}).', { n: kechikkan.length, nom: eng.sarlavha, muddat: sana(eng.muddat) })}</p>}
      {guruhlar.map((g) => (
      <div key={g.nom} className="space-y-1">
        <div className="font-semibold">{g.nom} ({g.qatorlar.length})</div>
        <ul className="space-y-1">{g.qatorlar.map((s) => (
          <li key={s.id} className="flex flex-wrap items-center gap-2 rounded border border-border px-2 py-1">
            <Link className="text-accent underline" to={`/admin/murojaatlar?turi=savol&yonalish=${s.menga ? 'menga' : 'mendan'}&id=${s.id}`}>{s.sarlavha}</Link>
            {s.obyekt_nom && <span className="text-text-dim">{s.obyekt_nom}</span>}
            {s.qarshi_nom && <span className="text-text-dim">{s.menga ? t('Kimdan') : t('Kimga')}: {s.qarshi_nom}</span>}
            {s.muddat ? <span className={s.kechikdi ? 'fz-stamp fz-stamp--warn' : 'text-text-dim'}>{t('Muddat')}: {sana(s.muddat)}{s.kechikdi ? ` — ${t('kechikkan')}` : ''}</span> : <span className="text-text-dim">{t('Muddatsiz')}</span>}
          </li>))}
        </ul>
      </div>))}
    </div>
  );
}

/* ───────────── L-02 ───────────── */
export function TaasirRoyxati({ kompaniyaId, toplam, boglanishlar }: { kompaniyaId: number; toplam: ToplamKorinishi; boglanishlar: Boglanish[] }) {
  const holat = varaqHolati(toplam);
  const [sonlar, setSonlar] = useState<Record<number, number>>({});
  const eski = useMemo(() => toplam.revizyalar.filter((r) => holat.almashtirilgan.includes(r.id)), [toplam.revizyalar, holat.almashtirilgan]);
  /* Effekt ID matniga bog'lanadi: `eski` har chizishda yangi massiv — unga bog'lansa so'rov va chizish cheksiz aylanardi. */
  const eskiKalit = eski.map((r) => r.id).join(',');
  useEffect(() => {
    let bekor = false;
    void (async () => {
      const m: Record<number, number> = {};
      for (const id of eskiKalit ? eskiKalit.split(',').map(Number) : []) { try { const x = await olchovYukla(kompaniyaId, id); if (x.tolam?.olchovlar.length) m[id] = x.tolam.olchovlar.length; } catch { /* mahalliy xato — o'tkazamiz */ } }
      if (!bekor) setSonlar(m);
    })();
    return () => { bekor = true; };
  }, [kompaniyaId, eskiKalit]);
  const royxat = useMemo(() => taasirRoyxati(toplam, boglanishlar, sonlar), [toplam, boglanishlar, sonlar]);
  if (holat.almashtirilgan.length === 0) return null;
  return (
    <div className="space-y-1 rounded border border-warn/40 p-2 text-xs" data-testid="taasir-royxati">
      <div className="font-semibold">{t('Revizya almashgach ko‘rib chiqiladigan ishlar')} (rev. {holat.joriy})</div>
      {royxat.length === 0
        ? <p className="text-text-dim">{t('Eski revizyaga tayangan qator, АОСР yoki o‘lchov topilmadi')}</p>
        : <ul className="space-y-0.5">{royxat.map((b) => (
          <li key={`${b.tur}-${b.id}`}>
            {b.tur === 'qator' ? t('Smeta qatori') : b.tur === 'aosr' ? 'АОСР №' : t('O‘lchovlar')} <b>{b.matn}</b>
            {b.tur === 'olchov' ? ` — ${b.soni} ${t('ta')}` : ''} · rev. {b.ishlatilgan} → {b.joriy}
          </li>))}</ul>}
    </div>
  );
}

/* ───────────── L-06 ───────────── */
export function LoyihachiIzohiKorinishi({ toplam, revizya }: { toplam: Pick<ToplamKorinishi, 'revizyalar' | 'egasi_nom'>; revizya?: number | null }) {
  const iz = loyihachiIzohi(toplam, revizya);
  if (!iz) return null;
  return (
    <p className="whitespace-pre-wrap rounded bg-surface-2 px-2 py-1 text-[11px]" data-testid="loyihachi-izohi">
      <b>{t('Loyihachi izohi')}</b> (rev. {iz.revizya}{iz.kim ? `, ${iz.kim}` : ''}{iz.qachon ? `, ${sana(iz.qachon)}` : ''}): {iz.matn}
    </p>
  );
}
