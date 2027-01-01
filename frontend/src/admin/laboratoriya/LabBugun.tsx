/**
 * LabBugun.tsx — laborantning birinchi ekrani (telefon birinchi): bugun nima qilinadi. Tartib: sinov kuni kelgan namunalar, javob kutayotgan
 * so'rovlar, beton quyilgan joylar. Har kartada bitta katta tugma. Internet bo'lmasa oxirgi ro'yxat ochiladi, namuna telefonda saqlanib turadi.
 */
import { useCallback, useEffect, useState } from 'react';
import { CheckCircle2, CloudOff, FlaskConical } from 'lucide-react';
import { labIshOl, type LabIsh } from '../../api/t2-lab-namuna';
import { sorovlarOl, type SorovQisqa } from '../../api/t2-lab-sorov';
import { bugunToshkent } from '../../lib/aosr-sana';
import { KLASSLAR, klassTop, kunQosh, sinovNavbati } from '../../lib/laboratoriya/kub-statistika';
import { kiritmasi } from '../../lib/laboratoriya/navbat';
import { keshli } from '../../lib/laboratoriya/qoralama';
import { toast } from '../../umumiy/ui/Toast';
import { DateText } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import { inp } from '../zakazchik/tomon-yordam';
import { BandProtokoli, type Band } from './BandProtokoli';
import { BetonFaktKarta } from './BetonFaktKarta';
import { ProtokolForma } from './ProtokolForma';
import { RoyxatSkeleti, XatoQayta } from './holat';
import { namunaXabari } from './namuna-xabar';
import type { NamunaSaqla, useLabNavbat } from './useLabNavbat';

const KATTA = 'fz-btn min-h-[52px] w-full justify-center text-[15px]';
/** Beton sinovlari: namuna yosh (28 kun) kutadi, qolganlari darhol sinaladi. */
const KUBMI = (s: SorovQisqa) => s.sinov_turi === 'beton_kub';
const pulsiz = (x: SorovQisqa[]) => x.map((s) => ({ ...s, summa: null }));

