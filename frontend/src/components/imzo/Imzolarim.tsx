/**
 * Imzolarim - har kim uchun: 1) mendan nima kutilmoqda (imzo va tasdiq, bitta tugma bilan mavjud ekranga), 2) men qo'ygan imzolar va hujjatning hozirgi holati.
 * Yangi manba yo'q: «Sizdan kutilmoqda» (/api/kutilmoqda) va /api/imzo?amal=mening. Kutilayotgan karta summasi bu yerda ko'rsatilmaydi.
 */
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, QrCode } from 'lucide-react';
import { t } from '../../i18n/til';
import { meningImzolarimOl, xatoMatni } from '../../api/t2-imzo';
import { kutilmoqdaOl } from '../../api/t2-kutilmoqda';
import { asosiyAmal, kartaHavolasi, type KartaAmali } from '../../lib/kutilmoqda/kutilmoqda';
import { sanaMatni } from '../../lib/imzo/qr-varaq';
import { Karta, Nota, Skelet, XatoQayta } from '../akkaunt/AkkauntUi';
import { ImzoHolatBelgisi } from './ImzoUi';

const AMAL: Readonly<Record<KartaAmali, string>> = { ochish: 'Ochish', tasdiqlash: 'Tasdiqlash', rad: 'Ko‘rib chiqish', izoh: 'Izoh yozish', javob: 'Javob berish', qabul: 'Qabul qilish', yuklash: 'Yuklash' };
const kunMatni = (s: string) => (/^\d{4}-\d\d-\d\d/.test(s) ? s.slice(0, 10).split('-').reverse().join('.') : s);
const LIMIT = 100;

function Kutilayotgan({ kompaniyaId }: { kompaniyaId: number }) {
  const q = useQuery({ queryKey: ['imzolarim-kutilmoqda', kompaniyaId], queryFn: async () => { const r = await kutilmoqdaOl(kompaniyaId, { limit: LIMIT }); if (!r.ok) throw new Error(r.error); return r.natija; } });
  if (q.isLoading) return <Skelet qatorlar={3} />;
  if (q.isError || !q.data) return <XatoQayta matn={t('Sizdan kutilayotgan hujjatlarni o‘qib bo‘lmadi.')} onQayta={() => void q.refetch()} />;
  const kartalar = q.data.qatorlar.filter((k) => k.tur === 'imzo' || k.tur === 'tasdiq');
  const toliqEmas = q.data.jami > q.data.qatorlar.length;
  return (
    <>
      {!kartalar.length && !toliqEmas && <p className="m-0 text-[13px] text-text-dim">{t('Sizdan imzo yoki tasdiq kutilmayapti.')}</p>}
      <ul className="m-0 p-0 list-none flex flex-col gap-2">
        {kartalar.map((k) => (
          <li key={k.manba_jadval + k.manba_id} className="rounded-md border border-[var(--border)] p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
            <div className="min-w-0">
              <b className="text-[13px] break-words">{k.sarlavha}</b>
              <div className="text-[12px] text-text-dim">{k.tur === 'imzo' ? t('Imzo') : t('Tasdiq')}{k.kimdan ? ` · ${k.kimdan}` : ''}{k.muddat ? <> · <span style={k.kechikkan ? { color: 'var(--danger)', fontWeight: 600 } : undefined}>{k.kechikkan ? t('muddati o‘tgan') : t('muddat')} {kunMatni(k.muddat)}</span></> : ''}</div>
            </div>
            <Link to={kartaHavolasi(k)} className="fz-btn fz-btn--primary shrink-0 justify-center min-h-[44px]">{t(AMAL[asosiyAmal(k.amallar)] ?? 'Ochish')} <ArrowRight size={14} aria-hidden="true" /></Link>
          </li>
        ))}
      </ul>
      {toliqEmas && <Nota tur="info">{t('Ro‘yxat to‘liq emas.')} <Link to="/admin/bugun">{t('Hammasini ochish')}</Link></Nota>}
    </>
  );
}

function Qoyganlarim() {
  const q = useQuery({ queryKey: ['imzo-mening'], queryFn: async () => { const r = await meningImzolarimOl(); if (!r.ok) throw new Error(r.code); return r.imzolar; } });
  if (q.isLoading) return <Skelet qatorlar={3} />;
  if (q.isError || !Array.isArray(q.data)) return <XatoQayta matn={t(xatoMatni((q.error as Error | null)?.message ?? 'SERVER_XATO'))} onQayta={() => void q.refetch()} />;
  if (!q.data.length) return <p className="m-0 text-[13px] text-text-dim">{t('Hali imzo qo‘yilmagan.')}</p>;
  return (
    <ul className="m-0 p-0 list-none flex flex-col gap-2">
      {q.data.map((i, n) => (
        <li key={i.token ?? i.id ?? n} className="rounded-md border border-[var(--border)] p-3 flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0 flex flex-col gap-1">
            <b className="text-[13px] break-words">{i.fayl_nomi || t('Hujjat')}</b>
            <ImzoHolatBelgisi holat={i.holat} />
            <span className="text-[12px] text-text-dim">{sanaMatni(i.vaqt)} · {i.imzolovchi_kompaniya}</span>
          </div>
          {i.token && <Link to={'/t/' + i.token} className="fz-btn shrink-0 justify-center min-h-[44px]"><QrCode size={14} aria-hidden="true" /> {t('Hozirgi holati')}</Link>}
        </li>
      ))}
    </ul>
  );
}

export function Imzolarim({ kompaniyaId }: { kompaniyaId: number | null }) {
  return (
    <div className="flex flex-col gap-3">
      <Karta sarlavha={t('Mendan kutilmoqda')}>{kompaniyaId ? <Kutilayotgan kompaniyaId={kompaniyaId} /> : <Nota tur="warn">{t('Avval kompaniyani tanlang.')}</Nota>}</Karta>
      <Karta sarlavha={t('Men imzolaganlarim')}><Qoyganlarim /></Karta>
    </div>
  );
}
