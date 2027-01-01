/**
 * NuqsonRoyxati.tsx - obyekt bo'yicha YAGONA KAMCHILIK RO'YXATI (remark, predpisaniya, laboratoriya, UK nuqsonlari).
 * Faqat ko'rish: hech narsa nusxalanmaydi; javob berish/yopish asl modulga bir bosishda o'tadi (havola).
 * Har rol faqat o'ziga serverda ochiq narsani ko'radi; biror manba o'qilmasa - qolgani + qaysi manba yo'qligi aytiladi.
 * Hech narsani to'smaydi: akt/topshirish qarori egasiniki.
 */
import { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { t } from '../../i18n/til';
import { useKompaniya } from '../../umumiy/kontekst/KompaniyaKontekst';
import { toast } from '../../umumiy/ui/Toast';
import { bugunToshkent } from '../../lib/aosr-sana';
import { hseBilanBirlashtir, useHseChoralar, useKamchiliklar } from '../../api/t2-nuqson-royxat';
import {
  MANBALAR, filtrla, hisoblagich, joylar, kechikkanmi, shablonKirishi, tartiblash,
  type Kamchilik, type KamchilikHolat, type KamchilikManba, type KamchilikToplam,
} from '../../lib/nuqson/royxat';

const MANBA_NOMI: Record<KamchilikManba, string> = { remark: 'Zamechaniya', predpisaniya: 'Predpisaniya', lab: 'Laboratoriya', nuqson: 'Topshirish nuqsoni', kafolat: 'Kafolat nuqsoni', hse: 'Mehnat muhofazasi' };
const HOLAT_NOMI: Record<KamchilikHolat, string> = { ochiq: 'Ochiq', tekshiruvda: 'Tuzatildi, tekshiruvda', yopilgan: 'Yopilgan', rad: 'Rad / bekor' };
const MANBA_YETISHMAYDI = { eslatmalar: 'Zamechaniya va predpisaniyalar', nuqsonlar: 'Topshirish nuqsonlari', kafolat: 'Shartnoma bo‘yicha kafolat nuqsonlari', hse: 'Mehnat muhofazasi choralari' } as const;

function Qator({ k, bugun }: { k: Kamchilik; bugun: string }) {
  const kech = kechikkanmi(k, bugun);
  return (
    <li className="fz-card flex flex-col gap-1 p-2.5 text-[13px]" data-testid="kamchilik-qator" data-holat={k.holat}>
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="fz-chip">{t(MANBA_NOMI[k.manba])}</span>
        <span className={`fz-chip ${k.holat === 'ochiq' ? 'fz-chip--warn' : ''}`}>{t(HOLAT_NOMI[k.holat])}</span>
        {kech && <span className="fz-chip fz-chip--danger" data-testid="kamchilik-kech">{t('Muddati o‘tgan')}</span>}
        {k.menga === true && <span className="fz-chip">{t('Menga')}</span>}
      </div>
      <p className="font-medium">{k.sarlavha}</p>
      {k.matn && <p className="text-text-dim">{k.matn}</p>}
      <p className="text-xs text-text-dim">
        {[k.joy, k.qatorMatn].filter(Boolean).join(' · ')}
        {k.muddat ? ` · ${t('muddat')}: ${k.muddat}` : ` · ${t('muddatsiz')}`}
        {k.sana ? ` · ${t('sana')}: ${k.sana}` : ''}
        {k.fotoSoni != null ? ` · ${t('foto')}: ${k.fotoSoni}` : ''}
        {k.bildirgan ? ` · ${t('bildirgan')}: ${k.bildirgan}` : ''}
        {k.masul ? ` · ${t('mas’ul')}: ${k.masul}` : ''}
      </p>
      {(k.holat === 'ochiq' || k.holat === 'tekshiruvda') && (
        <Link to={k.havola} className="fz-btn fz-btn--sm self-start" style={{ minHeight: 44 }}>{k.holat === 'tekshiruvda' ? t('Tekshirish / yopish') : t('Javob berish / yopish')}</Link>
      )}
    </li>
  );
}

export function NuqsonRoyxatiKorinish({ data, bugun, obyektNom, onEksport }: { data: KamchilikToplam; bugun: string; obyektNom?: string | null; onEksport?: (r: Kamchilik[]) => void }) {
  const [menga, setMenga] = useState(false);
  const [kech, setKech] = useState(false);
  const [manba, setManba] = useState<KamchilikManba | ''>('');
  const [joy, setJoy] = useState('');
  const [yopiq, setYopiq] = useState(false);
  const h = useMemo(() => hisoblagich(data.royxat, bugun), [data.royxat, bugun]);
  const korinadi = useMemo(() => tartiblash(filtrla(data.royxat, { menga, kechikkan: kech, manba, joy, yopiqlarniKorsat: yopiq }, bugun), bugun), [data.royxat, menga, kech, manba, joy, yopiq, bugun]);
  const sel = 'rounded-lg border border-border bg-surface-2 px-2 py-1.5 text-[13px] text-text';
  return (
    <section className="fz-card flex flex-col gap-2 p-3" aria-label={t('Kamchiliklar ro‘yxati')} data-testid="kamchilik-royxat">
      <header className="flex flex-wrap items-center gap-2">
        <h3 className="text-sm font-semibold">{t('Kamchiliklar ro‘yxati')}{obyektNom ? ` · ${obyektNom}` : ''}</h3>
        <span className="fz-chip" data-testid="kamchilik-ochiq">{t('Ochiq')}: {h.ochiq}</span>
        <span className={`fz-chip ${h.kechikkan > 0 ? 'fz-chip--danger' : ''}`} data-testid="kamchilik-kechikkan">{t('Muddati o‘tgan')}: {h.kechikkan}</span>
        <span className="fz-chip" data-testid="kamchilik-tekshiruvda">{t('Tekshiruv kutmoqda')}: {h.tekshiruvda}</span>
      </header>
      <p className="text-xs text-text-dim">{t('Faqat ko‘rish: hech narsa to‘silmaydi. Javob berish va yopish — asl bo‘limda.')}</p>
      {data.yetishmaydi.map((y) => (
        <p key={y.manba} role="alert" className="fz-note fz-note--warn" data-testid="kamchilik-yetishmaydi">
          {t('«{nom}» o‘qib bo‘lmadi — ro‘yxat to‘liq emas: bu manbadagi kamchiliklar ko‘rinmayapti.', { nom: t(MANBA_YETISHMAYDI[y.manba]) })} {y.sabab}
        </p>
      ))}
      {data.toliqEmas && <p className="fz-note fz-note--info">{t('Ro‘yxat server chegarasigacha ko‘rsatilgan; eskilari ko‘rinmasligi mumkin.')}</p>}
      <div className="flex flex-wrap items-center gap-2" role="group" aria-label={t('Filtrlar')}>
        <label className="flex min-h-[44px] items-center gap-1.5 text-[13px]"><input type="checkbox" checked={menga} onChange={(e) => setMenga(e.target.checked)} />{t('Mening')}</label>
        <label className="flex min-h-[44px] items-center gap-1.5 text-[13px]"><input type="checkbox" checked={kech} onChange={(e) => setKech(e.target.checked)} />{t('Muddati o‘tgan')}</label>
        <label className="flex min-h-[44px] items-center gap-1.5 text-[13px]"><input type="checkbox" checked={yopiq} onChange={(e) => setYopiq(e.target.checked)} />{t('Yopilganlar ham')}</label>
        <select aria-label={t('Manba')} className={sel} value={manba} onChange={(e) => setManba(e.target.value as KamchilikManba | '')}>
          <option value="">{t('Barcha manbalar')}</option>
          {MANBALAR.map((m) => <option key={m} value={m}>{t(MANBA_NOMI[m])}</option>)}
        </select>
        <select aria-label={t('Bo‘lim / joy')} className={sel} value={joy} onChange={(e) => setJoy(e.target.value)}>
          <option value="">{t('Barcha bo‘limlar')}</option>
          {joylar(data.royxat).map((j) => <option key={j} value={j}>{j}</option>)}
        </select>
        {onEksport && <button type="button" className="fz-btn fz-btn--sm" style={{ minHeight: 44 }} disabled={h.ochiq === 0} onClick={() => onEksport(korinadi)}>{t('Qaydnoma (.xlsx, rus tilida)')}</button>}
      </div>
      {korinadi.length === 0
        ? <p className="text-[13px] text-text-dim" data-testid="kamchilik-bosh">{data.yetishmaydi.length > 0 ? t('Ko‘rinadigan manbalarda mos kamchilik yo‘q.') : t('Mos kamchilik yo‘q.')}</p>
        : <ul className="flex flex-col gap-2" data-testid="kamchilik-ul">{korinadi.map((k) => <Qator key={k.kalit} k={k} bugun={bugun} />)}</ul>}
    </section>
  );
}

export function NuqsonRoyxati({ kompaniyaId, obyektId, obyektNom }: { kompaniyaId: number | null | undefined; obyektId: number | null | undefined; obyektNom?: string | null }) {
  const { joriy } = useKompaniya();
  const q0 = useKamchiliklar(kompaniyaId, obyektId);
  const hse = useHseChoralar(kompaniyaId, obyektId);
  const q = q0.data ? { ...q0, data: hseBilanBirlashtir(q0.data, hse) } : q0;
  const bugun = bugunToshkent();
  if (!kompaniyaId || !obyektId) return null;
  if (q.isLoading) return <p className="text-xs text-text-dim">{t('Kamchiliklar yuklanmoqda…')}</p>;
  if (q.isError || !q.data) {
    const kod = (q.error as { code?: string } | null)?.code;
    return <p role="alert" className="fz-note fz-note--warn" data-testid="kamchilik-xato">{kod === 'HTTP_403' ? t('Bu obyekt uchun kamchiliklar ro‘yxatini ko‘rishga ruxsat yo‘q.') : t('Kamchiliklar ro‘yxatini yuklab bo‘lmadi — bu «kamchilik yo‘q» degani emas.')}</p>;
  }
  const eksport = async (r: Kamchilik[]) => {
    if (!joriy) return;
    const { shablonYoz } = await import('../../lib/hujjat-aylanish/shablon');
    const { downloadBlob } = await import('../../lib/construction-document-control/export/download-helper');
    const { hujjatTokenBilan } = await import('../../lib/token-hujjat');
    const { diskJoy } = await import('../../lib/disk-joy');
    const { SHABLON_TOKEN_KODI } = await import('../../lib/hujjat-aylanish/toliqlik');
    const kirish = { ...shablonKirishi(r, { obyekt: obyektNom ?? null, sana: bugun }), pudratchi: joriy.nom };
    const x = shablonYoz('nuqson_dalolatnoma', kirish);
    const tk = await hujjatTokenBilan({ kompaniyaId: joriy.id, bytes: x.bytes, hujjat: SHABLON_TOKEN_KODI.nuqson_dalolatnoma, disk: diskJoy({ tur: 'hujjat_aylanish', kompaniyaId: joriy.id, qism: '-', qismNom: '', faylNomi: x.faylNomi }), sabab: `kamchilik_qaydnoma · ${obyektNom ?? ''}` }, () => downloadBlob(x.bytes, x.faylNomi));
    if (!tk.ok) { toast(tk.xabar, 'danger'); return; }
    if (tk.xabar) toast(tk.xabar, 'ok');
  };
  return <NuqsonRoyxatiKorinish data={q.data} bugun={bugun} obyektNom={obyektNom} onEksport={(r) => void eksport(r)} />;
}
