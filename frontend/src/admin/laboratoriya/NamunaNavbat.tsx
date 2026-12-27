/**
 * NamunaNavbat.tsx — «Bugun sinov kuni kelganlar»: quyish sanasidan 7/28 kun hisoblanadi, bir tugma bilan protokol (maydonlar to'ldirilgan).
 * Shu yerda quyilgan namuna seriyasi va kompaniya talab jadvali (BO'SH boshlanadi) yuritiladi.
 */
import { useCallback, useEffect, useState } from 'react';
import { labIshOl, labSozlamaSaqla, namunaAmal, namunaYoz, type LabIsh, type LabNamuna } from '../../api/t2-lab-namuna';
import { labObyektlarOl, type LabObyekt } from '../../api/t2-lab-sorov';
import { KLASSLAR, klassTop, sinovNavbati, type NavbatBandi } from '../../lib/laboratoriya/kub-statistika';
import { bugunToshkent } from '../../lib/aosr-sana';
import { DataTable, DateText, StatusBadge, type Column } from '../../umumiy/ui/tizim';
import { toast } from '../../umumiy/ui/Toast';
import { t } from '../../i18n/til';
import { inp, tugma, tugmaAsosiy } from '../zakazchik/tomon-yordam';
import { LabProtokolYuklash, type ProtokolOldindan } from './LabProtokolYuklash';
import { RoyxatSkeleti, XatoQayta } from './holat';
import { NamunaJurnal } from './NamunaJurnal';
import { BetonFaktKarta } from './BetonFaktKarta';
import { tasdiqSora } from '../../umumiy/ui/Tasdiq';
import { ORALIQ_YOSHLAR } from '../../lib/laboratoriya/yosh-talab';

const HOLAT = { kechikkan: ['late', 'Muddati o‘tgan'], bugun: ['progress', 'Bugun'], kelgusi: ['draft', 'Kelgusi 7 kunda'] } as const;
type Band = NavbatBandi<LabNamuna>;

