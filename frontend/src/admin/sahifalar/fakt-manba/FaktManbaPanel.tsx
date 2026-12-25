/**
 * Fakt manbasi paneli (WP-15: D-01, D-02, D-04, D-05): rahbar o'lchanmagan ulushni ko'radi; yangi fakt manbasi tanlanadi (kelishilgan - kim bilan);
 * oxirgi fakt qatorlarida ikki sana (ish kuni / kiritilgan), manba, prorab tasdig'i va foto (2 bosish: kamera tugmasi -> suratga olish).
 * Server funksiyasi yo'q bo'lsa panel yashirinadi, sababi qisqa matnda ko'rinadi va fakt kiritish avvalgidek ishlaydi.
 * Pul YO'Q: faqat qatorlar soni va hajm.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Camera, CheckCircle2, Info } from 'lucide-react';
import { faktManbaRoyxatOl, faktManbaTasdiq, faktManbaYoz } from '../../../api/t2-fakt-manba';
import { fotoRoyxatOl, fotoYukla } from '../../../api/t2-foto-dalil';
import { manbaTekshir, sanalar, type FaktManbaQator, type FaktUlush } from '../../../lib/fakt-manba/mantiq';
import { joriyHolat, panelFaolQil, panelFaolsizQil, tanlovOrnat, tinglash } from '../../../lib/fakt-manba/joriy';
import { toast } from '../../../umumiy/ui/Toast';
import { t } from '../../../i18n/til';
import { ManbaTanlovi, type TanlovQiymati } from './ManbaTanlovi';
import { manbaNomi } from './manba-nomi';
import { useFaktManba } from './useFaktManba';

const foizMatni = (u: FaktUlush) => (u.olchanmaganFoiz == null ? '—' : `${u.olchanmaganFoiz.toLocaleString('ru-RU', { maximumFractionDigits: 1 })}%`);

function Ulush({ u }: { u: FaktUlush }) {
  return (
    <div data-testid="fakt-manba-ulush" className="flex flex-col gap-1">
      {u.jami === 0 ? <p className="m-0 text-[13px] text-text-dim">{t('Fakt hali kiritilmagan.')}</p> : <>
        <p className="m-0 text-[15px] font-semibold text-text">{t('O‘lchanmagan ulush')}: <span data-testid="fakt-manba-foiz">{foizMatni(u)}</span>
          <span className="ml-2 text-[12px] font-normal text-text-dim">{t('{a} / {b} qator', { a: u.olchanmagan, b: u.jami })}</span></p>
        <p className="m-0 text-[12px] text-text-mute">
          {t('O‘lchangan')}: {u.olchov} · {t('Kelishilgan')}: {u.kelishilgan} · {t('Jurnaldan')}: {u.jurnal} · {t('Import')}: {u.import} · {t('Manbasi noma’lum')}: {u.nomalum}
          {u.tasdiqsiz > 0 && <> · {t('Prorab tasdig‘isiz')}: {u.tasdiqsiz}</>}</p>
      </>}
    </div>
  );
}

export function FaktManbaPanel({ kompaniyaId, obyektId, yozaOladi, onOzgardi }: { kompaniyaId: number; obyektId: number; yozaOladi: boolean; onOzgardi?: () => void }) {
  const { holat, qaytaYukla } = useFaktManba(kompaniyaId, obyektId);
  const [tanlov, setTanlov] = useState<TanlovQiymati>({ manba: null, kim: '' });
  const bor = holat.t === 'bor';

  // Server funksiyasi bor va foydalanuvchi yoza oladi: fakt yozuvlari manba tanlovini talab qiladi. Aks holda eski xulq.
  useEffect(() => {
    if (!bor || !yozaOladi) return;
    panelFaolQil(obyektId, kompaniyaId);
    return () => panelFaolsizQil(obyektId);
  }, [bor, yozaOladi, obyektId, kompaniyaId]);
  useEffect(() => {
    if (!bor || !yozaOladi) return;
    const toliq = tanlov.manba && !manbaTekshir(tanlov.manba, tanlov.kim) ? { manba: tanlov.manba, kim: tanlov.manba === 'kelishilgan' ? tanlov.kim.trim() : null } : null;
    tanlovOrnat(obyektId, toliq, { manba: tanlov.manba, kim: tanlov.kim });
  }, [bor, yozaOladi, obyektId, kompaniyaId, tanlov]);

  /* Saqlash panelida tanlangan manba bu yerda ham ko'rinadi (bitta tanlov). */
  useEffect(() => tinglash(() => {
    const h = joriyHolat(obyektId);
    if (h.holat !== 'bor') return;
    setTanlov((x) => (x.manba === h.tanlov.manba && (x.kim.trim() || null) === h.tanlov.kim ? x : { manba: h.tanlov.manba, kim: h.tanlov.kim ?? '' }));
  }), [obyektId]);

  const [ochiq, setOchiq] = useState(false);
  const [yoyiq, setYoyiq] = useState(false);
  const [qatorlar, setQatorlar] = useState<FaktManbaQator[] | null>(null);
  const [fotoSoni, setFotoSoni] = useState<Map<number, number>>(new Map());
  const [xato, setXato] = useState('');
  const [band, setBand] = useState<number | null>(null);
  const yukla = useCallback(async () => {
    setXato('');
    try {
      const r = await faktManbaRoyxatOl(kompaniyaId, obyektId, { limit: 40 });
      if ('yoq' in r) { setQatorlar(null); return; }
      setQatorlar(r);
      const f = await fotoRoyxatOl(kompaniyaId, obyektId, { manbaTuri: 'fakt', limit: 200 }).catch(() => null);
      const m = new Map<number, number>();
      if (f && Array.isArray(f.fotolar)) for (const x of f.fotolar) if (x.manba_id != null) m.set(x.manba_id, (m.get(x.manba_id) ?? 0) + 1);
      setFotoSoni(m);
    } catch (e) { setXato(e instanceof Error ? e.message : t('Ro‘yxat o‘qilmadi')); }
  }, [kompaniyaId, obyektId]);
  useEffect(() => { if (bor && ochiq && qatorlar == null) void yukla(); }, [bor, ochiq, qatorlar, yukla]);

  const yangila = () => { qaytaYukla(); void yukla(); onOzgardi?.(); };

  const foto = async (q: FaktManbaQator, file: File | undefined) => {
    if (!file || q.aktQatorId == null) return;
    setBand(q.aktQatorId);
    const r = await fotoYukla({ file, kompaniyaId, obyektId, manba: { turi: 'fakt', id: q.aktQatorId } });
    setBand(null);
    if (!r.ok) { toast(r.xato || t('Foto biriktirilmadi'), 'danger'); return; }
    setFotoSoni((m) => new Map(m).set(q.aktQatorId!, (m.get(q.aktQatorId!) ?? 0) + 1));
    toast(t('Foto biriktirildi'), 'ok');
  };
  const manbaBelgila = async (q: FaktManbaQator, v: TanlovQiymati) => {
    if (!v.manba || manbaTekshir(v.manba, v.kim)) { toast(t(manbaTekshir(v.manba ?? 'nomalum', v.kim) ?? 'Manbani tanlang'), 'warn'); return; }
    const r = await faktManbaYoz({ kompaniyaId, obyektId, aktId: q.aktId, qatorIdlar: [q.qatorId], manba: v.manba, kelishdiKim: v.manba === 'kelishilgan' ? v.kim.trim() : null, ishSana: q.ishSana });
    if ('ok' in r && r.ok) { toast(t('Manba belgilandi'), 'ok'); yangila(); } else toast('xato' in r ? r.xato : t('Saqlanmadi'), 'danger');
  };
  const tasdiqla = async (q: FaktManbaQator) => {
    const r = await faktManbaTasdiq({ kompaniyaId, obyektId, qatorIdlar: [q.qatorId], sabab: t('Prorab fakt qatorini tasdiqladi') });
    if ('ok' in r && r.ok) { toast(t('Prorab tasdig‘i yozildi'), 'ok'); yangila(); } else toast('xato' in r ? r.xato : t('Saqlanmadi'), 'danger');
  };

  if (holat.t === 'yuk') return null;
  if (holat.t === 'yoq') return <p data-testid="fakt-manba-yoq" role="note" className="m-0 flex items-center gap-1.5 text-[12px] text-text-mute"><Info size={13} aria-hidden="true" />{t('Fakt manbasi bo‘limi yashirin')}: {t(holat.sabab)}</p>;
  if (holat.t === 'xato') return <p role="note" className="m-0 text-[12px] text-text-mute">{t('Fakt manbasi vaqtincha o‘qilmadi')}: {holat.xabar}</p>;

  return (
    <section className="fz-card flex flex-col px-3 py-1.5" aria-label={t('Fakt manbasi')} data-testid="fakt-manba-panel">
      <button type="button" data-testid="fakt-manba-yig" aria-expanded={yoyiq} onClick={() => setYoyiq((v) => !v)} className="cursor-pointer border-0 bg-transparent p-0 py-0.5 text-left text-[13px] font-medium text-text"><span aria-hidden="true">{yoyiq ? '▾' : '▸'}</span> {t('Fakt manbasi')}: {tanlov.manba ? manbaNomi(tanlov.manba) : t('tanlanmagan')} · {t('O‘lchanmagan ulush')}: {foizMatni(holat.ulush)}</button>
      <div className={yoyiq ? 'mt-2 flex flex-col gap-3' : 'hidden'}>
      <Ulush u={holat.ulush} />
      {yozaOladi && <div className="flex flex-col gap-1.5">
        <p className="m-0 text-[12px] font-semibold text-text-dim">{t('Yangi kiritiladigan fakt manbasi')}</p>
        <ManbaTanlovi qiymat={tanlov} onOzgar={setTanlov} />
        {!tanlov.manba && <p role="status" className="m-0 text-[12px] text-warn">{t('Manbani tanlamaguncha fakt saqlanmaydi.')}</p>}
        <p className="m-0 text-[11px] text-text-mute">{t('Ish kuni — jurnaldagi «Sana». Tizimga kiritilgan vaqt avtomatik yoziladi.')}</p>
      </div>}
      <details onToggle={(e) => setOchiq((e.currentTarget as HTMLDetailsElement).open)}>
        <summary className="min-h-[44px] cursor-pointer py-2 text-[13px] font-medium text-text">{t('Oxirgi fakt qatorlari: manba, sanalar, foto')}</summary>
        {xato && <p role="alert" className="m-0 text-[12px] text-danger">{xato}</p>}
        {ochiq && qatorlar != null && qatorlar.length === 0 && <p className="text-[12px] text-text-dim">{t('Fakt qatori yo‘q.')}</p>}
        <ul className="m-0 flex list-none flex-col gap-2 p-0">
          {(qatorlar ?? []).map((q) => <QatorKarta key={`${q.aktId}:${q.qatorId}`} q={q} fotoSoni={q.aktQatorId != null ? fotoSoni.get(q.aktQatorId) ?? 0 : 0} yozaOladi={yozaOladi} bandmi={band === q.aktQatorId}
            onFoto={(f) => void foto(q, f)} onManba={(v) => void manbaBelgila(q, v)} onTasdiq={() => void tasdiqla(q)} />)}
        </ul>
      </details>
      </div>
    </section>
  );
}

