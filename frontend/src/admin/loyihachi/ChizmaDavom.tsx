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

/* ───────────── L-05 ───────────── */
export function JavobsizSavollar({ kompaniyaId }: { kompaniyaId: number }) {
  const [royxat, setRoyxat] = useState<Array<MurojaatQisqa & { kechikdi: boolean }> | null>(null);
  const [xato, setXato] = useState('');
  useEffect(() => {
    let bekor = false;
    void javobsizSavollarOl(kompaniyaId, bugunToshkent()).then((r) => {
      if (bekor) return;
      if (r.ok) { setRoyxat(r.natija); setXato(''); } else setXato(r.error);
    });
    return () => { bekor = true; };
  }, [kompaniyaId]);
  if (xato) return <p role="alert" className="text-xs text-danger">{xato}</p>;
  if (!royxat) return <p className="text-xs text-text-dim">{t('Yuklanmoqda…')}</p>;
  if (royxat.length === 0) return <p className="text-xs text-text-dim">{t('Javobsiz savol yo‘q')}</p>;
  return (
    <ul className="space-y-1 text-xs" data-testid="javobsiz-savollar">{royxat.map((s) => (
      <li key={s.id} className="flex flex-wrap items-center gap-2 rounded border border-border px-2 py-1">
        <Link className="text-accent underline" to="/admin/murojaatlar?turi=savol">{s.sarlavha}</Link>
        {s.obyekt_nom && <span className="text-text-dim">{s.obyekt_nom}</span>}
        {s.qarshi_nom && <span className="text-text-dim">{s.menga ? t('Kimdan') : t('Kimga')}: {s.qarshi_nom}</span>}
        {s.muddat ? <span className={s.kechikdi ? 'fz-stamp fz-stamp--warn' : 'text-text-dim'}>{t('Muddat')}: {sana(s.muddat)}{s.kechikdi ? ` — ${t('kechikkan')}` : ''}</span> : <span className="text-text-dim">{t('Muddatsiz')}</span>}
      </li>))}
    </ul>
  );
}

/* ───────────── L-02 ───────────── */
export function TaasirRoyxati({ kompaniyaId, toplam, boglanishlar }: { kompaniyaId: number; toplam: ToplamKorinishi; boglanishlar: Boglanish[] }) {
  const holat = varaqHolati(toplam);
  const [sonlar, setSonlar] = useState<Record<number, number>>({});
  const eski = useMemo(() => toplam.revizyalar.filter((r) => holat.almashtirilgan.includes(r.id)), [toplam.revizyalar, holat.almashtirilgan]);
  useEffect(() => {
    let bekor = false;
    void (async () => {
      const m: Record<number, number> = {};
      for (const r of eski) { try { const x = await olchovYukla(kompaniyaId, r.id); if (x.tolam?.olchovlar.length) m[r.id] = x.tolam.olchovlar.length; } catch { /* mahalliy xato — o'tkazamiz */ } }
      if (!bekor) setSonlar(m);
    })();
    return () => { bekor = true; };
  }, [kompaniyaId, eski]);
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