export function NamunaNavbat({ kompaniyaId, labNom }: { kompaniyaId: number; labNom?: string | null }) {
  const [d, setD] = useState<LabIsh | null>(null);
  const [xato, setXato] = useState<{ matn: string; yoq: boolean } | null>(null);
  const [obyektlar, setObyektlar] = useState<LabObyekt[]>([]);
  const [tanlov, setTanlov] = useState<Band | null>(null);
  const [yozuv, setYozuv] = useState({ obyekt: '', obyektNom: '', konstruksiya: '', klass: '', sana: bugunToshkent(), soni: '3' });
  const [jadval, setJadval] = useState<Record<string, string>>({});
  const [standart, setStandart] = useState('');
  const [ochiqJadval, setOchiqJadval] = useState(false);
  const [band, setBand] = useState(false);
  const [saqlanmoqda, setSaqlanmoqda] = useState(false);

  const yukla = useCallback(async () => {
    const r = await labIshOl(kompaniyaId);
    if (!r.ok) { setXato({ matn: r.error, yoq: r.code === 'FUNKSIYA_YOQ' }); return; }
    setXato(null); setD(r.natija);
    setJadval(Object.fromEntries(Object.entries(r.natija.sozlama.klass_talab).map(([k, v]) => [k, String(v)])));
    setStandart(r.natija.sozlama.standart ?? '');
  }, [kompaniyaId]);
  useEffect(() => { setD(null); setTanlov(null); void yukla(); }, [yukla]);
  useEffect(() => {
    let tirik = true;
    void labObyektlarOl(kompaniyaId).then((r) => { if (tirik && r.ok && Array.isArray(r.natija)) setObyektlar(r.natija); });
    return () => { tirik = false; };
  }, [kompaniyaId]);

  if (xato?.yoq) return <p className="fz-note fz-note--warn" role="status" data-testid="namuna-yoq">{t('Namuna navbati va talab jadvali server yangilangandan keyin ishlaydi. Protokol yozish «Laboratoriya stoli» bo‘limida hozir ham ishlaydi.')}</p>;
  if (xato) return <XatoQayta matn={xato.matn} qayta={() => void yukla()} />;
  if (!d) return <RoyxatSkeleti qatorlar={3} />;

  const navbat = sinovNavbati(d.namunalar, bugunToshkent());
  const topilgan = klassTop([['', yozuv.konstruksiya]]);
  const qosh = async () => {
    const o = obyektlar.find((x) => `${x.aloqa_id}:${x.obyekt_id}` === yozuv.obyekt);
    if (!yozuv.konstruksiya.trim()) { toast(t('Konstruksiya nomini yozing'), 'danger'); return; }
    const soni = Number(yozuv.soni);
    if (!Number.isInteger(soni) || soni < 1 || soni > 100) { toast(t('Kub soni 1 dan 100 gacha butun son bo‘lishi kerak'), 'danger'); return; }
    const takror = d.namunalar.some((x) => x.quyish_sana.slice(0, 10) === yozuv.sana && x.konstruksiya.trim().toLowerCase() === yozuv.konstruksiya.trim().toLowerCase() && (o ? x.obyekt_id === o.obyekt_id : true));
    if (takror && !(await tasdiqSora({ matn: 'Shu sana va konstruksiya bo‘yicha namuna allaqachon yozilgan. Yana yozilsinmi?' }))) return;
    setBand(true);
    const r = await namunaYoz(kompaniyaId, { aloqaId: o?.aloqa_id, obyektId: o?.obyekt_id, obyektNom: o?.obyekt_nom ?? yozuv.obyektNom, konstruksiya: yozuv.konstruksiya,
      klass: yozuv.klass || topilgan?.klass, quyishSana: yozuv.sana, kubSoni: soni });
    setBand(false);
    if (!r.ok) { toast(r.error, 'danger'); return; }
    toast(t('Namuna yozildi — sinov kuni navbatda ko‘rinadi'), 'ok');
    setYozuv((x) => ({ ...x, konstruksiya: '', klass: '' })); void yukla();
  };
  const bekor = async (id: number) => { const r = await namunaAmal(kompaniyaId, id, 'bekor'); if (!r.ok) toast(r.error, 'danger'); else void yukla(); };
  const saqla = async () => {
    const klassTalab: Record<string, number> = {};
    for (const [k, v] of Object.entries(jadval)) {
      if (!v.trim()) continue;
      const n = Number(v.replace(',', '.'));
      if (!Number.isFinite(n) || n <= 0 || n >= 200) { toast(`${k}: ${t('Son kerak')}`, 'danger'); return; }
      klassTalab[k] = n;
    }
    setSaqlanmoqda(true);
    const r = await labSozlamaSaqla(kompaniyaId, { klassTalab, standart, versiya: d.sozlama.versiya });
    setSaqlanmoqda(false);
    if (!r.ok) { toast(r.code === 'FORMAT' && Object.keys(klassTalab).some((k) => k.includes('@')) ? t('Yoshli (3/7/14 kunlik) talab server yangilangandan keyin saqlanadi.') : r.error, 'danger'); return; }
    toast(t('Talab jadvali saqlandi'), 'ok'); void yukla();
  };

  const oldindan = (b: Band): ProtokolOldindan => ({
    kubSoni: b.namuna.kub_soni,
    aloqaId: b.namuna.aloqa_id, obyektId: b.namuna.obyekt_id, namuna: b.namuna.konstruksiya, quymaSana: b.namuna.quyish_sana.slice(0, 10), klass: b.namuna.klass, namunaId: b.namuna.id, kun: b.kun,
  });
  const ustunlar: Column<Band>[] = [
    { key: 'kons', header: t('Konstruksiya / qism'), primary: true, value: (b) => b.namuna.konstruksiya, truncate: true },
    { key: 'obyekt', header: t('Obyekt'), value: (b) => b.namuna.obyekt_nom, truncate: true },
    { key: 'klass', header: t('Klass'), value: (b) => b.namuna.klass },
    { key: 'kun', header: t('Sinov yoshi'), render: (b) => `${b.kun} ${t('kun')}` },
    { key: 'sana', header: t('Sinov kuni'), render: (b) => <DateText value={b.sana} /> },
    { key: 'holat', header: t('Holat'), type: 'status', render: (b) => <StatusBadge tone={HOLAT[b.holat][0]}>{t(HOLAT[b.holat][1])}</StatusBadge> },
    { key: 'amal', header: '', type: 'actions', render: (b) => b.namuna.obyekt_id == null
      ? <span className="text-[12px] text-text-dim">{t('Obyekt tanlanmagan')}</span>
      : <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => setTanlov(b)}>{t('Protokol yozish')}</button> },
  ];
  const set = (k: keyof typeof yozuv, v: string) => setYozuv((x) => ({ ...x, [k]: v }));

  return (
    <div className="space-y-4" data-testid="namuna-navbat">
      {tanlov ? (
        <section className="tz-forma fz-card space-y-2 p-3">
          <b className="text-sm">{tanlov.namuna.konstruksiya} · {tanlov.kun} {t('kun')}</b>
          <LabProtokolYuklash kompaniyaId={kompaniyaId} labNom={labNom} oldindan={oldindan(tanlov)} onYopish={() => setTanlov(null)}
            onTayyor={(n) => {
              const b = tanlov; setTanlov(null);
              if (!n) { void yukla(); return; }
              void namunaAmal(kompaniyaId, b.namuna.id, 'bog', { kun: b.kun, murojaatId: n.id }).then((r) => { if (!r.ok) toast(r.error, 'danger'); void yukla(); });
            }} />
        </section>
      ) : (
        <section className="space-y-2">
          <BetonFaktKarta kompaniyaId={kompaniyaId} belgi={d.namunalar.length} onYozildi={() => void yukla()}
            onOzgartir={(f, klass) => { setYozuv((x) => ({ ...x, obyekt: `${f.aloqa_id}:${f.obyekt_id}`, obyektNom: f.obyekt_nom ?? '', konstruksiya: f.ish_nomi, klass, sana: f.sana })); document.querySelector('[data-testid="namuna-forma"]')?.scrollIntoView?.({ block: 'start' }); }} />
          <h3 className="m-0 text-sm font-semibold">{t('Bugun sinov kuni kelganlar')} ({navbat.filter((x) => x.holat !== 'kelgusi').length})</h3>
          <DataTable<Band> label={t('Sinov navbati')} columns={ustunlar} rows={navbat} rowKey={(b) => `${b.namuna.id}-${b.kun}`}
            rowMenu={(b) => [{ nom: t('Namunani bekor qilish'), xavfli: true, bos: () => void bekor(b.namuna.id) }]}
            empty={{ title: t('Navbat bo‘sh. Beton quyilganda namunani pastda yozing — 7 va 28 kunlik sinov kuni o‘zi chiqadi.') }} />
        </section>
      )}

      {!tanlov && <NamunaJurnal namunalar={d.namunalar} bugun={bugunToshkent()} onProtokol={(b) => { setTanlov({ namuna: b.namuna, kun: b.kun, sana: b.sana, holat: b.holat === 'bajarildi' ? 'bugun' : b.holat }); window.scrollTo?.(0, 0); }} />}

      <section className="tz-forma fz-card space-y-2 p-3" data-testid="namuna-forma">
        <h3 className="m-0 text-sm font-semibold">{t('Quyilgan namuna')}</h3>
        <div className="grid gap-2 md:grid-cols-2">
          <label className="text-xs text-text-dim">{t('Obyekt')}
            <select className={`${inp} mt-1 block w-full`} value={yozuv.obyekt} onChange={(e) => set('obyekt', e.target.value)}>
              <option value="">—</option>{obyektlar.map((o) => <option key={`${o.aloqa_id}:${o.obyekt_id}`} value={`${o.aloqa_id}:${o.obyekt_id}`}>{o.obyekt_nom} · {o.pudratchi_nom}</option>)}
            </select></label>
          <label className="text-xs text-text-dim">{t('Konstruksiya')}<input className={`${inp} mt-1 block w-full`} value={yozuv.konstruksiya} maxLength={300} placeholder={t('masalan: Fm-1 fundament, B25')} onChange={(e) => set('konstruksiya', e.target.value)} /></label>
          <label className="text-xs text-text-dim">{t('Klass')}
            <select className={`${inp} mt-1 block w-full`} value={yozuv.klass || topilgan?.klass || ''} onChange={(e) => set('klass', e.target.value)}>
              <option value="">—</option>{KLASSLAR.map((k) => <option key={k} value={k}>{k}</option>)}</select></label>
          <label className="text-xs text-text-dim">{t('Quyish sanasi')}<input type="date" max={bugunToshkent()} className={`${inp} mt-1 block w-full`} value={yozuv.sana} onChange={(e) => set('sana', e.target.value)} /></label>
          <label className="text-xs text-text-dim">{t('Kub soni')}<input inputMode="numeric" className={`${inp} mt-1 block w-full`} value={yozuv.soni} onChange={(e) => set('soni', e.target.value)} /></label>
        </div>
        <button type="button" className={tugmaAsosiy} disabled={band} onClick={() => void qosh()}>{t('Namunani yozish')}</button>
      </section>

      {!Object.keys(d.sozlama.klass_talab).length && (
        <div className="fz-note fz-note--warn" role="status" data-testid="talab-birinchi"><div className="space-y-1">
          <p className="m-0 font-semibold">{t('Talab jadvalini bir marta kiriting')}</p>
          <p className="m-0 text-[12px]">{t('Jadval protokoldagi «Loyiha talabi»ni o‘zi qo‘yadi va natija «Mos» yoki «Mos emas» ekanini hisoblaydi. Laboratoriya yoki PTO muhandisi bir marta to‘ldiradi.')}</p>
          <button type="button" className={tugma} onClick={() => setOchiqJadval(true)}>{t('Jadvalni ochish')}</button>
        </div></div>
      )}
      <details className="tz-forma fz-card p-3" data-testid="talab-jadvali" open={ochiqJadval} onToggle={(e) => setOchiqJadval(e.currentTarget.open)}>
        <summary className="cursor-pointer text-sm font-semibold">{t('Talab jadvali (klass → MPa)')} — {Object.keys(d.sozlama.klass_talab).length ? `${new Set(Object.keys(d.sozlama.klass_talab).map((k) => k.split('@')[0])).size} ${t('ta klass')}` : t('bo‘sh')}</summary>
        <p className="text-[12px] text-text-dim">{t('Tizimda tasdiqlangan normativ jadval yo‘q. Talab qiymatlarini o‘z standartingizdan bir marta kiriting — keyin protokolda o‘zi qo‘yiladi.')}</p>
        <label className="text-xs text-text-dim">{t('Standart va tahriri')}
          <input className={`${inp} mt-1 block w-full`} value={standart} maxLength={200} onChange={(e) => setStandart(e.target.value)} /></label>
        <div className="mt-2 grid grid-cols-3 gap-2 md:grid-cols-5">{KLASSLAR.map((k) => (
          <label key={k} className="text-xs text-text-dim">{k}<input inputMode="decimal" aria-label={`${t('Talab')} ${k}`} className={`${inp} mt-1 block w-full min-w-0`} value={jadval[k] ?? ''} onChange={(e) => setJadval((x) => ({ ...x, [k]: e.target.value }))} /></label>))}</div>
        <p className="m-0 mt-3 text-xs font-semibold">{t('Oraliq sinov talabi (ixtiyoriy)')}</p>
        <p className="m-0 text-[12px] text-text-dim">{t('Yuqoridagi qiymatlar 28 kunlik (loyiha) talabi. 3, 7 yoki 14 kunlik natija faqat shu yoshga yozilgan talab bo‘lsa baholanadi; bo‘sh bo‘lsa natija «oraliq» bo‘lib qoladi.')}</p>
        {ORALIQ_YOSHLAR.map((yosh) => (
          <details key={yosh} className="mt-1" data-testid={`oraliq-${yosh}`}>
            <summary className="cursor-pointer text-[13px]">{yosh} {t('kunlik talab')}</summary>
            <div className="mt-1 grid grid-cols-3 gap-2 md:grid-cols-5">{KLASSLAR.map((k) => (
              <label key={k} className="text-xs text-text-dim">{k}<input inputMode="decimal" aria-label={`${t('Talab')} ${k} ${yosh} ${t('kun')}`} className={`${inp} mt-1 block w-full min-w-0`} value={jadval[`${k}@${yosh}`] ?? ''} onChange={(e) => setJadval((x) => ({ ...x, [`${k}@${yosh}`]: e.target.value }))} /></label>))}</div>
          </details>))}
        <button type="button" className={`${tugma} mt-2`} disabled={saqlanmoqda} onClick={() => void saqla()}>{saqlanmoqda ? t('Saqlanmoqda…') : t('Jadvalni saqlash')}</button>
      </details>
    </div>
  );
}