function QatorKarta({ q, fotoSoni, yozaOladi, bandmi, onFoto, onManba, onTasdiq }: {
  q: FaktManbaQator; fotoSoni: number; yozaOladi: boolean; bandmi: boolean; onFoto: (f: File | undefined) => void; onManba: (v: TanlovQiymati) => void; onTasdiq: () => void;
}) {
  const s = useMemo(() => sanalar(q), [q]);
  const [v, setV] = useState<TanlovQiymati>({ manba: null, kim: '' });
  return (
    <li className="flex flex-col gap-1.5 rounded-[var(--radius-sm)] border border-border bg-surface-2 p-2.5 text-[13px]" data-testid="fakt-manba-qator">
      <div className="min-w-0"><b className="text-text">{q.nom || `#${q.qatorId}`}</b>
        <span className="ml-2 text-text-dim">{q.hajm != null ? `${q.hajm.toLocaleString('ru-RU')} ${q.birlik ?? ''}` : ''}</span></div>
      <div className="text-[12px] text-text-dim" data-testid="fakt-manba-sanalar">
        {t('Ish kuni')}: <b className="text-text">{s.ish ?? t('noma’lum')}</b> · {t('Kiritilgan')}: <b className="text-text">{s.kiritilgan ?? t('noma’lum')}</b>
        {s.kechikkanKun > 0 && <span className="ml-1 font-semibold text-warn">{t('{n} kun kechikib kiritilgan', { n: s.kechikkanKun })}</span>}
      </div>
      <div className="text-[12px] text-text-dim">{manbaNomi(q.manba)}{q.manba === 'kelishilgan' && q.kelishdiKim ? ` — ${q.kelishdiKim}` : ''}
        {' · '}{q.tasdiqVaqt ? <span className="text-ok"><CheckCircle2 size={12} className="mr-0.5 inline" aria-hidden="true" />{t('Prorab tasdiqlagan')}</span> : <span className="text-warn">{t('Prorab tasdig‘isiz')}</span>}</div>
      {q.manba === 'nomalum' && yozaOladi && <div className="flex flex-col gap-1.5"><ManbaTanlovi qiymat={v} onOzgar={setV} />
        <button type="button" className="fz-btn min-h-[44px]" disabled={!v.manba} onClick={() => onManba(v)}>{t('Manbani belgilash')}</button></div>}
      <div className="flex flex-wrap gap-2">
        <label className={`fz-btn inline-flex min-h-[44px] cursor-pointer items-center gap-1.5 ${q.aktQatorId == null || bandmi ? 'pointer-events-none opacity-50' : ''}`}>
          <Camera size={16} aria-hidden="true" />{bandmi ? t('Yuklanmoqda…') : fotoSoni > 0 ? t('Foto: {n}', { n: fotoSoni }) : t('Foto')}
          <input type="file" accept="image/*" capture="environment" className="sr-only" aria-label={t('Fotoni biriktirish')} disabled={q.aktQatorId == null || bandmi} onChange={(e) => { onFoto(e.target.files?.[0]); e.target.value = ''; }} />
        </label>
        {yozaOladi && !q.tasdiqVaqt && <button type="button" className="fz-btn fz-btn--primary min-h-[44px]" onClick={onTasdiq}>{t('Prorab tasdiqlaydi')}</button>}
      </div>
    </li>
  );
}