export function LabBugun({ kompaniyaId, labNom, uid, navbat, yangilash, onNamuna, onOzgardi }: {
  kompaniyaId: number; labNom?: string | null; uid: number | null; navbat: ReturnType<typeof useLabNavbat>; yangilash: number; onNamuna: () => void; onOzgardi: () => void;
}) {
  const [ish, setIsh] = useState<LabIsh | null>(null);
  const [sorovlar, setSorovlar] = useState<SorovQisqa[] | null>(null);
  const [xato, setXato] = useState('');
  const [ishYoq, setIshYoq] = useState('');
  const [eski, setEski] = useState(false);
  const [ochiq, setOchiq] = useState<{ band: Band } | { sorov: number } | null>(null);
  const [namunaOlinadi, setNamunaOlinadi] = useState<number | null>(null);

  const ol = useCallback(async () => {
    const k = (x: string) => `lab-${x}:${kompaniyaId}:${uid ?? 0}`;
    const [i, s] = await Promise.all([keshli(k('ish'), () => labIshOl(kompaniyaId)), keshli(k('kelgan'), () => sorovlarOl(kompaniyaId, { yonalish: 'kelgan', holat: 'ochiq' }), pulsiz)]);
    /* Bitta manba o'qilmasa ikkinchisi yashirilmaydi, lekin yetishmagani aytiladi. */
    setXato(s.ok ? '' : s.error); setSorovlar(s.ok ? s.natija : null);
    setIshYoq(i.ok ? '' : i.code === 'FUNKSIYA_YOQ' ? t('Namunalar navbati server yangilangandan keyin ko‘rinadi.') : `${t('Namunalar o‘qilmadi')}: ${i.error}`); setIsh(i.ok ? i.natija : null);
    setEski(!!i.eski || !!s.eski);
  }, [kompaniyaId, uid]);
  useEffect(() => { setIsh(null); setSorovlar(null); setOchiq(null); }, [kompaniyaId]);
  useEffect(() => { void ol(); }, [ol, yangilash]);
  useEffect(() => { window.addEventListener('online', ol); return () => window.removeEventListener('online', ol); }, [ol]);

  const tugadi = () => { setOchiq(null); onOzgardi(); };
  if (ochiq) return 'band' in ochiq
    ? <BandProtokoli kompaniyaId={kompaniyaId} uid={uid} labNom={labNom} band={ochiq.band} onYopish={() => setOchiq(null)} onTayyor={tugadi} />
    : <section className="tz-forma fz-card space-y-2 p-3"><ProtokolForma kompaniyaId={kompaniyaId} uid={uid} id={ochiq.sorov} onTayyor={tugadi} />
        <button type="button" className="fz-btn min-h-[44px]" onClick={() => setOchiq(null)}>{t('Yopish')}</button></section>;
  if (!ish && !sorovlar && !xato && !ishYoq) return <RoyxatSkeleti qatorlar={3} />;

  const bugun = bugunToshkent();
  const hammasi = sinovNavbati(ish?.namunalar ?? [], bugun);
  const kelgan = hammasi.filter((x) => x.holat !== 'kelgusi');
  const keyin = hammasi.filter((x) => x.holat === 'kelgusi');
  /* Namunasi olingan beton so'rovi sinov kunini kutadi: u namuna navbatida ko'rinadi, bu yerda ikkinchi marta so'ralmaydi. */
  const kutadi = new Set((ish?.namunalar ?? []).filter((n) => n.sinov28_id != null && n.sinov28_natija === 'kutilmoqda').map((n) => n.sinov28_id));
  const telefonda = new Set(navbat.kutmoqda.map((y) => kiritmasi(y).sorovId).filter((x) => x != null));
  const javobsiz = (sorovlar ?? []).filter((s) => s.natija === 'kutilmoqda' && !kutadi.has(s.id)).sort((a, b) => (a.muddat ?? '9999').localeCompare(b.muddat ?? '9999'));

  return (
    <div className="mx-auto flex w-full max-w-[640px] flex-col gap-4" data-testid="lab-bugun">
      {(navbat.kutmoqda.length > 0 || eski) && <div role="status" className="flex items-center gap-2 rounded-[var(--radius-md)] bg-surface-2 p-3 text-[14px] text-text" data-testid="lab-telefonda"><CloudOff size={18} className="shrink-0" aria-hidden="true" />
        <span>{[navbat.kutmoqda.length > 0 ? t('{n} ta namuna telefonda saqlandi, aloqa kelganda o‘zi ketadi.', { n: navbat.kutmoqda.length }) : '', eski ? t('Internet yo‘q: oxirgi saqlangan ro‘yxat.') : ''].filter(Boolean).join(' ')}</span></div>}
      {navbat.rad.map((y) => <div key={y.id} role="alert" className="flex flex-wrap items-center justify-between gap-2 rounded-[var(--radius-md)] bg-[var(--danger-soft)] p-3 text-[14px] text-text">
        <span className="min-w-0">{t('Namuna qabul qilinmadi')}: {kiritmasi(y).konstruksiya}. {t(y.xato ?? '')}</span>
        <span className="flex gap-2"><button type="button" className="fz-btn min-h-[44px]" onClick={() => void navbat.qayta(y)}>{t('Qayta yuborish')}</button><button type="button" className="fz-btn min-h-[44px]" onClick={() => void navbat.ochir(y.id)}>{t('Olib tashlash')}</button></span></div>)}
      {xato && <XatoQayta matn={xato} qayta={() => void ol()} />}
      {ishYoq && <p className="fz-note fz-note--warn m-0" role="status">{ishYoq}</p>}

      {ish && kelgan.length === 0 && javobsiz.length === 0 && !xato && (
        <div className="flex items-center gap-3 rounded-[var(--radius-md)] bg-[var(--ok-soft)] p-4 text-[16px] font-semibold text-text"><CheckCircle2 size={24} className="shrink-0 text-ok" aria-hidden="true" />{t('Bugun sinov va javobsiz so‘rov yo‘q')}</div>)}

      {kelgan.length > 0 && <section className="flex flex-col gap-2" aria-label={t('Bugun sinaladi')}>
        <h2 className="m-0 text-[15px] font-bold text-text">{t('Bugun sinaladi')} ({kelgan.length})</h2>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">{kelgan.map((b, i) => (
          <li key={`${b.namuna.id}-${b.kun}`} className="fz-card flex flex-col gap-2 p-3">
            <div className="flex items-start justify-between gap-2"><span className="min-w-0 break-words text-[15px] font-semibold text-text">{b.namuna.konstruksiya}</span>
              <span className={`shrink-0 text-[13px] font-semibold ${b.holat === 'kechikkan' ? 'text-danger' : 'text-text'}`}>{b.kun} {t('kun')}{b.holat === 'kechikkan' ? <> · {t('Muddati o‘tgan')} (<DateText value={b.sana} />)</> : null}</span></div>
            <span className="text-[13px] text-text-dim">{b.namuna.obyekt_nom ?? '—'} · {b.namuna.klass ?? t('klass nomda yo‘q')} · {t('{n} kub', { n: b.namuna.kub_soni })}</span>
            {b.namuna.obyekt_id == null ? <span className="text-[13px] text-warn">{t('Obyekt tanlanmagan')}</span>
              : <button type="button" className={`${KATTA} ${i === 0 ? 'fz-btn--primary' : ''}`} onClick={() => setOchiq({ band: b })}>{t('Protokol yozish')}</button>}
          </li>))}</ul>
      </section>}

      {javobsiz.length > 0 && <section className="flex flex-col gap-2" aria-label={t('Javob kutayotgan so‘rovlar')}>
        <h2 className="m-0 text-[15px] font-bold text-text">{t('Javob kutayotgan so‘rovlar')} ({javobsiz.length})</h2>
        <ul className="m-0 flex list-none flex-col gap-2 p-0">{javobsiz.map((s, i) => (
          <li key={s.id} className="fz-card flex flex-col gap-2 p-3">
            <div className="flex items-start justify-between gap-2"><span className="min-w-0 break-words text-[15px] font-semibold text-text">{s.sinov_nom}</span>
              {s.muddat && <span className={`shrink-0 text-[13px] font-semibold ${s.kechikkan ? 'text-danger' : 'text-text-dim'}`}>{s.kechikkan ? t('Kechikkan') : t('muddat')}: <DateText value={s.muddat} /></span>}</div>
            <span className="break-words text-[13px] text-text">{[s.konstruksiya, s.ish_nomi !== s.konstruksiya ? s.ish_nomi : null, s.joy].filter(Boolean).join(' · ') || '—'}</span>
            <span className="text-[13px] text-text-dim">{s.obyekt_nom ?? '—'} · {s.qarshi_nom}{s.namuna_soni ? ` · ${t('namuna')}: ${s.namuna_soni}` : ''}</span>
            {telefonda.has(s.id) ? <span className="text-[13px] text-text-dim">{t('Namuna telefonda, hali yuborilmagan')}</span>
              : namunaOlinadi === s.id ? <SorovNamunasi s={s} bugun={bugun} saqla={navbat.saqla} onTayyor={() => { setNamunaOlinadi(null); onOzgardi(); }} onYopish={() => setNamunaOlinadi(null)} />
              : <div className="flex flex-col gap-2 sm:flex-row">
                {KUBMI(s) && ish && <button type="button" className={`${KATTA} ${kelgan.length === 0 && i === 0 ? 'fz-btn--primary' : ''}`} onClick={() => setNamunaOlinadi(s.id)}><FlaskConical size={18} aria-hidden="true" />{t('Namuna oldim')}</button>}
                <button type="button" className={`${KATTA} ${kelgan.length === 0 && i === 0 && !(KUBMI(s) && ish) ? 'fz-btn--primary' : ''}`} onClick={() => setOchiq({ sorov: s.id })}>{t('Protokol yozish')}</button></div>}
          </li>))}</ul>
      </section>}

      <BetonFaktKarta kompaniyaId={kompaniyaId} belgi={ish?.namunalar.length ?? 0} saqla={navbat.saqla} onYozildi={onOzgardi} onOzgartir={onNamuna} />
      <button type="button" className={KATTA} onClick={onNamuna}>{t('Boshqa namuna yozish')}</button>
      {keyin.length > 0 && <p className="m-0 text-[13px] text-text-dim" data-testid="lab-keyin">{t('Keyingi 7 kunda: {n} ta sinov, eng yaqini', { n: keyin.length })} <DateText value={keyin[0].sana} /></p>}
    </div>
  );
}

