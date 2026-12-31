import { useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Trash2 } from 'lucide-react';
import { t } from '../../i18n/til';
import { FmtN } from '../../lib/format';
import { SummaJuft } from '../../umumiy/ui/SummaJuft';
import { tasdiqSora } from '../../umumiy/ui/tasdiq-yadro';
import { HujjatTugma } from '../../admin/hujjat-boshqa/HujjatTugma';
import { korrektirovkaHujjatTayyorla } from '../../lib/hujjat-boshqa/tayyorlash';
import { faolDs, korrektirovkaModeli } from '../../lib/hujjat-boshqa/korrektirovka';
import { bugunToshkent } from '../../lib/aosr-sana';
import { HOLAT_NOMI, SABABLAR, SABAB_NOMI, TUR_NOMI, kunMatn, pulMatn } from '../../lib/korrektirovka/matn';
import type { PaketYoz as Yoz } from '../../lib/korrektirovka/turlar';
import type { Korrektirovka, KorrektirovkaQator, SababTur, ShartnomaQismlar } from '../../api/t2-korrektirovka';
import { DalilTanlov } from './DalilTanlov';

const kir = 'input h-8 px-2 text-[12.5px]';

/** Bitta korrektirovka: ishlar, asoslar, kelishuv holati, qo'shimcha kelishuvga bog'lash va hujjatlar. */
export function KorrektirovkaPaket({ p, shartnoma, pulYopiq, kompaniyaId, obyektId, yozadi, moliyaYozadi, band, yoz }: {
  p: Korrektirovka; shartnoma: ShartnomaQismlar; /** Pul ko'rish huquqi yo'q: summa o'rnida «yopiq». */ pulYopiq: boolean; kompaniyaId: number; obyektId: number; yozadi: boolean; moliyaYozadi: boolean; band: boolean; yoz: Yoz;
}) {
  const qatorlar = p.qatorlar ?? [];
  const tahrir = yozadi && p.holat === 'qoralama';
  const asossiz = qatorlar.filter((q) => !q.asos_matn && q.hujjat_id == null).length;
  const h = p.hisob;
  return (
    <div className="fz-panel space-y-3" data-testid="korr-paket">
      <div className="flex flex-wrap items-center gap-2">
        <b>{p.raqam} · {p.nom}</b><span className="fz-chip">{HOLAT_NOMI(p.holat)}</span><span className="text-[12px] text-text-mute">{kunMatn(p.sana)}</span>
        {p.kelishgan_kim && <span className="text-[12px]">{t('Kelishgan')}: {p.kelishgan_kim}, {kunMatn(p.kelishuv_sana)}</span>}
        {p.ds && <span className="fz-chip">{t('Qo‘shimcha kelishuv')} № {p.ds.raqam ?? '—'} · {kunMatn(p.ds.sana)}{p.ds.holat !== 'faol' ? ` · ${t('bekor qilingan')}` : ''}</span>}
      </div>
      <div className="flex flex-wrap items-start gap-4">
        <div data-testid="korr-jami"><span className="block text-[11.5px] text-text-mute">{t('Shartnoma summasiga ta’siri')}</span>{h.jami ? <SummaJuft paket={h.jami} kichik /> : pulYopiq ? t('summa sizga yopiq') : '—'}
          {p.muhrlandi && <small className="block text-text-mute">{t('Kelishilgan paytdagi summa, keyingi narx o‘zgarishi unga ta’sir qilmaydi')}</small>}</div>
        {!h.toliq && qatorlar.length > 0 && <p className="fz-note fz-note--warn min-w-[220px] flex-1 text-[12px]" role="note"><AlertTriangle aria-hidden="true" /><span>
          {t('Summa hali to‘liq emas.')} {h.narxsiz_soni > 0 && t('{n} ta ishda narx yo‘q.', { n: String(h.narxsiz_soni) })} {h.smetasiz_soni > 0 && t('{n} ta ish smetaga kiritilmagan.', { n: String(h.smetasiz_soni) })}</span></p>}
      </div>

      {qatorlar.length === 0 ? <p className="text-[12px] text-text-mute">{t('Ro‘yxat bo‘sh: pastdagi ishlardan tanlab qo‘shing')}</p> : (
        <div className="fz-table-wrap" style={{ maxHeight: 520 }}>
          <table className="fz-table fz-table--karta">
            <thead><tr><th>{t('Ish')}</th><th style={{ textAlign: 'right' }}>{t('Farq')}</th><th>{t('Sababi')}</th><th>{t('Asos')}</th><th>{t('Dalil')}</th><th style={{ textAlign: 'right' }}>{t('Summa (ustamasiz)')}</th>{tahrir && <th />}</tr></thead>
            <tbody>{qatorlar.map((q) => <Satr key={q.id} q={q} p={p} pulYopiq={pulYopiq} tahrir={tahrir} band={band} kompaniyaId={kompaniyaId} obyektId={obyektId} yoz={yoz} />)}</tbody>
          </table>
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        {!pulYopiq && <><HujjatTugma kalit="shartnoma_ds" kid={kompaniyaId} obyektId={obyektId} sabab={`Ведомость изменений ${p.raqam}`} yorliq={t('O‘zgarishlar ro‘yxati')} tayyorla={() => korrektirovkaHujjatTayyorla('vedomost', kompaniyaId, obyektId, p, shartnoma)} />
        <HujjatTugma kalit="shartnoma_ds" kid={kompaniyaId} obyektId={obyektId} sabab={`Доп. соглашение, ${p.raqam}`} yorliq={t('Qo‘shimcha kelishuv matni')} manba={p.ds ? { jadval: 't2_shartnoma_ds', id: p.ds.id } : null}
          tayyorla={() => korrektirovkaHujjatTayyorla('kelishuv', kompaniyaId, obyektId, p, shartnoma)} /></>}
        {yozadi && p.holat === 'qoralama' && qatorlar.length > 0 && <button type="button" className="fz-btn fz-btn--primary" disabled={band || asossiz > 0} onClick={() => void yoz('holat', { holat: 'kelishuvda' })}>{t('Kelishuvga berish')}</button>}
        {yozadi && (p.holat === 'kelishuvda' || (p.holat === 'kelishildi' && !p.ds)) && <button type="button" className="fz-btn" disabled={band} onClick={() => void yoz('holat', { holat: 'qoralama' })}>{t('Tahrirga qaytarish')}</button>}
        {yozadi && (p.holat === 'qoralama' || p.holat === 'kelishuvda') && <button type="button" className="fz-btn fz-btn--ghost" disabled={band} onClick={() => void (async () => {
          if (await tasdiqSora({ matn: t('{r} bekor qilinsinmi? Undagi ishlar yana ro‘yxatga qaytadi.', { r: p.raqam }), xavfli: true })) await yoz('holat', { holat: 'bekor' });
        })()}>{t('Bekor qilish')}</button>}
      </div>
      {tahrir && asossiz > 0 && <p className="fz-note text-[12px]" role="note">{t('{n} ta ishda asos yo‘q. Kelishuvga berish uchun har biriga asos matni yoki dalil hujjati kerak.', { n: String(asossiz) })}</p>}
      {yozadi && p.holat === 'kelishuvda' && <KelishildiForma p={p} band={band} kompaniyaId={kompaniyaId} obyektId={obyektId} yoz={yoz} />}
      {p.holat === 'kelishildi' && <DsBogla p={p} shartnoma={shartnoma} obyektId={obyektId} yozadi={yozadi} moliyaYozadi={moliyaYozadi} band={band} yoz={yoz} />}
    </div>
  );
}

function Satr({ q, p, pulYopiq, tahrir, band, kompaniyaId, obyektId, yoz }: { q: KorrektirovkaQator; p: Korrektirovka; pulYopiq: boolean; tahrir: boolean; band: boolean; kompaniyaId: number; obyektId: number; yoz: Yoz }) {
  const [hajm, setHajm] = useState(String(q.farq_hajm)); const [asos, setAsos] = useState(q.asos_matn ?? '');
  const [smetaga, setSmetaga] = useState(false); const [sana, setSana] = useState(bugunToshkent());
  const summa = p.hisob.qatorlar[String(q.id)];
  const summaYoq = pulYopiq ? '—' : q.tur === 'yozma' ? t('smetada yo‘q') : t('narxi yo‘q');
  const saqla = (x: Record<string, unknown>) => yoz('qator_tahrir', { satr_id: q.id, ...x });
  function hajmSaqla() {
    const n = Number(hajm.replace(/\s/g, '').replace(',', '.'));
    if (!Number.isFinite(n) || n === 0 || n === Number(q.farq_hajm)) { setHajm(String(q.farq_hajm)); return; }
    void saqla({ farq_hajm: n }).then((ha) => { if (!ha) setHajm(String(q.farq_hajm)); });
  }
  return (
    <tr data-testid="korr-satr">
      <td data-label={t('Ish')}><div className="min-w-0 [overflow-wrap:anywhere]"><small className="block text-text-mute">{TUR_NOMI(q.tur)}</small>{q.kod && <span className="fz-c-shifr">{q.kod} </span>}{q.nom}
        {q.joy && <small className="block text-text-mute">{q.joy}</small>}{q.asl_nom && <small className="block text-text-mute">{t('o‘rniga')}: {q.asl_nom} (<FmtN val={q.asl_farq_hajm} kasr={3} />)</small>}
        {tahrir && q.tur === 'yozma' && (smetaga
          ? <span className="mt-1 flex flex-wrap items-center gap-1.5 text-[12px]">{t('Smetaning «Smetadan tashqari ishlar» bo‘limiga qo‘shiladi, hajmi shu sana bilan faktga yoziladi:')}
              <input type="date" className={kir} aria-label={t('Bajarilgan sana')} value={sana} onChange={(e) => setSana(e.target.value)} />
              <button type="button" className="fz-btn fz-btn--sm fz-btn--primary" disabled={band || !sana} onClick={() => void yoz('qator_ish', { satr_id: q.id, sana })}>{t('Kiritish')}</button>
              <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={() => setSmetaga(false)}>{t('Yopish')}</button></span>
          : <button type="button" className="fz-btn fz-btn--sm mt-1" onClick={() => setSmetaga(true)}>{t('Smetaga kiritish')}</button>)}</div></td>
      <td data-label={t('Farq')} className="fz-c-num">{tahrir
        ? <span className="inline-flex items-center gap-1"><input className={`${kir} w-24 text-right tabular-nums`} inputMode="decimal" aria-label={t('Farq hajmi')} value={hajm} disabled={band} onChange={(e) => setHajm(e.target.value)} onBlur={hajmSaqla} />{q.birlik}</span>
        : <><FmtN val={q.farq_hajm} kasr={3} /> {q.birlik}</>}</td>
      <td data-label={t('Sababi')}>{tahrir ? <select className={`${kir} min-w-0 max-w-[190px]`} aria-label={t('Sababi')} value={q.sabab_tur} disabled={band} onChange={(e) => void saqla({ sabab_tur: e.target.value as SababTur })}>{SABABLAR.map((x) => <option key={x} value={x}>{SABAB_NOMI(x)}</option>)}</select> : SABAB_NOMI(q.sabab_tur)}</td>
      <td data-label={t('Asos')}>{tahrir ? <input className={`${kir} w-full min-w-0 md:min-w-[150px]`} aria-label={t('Asos')} placeholder={t('kim aytgan, qaysi xat')} value={asos} maxLength={2000} disabled={band} onChange={(e) => setAsos(e.target.value)}
        onBlur={() => { if (asos.trim() !== (q.asos_matn ?? '')) void saqla({ asos_matn: asos }); }} /> : <span className="[overflow-wrap:anywhere]">{q.asos_matn ?? '—'}</span>}</td>
      <td data-label={t('Dalil')}><DalilTanlov kompaniyaId={kompaniyaId} obyektId={obyektId} qiymat={q.hujjat_id} nom={q.hujjat_nom} yopiq={!tahrir || band} onTanla={(id) => void saqla({ hujjat_id: id })} /></td>
      <td data-label={t('Summa (ustamasiz)')} className="fz-c-num">{summa && summa.narxsiz === 0 ? <FmtN val={summa.ustamasiz} kasr={0} /> : <span className="text-warn">{summaYoq}</span>}</td>
      {tahrir && <td><button type="button" className="fz-btn fz-btn--ghost fz-btn--icon fz-btn--sm" data-sorovli="" aria-label={t('Ro‘yxatdan olish')} title={t('Ro‘yxatdan olish')} disabled={band} onClick={() => void yoz('qator_olib_tashla', { satr_id: q.id })}><Trash2 /></button></td>}
    </tr>
  );
}

function KelishildiForma({ p, band, kompaniyaId, obyektId, yoz }: { p: Korrektirovka; band: boolean; kompaniyaId: number; obyektId: number; yoz: Yoz }) {
  const [kim, setKim] = useState(''); const [sana, setSana] = useState(bugunToshkent()); const [hujjat, setHujjat] = useState<{ id: number | null; nom: string | null }>({ id: null, nom: null });
  return (
    <form className="flex flex-wrap items-end gap-2" data-testid="korr-kelishildi" onSubmit={(e) => { e.preventDefault(); if (kim.trim() && sana) void yoz('holat', { holat: 'kelishildi', kelishgan_kim: kim, kelishuv_sana: sana, kelishuv_hujjat_id: hujjat.id }); }}>
      <label className="min-w-[200px] flex-1 text-[12px]">{t('Buyurtmachidan kim kelishdi')}<input className={`${kir} w-full`} value={kim} maxLength={300} onChange={(e) => setKim(e.target.value)} /></label>
      <label className="text-[12px]">{t('Kelishilgan sana')}<input type="date" className={`${kir} block`} value={sana} onChange={(e) => setSana(e.target.value)} /></label>
      <DalilTanlov kompaniyaId={kompaniyaId} obyektId={obyektId} qiymat={hujjat.id} nom={hujjat.nom} onTanla={(id, nom) => setHujjat({ id, nom })} />
      <button type="submit" className="fz-btn fz-btn--primary" disabled={band || !kim.trim() || !sana || p.hisob.smetasiz_soni > 0}>{t('Kelishildi deb belgilash')}</button>
      {p.hisob.smetasiz_soni > 0 && <p className="fz-note w-full text-[12px]">{t('Avval {n} ta ishni smetaga kiriting: F-2 faqat smetada bor ishni oladi.', { n: String(p.hisob.smetasiz_soni) })}</p>}
    </form>
  );
}

/** Kelishilgan paket amaldagi qo'shimcha kelishuvga bog'langanda F-2 uni kelishilgan hajm deb hisoblaydi. */
function DsBogla({ p, shartnoma, obyektId, yozadi, moliyaYozadi, band, yoz }: { p: Korrektirovka; shartnoma: ShartnomaQismlar; obyektId: number; yozadi: boolean; moliyaYozadi: boolean; band: boolean; yoz: Yoz }) {
  const dslar = shartnoma.qismlar.filter((x) => x.tur === 'ds' && x.shartnoma_id === shartnoma.shartnoma_id);
  const [ds, setDs] = useState('');
  if (p.ds) return (
    <div className="flex flex-wrap items-center gap-2 text-[12.5px]" data-testid="korr-ds-holat">{faolDs(p) ? <span>{t('Bu ishlar kelishuv bilan qoplangan, F-2 da ogohlantirish chiqmaydi.')}</span>
      : <span className="fz-note fz-note--warn"><AlertTriangle aria-hidden="true" /><span>{t('Bog‘langan kelishuv bekor qilingan: bu ishlar F-2 da yana kelishuvsiz deb chiqadi. Uni uzib, amaldagi kelishuvga bog‘lang.')}</span></span>}
      {yozadi && <button type="button" className="fz-btn fz-btn--ghost fz-btn--sm" disabled={band} onClick={() => void yoz('ds_bogla', { ds_id: null })}>{t('Kelishuvdan uzish')}</button>}</div>
  );
  if (shartnoma.shartnoma_id == null) return <p className="fz-note fz-note--warn text-[12.5px]"><AlertTriangle aria-hidden="true" /><span>{t('Obyekt shartnomaga bog‘lanmagan.')} <Link className="underline" to="/admin/shartnoma-liniya">{t('Shartnomalar')}</Link></span></p>;
  const m = korrektirovkaModeli({ paket: p, shartnoma });
  const yangi = new URLSearchParams({ obyekt: String(obyektId), ds: '1', ds_izoh: `Korrektirovka ${p.raqam}`, ...(m.yangiJami != null ? { ds_summa: String(m.yangiJami) } : {}) });
  return (
    <div className="space-y-2 text-[12.5px]" data-testid="korr-ds">
      <p>{t('Imzolangan qo‘shimcha kelishuvga bog‘lang, shundan keyin F-2 bu ishlarni kelishilgan deb oladi.')}</p>
      {m.oldingiJami != null && m.yangiJami != null && <p data-testid="korr-yangi-jami">{t('Hozir kiritilgan shartnoma summasi {a} so‘m, korrektirovka bilan {b} so‘m bo‘ladi (QQS bilan).', { a: pulMatn(m.oldingiJami), b: pulMatn(m.yangiJami) })}</p>}
      {m.shartnomaOzgardi && <p className="fz-note fz-note--warn" role="note" data-testid="korr-shartnoma-ozgardi"><AlertTriangle aria-hidden="true" /><span>{t('Shartnoma summasi kelishilgandan keyin o‘zgargan. Shu ishlar uchun yangi kelishuv kiritilgan bo‘lsa, uni pastdan tanlab bog‘lang.')}</span></p>}
      {yozadi && <div className="flex flex-wrap items-center gap-2">
        <select className={kir} aria-label={t('Qo‘shimcha kelishuv')} value={ds} onChange={(e) => setDs(e.target.value)}><option value="">{dslar.length ? t('kelishuvni tanlang') : t('kelishuv kiritilmagan')}</option>
          {dslar.map((x) => <option key={x.id} value={x.id}>№ {x.raqam ?? '—'} · {kunMatn(x.sana)} · {x.jami_nds_bilan == null ? t('summa kiritilmagan') : pulMatn(x.jami_nds_bilan)}</option>)}</select>
        <button type="button" className="fz-btn fz-btn--primary" disabled={band || !ds} onClick={() => void yoz('ds_bogla', { ds_id: Number(ds) })}>{t('Bog‘lash')}</button>
        {moliyaYozadi ? <Link className="fz-btn" to={`/admin/nakopitelniy?${yangi.toString()}#shartnoma-svod`}>{t('Yangi kelishuvni kiritish')}</Link>
          : <span className="text-text-mute">{t('Yangi kelishuv summasini moliya yozish huquqi bor xodim kiritadi.')}</span>}
      </div>}
    </div>
  );
}