/** So'rov bo'yicha namuna: obyekt, ish va konstruksiya ma'lum — faqat quyish sanasi, klass va kub soni tasdiqlanadi. */
function SorovNamunasi({ s, bugun, saqla, onTayyor, onYopish }: { s: SorovQisqa; bugun: string; saqla: NamunaSaqla; onTayyor: () => void; onYopish: () => void }) {
  const nom = (s.konstruksiya || s.ish_nomi || s.sinov_nom).slice(0, 300);
  const [sana, setSana] = useState(bugun);
  const [klass, setKlass] = useState(() => klassTop([['', nom], ['', s.ish_nomi ?? '']])?.klass ?? '');
  const [soni, setSoni] = useState(String(s.namuna_soni ?? 3));
  const [band, setBand] = useState(false);
  const yoz = async () => {
    const n = Number(soni);
    if (!sana || sana > bugun) { toast(t('Quyish sanasini kiriting'), 'danger'); return; }
    if (!Number.isInteger(n) || n < 1 || n > 100) { toast(t('Kub soni 1 dan 100 gacha butun son bo‘lishi kerak'), 'danger'); return; }
    setBand(true);
    const ok = await namunaXabari(saqla, { sorovId: s.id, konstruksiya: nom, klass, quyishSana: sana, kubSoni: n });
    setBand(false);
    if (ok) onTayyor();
  };
  return (
    <div className="tz-forma flex flex-col gap-2" data-testid="sorov-namunasi">
      <div className="grid grid-cols-3 gap-2">
        <label className="text-xs text-text-dim">{t('Quyish sanasi')}<input type="date" max={bugun} className={`${inp} mt-1 block w-full min-w-0`} value={sana} onChange={(e) => setSana(e.target.value)} /></label>
        <label className="text-xs text-text-dim">{t('Klass')}<select className={`${inp} mt-1 block w-full min-w-0`} value={klass} onChange={(e) => setKlass(e.target.value)}><option value="">—</option>{KLASSLAR.map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
        <label className="text-xs text-text-dim">{t('Kub soni')}<input inputMode="numeric" className={`${inp} mt-1 block w-full min-w-0`} value={soni} onChange={(e) => setSoni(e.target.value)} /></label>
      </div>
      {sana && <p className="m-0 text-[13px] text-text-dim">{t('28 kunlik sinov')}: <DateText value={kunQosh(sana, 28)} /></p>}
      <button type="button" className={`${KATTA} fz-btn--primary`} disabled={band} onClick={() => void yoz()}>{band ? t('Saqlanmoqda…') : t('Namunani yozish')}</button>
      <button type="button" className="fz-btn min-h-[44px]" onClick={onYopish}>{t('Yopish')}</button>
    </div>
  );
}
