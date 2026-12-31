/**
 * Ro‘yxat bo‘yicha birga hal qilinadigan savollar: hajm qanday o‘qilgani (ustun va birlik bo‘yicha bir marta, asl yozuv yonida),
 * jami yoki qismlari, bitta norma bir necha qatorga taklif qilingani. Qatorning o‘zida g‘alati yozuvi bo‘lsa, savol qatorda qoladi.
 */
import { useState } from 'react';
import { t } from '../../i18n/til';
import type { TanlovNomzodi } from '../../lib/smeta-ai/protokol';
import { aslMatni, BIRGA_BOLAK, type HajmGuruhi, type IchidaSavoli, type IzohGuruhi, type NormaSavoli, type Savollar, type UstunSavoli } from '../../lib/smeta-royxat/savollar';
import type { RoyxatQatori } from '../../lib/smeta-royxat/turlar';

export type SavolAmallari = {
  hajm(idlar: string[]): void;
  ustun(idlar: string[], javob: string): void;
  ichida(idlar: string[], olinadi: ReadonlySet<string>): void;
  /** Izohi hajmni o‘zgartirmaydigan qatorlar yopiladi, o‘zgartiradiganlari alohida so‘raladi. */ izoh(korilgan: string[], ozgartiradi: ReadonlySet<string>): void;
  norma(idlar: string[], birXilNom: boolean): void;
  /** Belgilanganlari tasdiqlanadi, belgisi olinganlari alohida savolga o‘tadi. */ birga(togri: string[], alohida: string[]): void;
  boshqaNorma(idlar: string[], n: TanlovNomzodi): void;
  korsat(idlar: string[]): void;
};

const vergul = (s: string) => s.replaceAll('.', ',');
const idlar = (l: readonly RoyxatQatori[]) => l.map(q => q.ish.id);
const oqilgan = (q: RoyxatQatori) => (q.niyat.hajm ? `${vergul(q.niyat.hajm.qiymat)} ${q.niyat.birlik}` : '—');
const ustunMatni = (ustun: string) => (ustun ? `«${ustun}»` : t('Hajm ustuni'));
const KORINADI = 6;

/** Norma bilan birga qo‘shiladigan qalinlik normasi: tasdiq uni ham yopadi, shuning uchun yonida ko‘rinadi. */
const Qoshimcha = ({ q }: { q: RoyxatQatori }) => q.qoshimchalar.map(x => <small key={x.id}>{t('Qo‘shimcha norma: {k} × {m}', { k: x.tanlangan?.kod ?? '—', m: `${x.minus ? '−' : ''}${vergul(x.koeffitsientlar?.[0]?.qiymat ?? '1')}` })}</small>);

const UstunSarlavhasi: Record<UstunSavoli['tur'], (s: UstunSavoli) => string> = {
  USTUN: s => (s.javoblar.length > 1 ? t('Hajm qaysi ustundan olinsin?') : t('Hajm shu ustundan olinganmi: {u}?', { u: s.javoblar[0] ?? '' })),
  ONLIK: () => t('Nuqta yoki vergul nimani bildiradi: kasrnimi yoki mingliklarnimi?'),
  MASSHTAB: s => t('Hujjatda «{m}» yozilgan: hajm ko‘paytirilsinmi?', { m: s.qatorlar[0]?.ish.kopaytma?.matn ?? s.birlik }),
  KOEF: () => t('Koeffitsient hajmga ko‘paytirilsinmi?'),
};

export function IshlarRoyxatiSavollar({ s, amallar, qulf }: { s: Savollar; amallar: SavolAmallari; qulf: boolean }) {
  if (!s.hajm.length && !s.ustun.length && !s.ichida.length && !s.izoh.length && !s.norma.length && s.birga.length < 2) return null;
  return <section className="studio-royxat__savollar" aria-label={t('Birga hal qilinadigan savollar')}><fieldset className="studio-royxat__qulf" disabled={qulf}>
    {s.hajm.length > 0 && <HajmKartasi guruhlar={s.hajm} amallar={amallar}/>}
    {s.ustun.map(x => <UstunKartasi key={x.kalit} s={x} amallar={amallar}/>)}
    {s.ichida.map(x => <IchidaKartasi key={x.kalit} s={x} amallar={amallar}/>)}
    {s.izoh.length > 0 && <IzohKartasi key={s.izoh[0].izoh} guruhlar={s.izoh} amallar={amallar}/>}
    {s.norma.map(x => <NormaKartasi key={x.kalit} s={x} amallar={amallar}/>)}
    {s.birga.length > 1 && <BirgaKartasi key={s.birga[0].ish.id} qatorlar={s.birga} amallar={amallar}/>}
  </fieldset></section>;
}

function HajmKartasi({ guruhlar, amallar }: { guruhlar: HajmGuruhi[]; amallar: SavolAmallari }) {
  const jami = guruhlar.reduce((a, g) => a + g.qatorlar.length, 0);
  return <article className="studio-royxat__karta">
    <h3>{t('Hajmlar shunday o‘qildi. To‘g‘rimi?')}</h3>
    <p>{t('Chapda hujjatdagi yozuv, o‘ngda o‘qilgan hajm. Hamma qatorni ko‘zdan kechiring: dastur faqat o‘zi shubhalangan joyni so‘raydi. Tasdiqlanmagan hajm smetaga o‘tmaydi.')}</p>
    <ul>{guruhlar.map(g => <li key={g.kalit}>
      <div><b>{ustunMatni(g.ustun)}</b> · {t('birlik «{a}» = {b}', { a: g.birlik || '—', b: g.koef === '1' ? g.olchov : `${g.olchov} × ${g.koef}` })} · {t('{n} qator', { n: g.qatorlar.length })}</div>
      <ul className="studio-royxat__namuna studio-royxat__namuna--uzun" tabIndex={0} aria-label={t('Hajmlar: {i}', { i: `${ustunMatni(g.ustun)} ${g.birlik}` })}>{g.qatorlar.map((q, i) => <li key={q.ish.id}><span>{q.ish.bolim && q.ish.bolim !== g.qatorlar[i - 1]?.ish.bolim ? <small>{q.ish.bolim}</small> : null}{q.ish.raqam ? `${q.ish.raqam}. ` : ''}{q.ish.nom}</span><span><q>{aslMatni(q)}</q> → <b>{oqilgan(q)}</b></span></li>)}</ul>
      <div className="studio-royxat__tugmalar">
        {guruhlar.length > 1 && <button type="button" className="fz-btn fz-btn--sm" aria-label={t('To‘g‘ri: {i}', { i: `${ustunMatni(g.ustun)} ${g.birlik}` })} onClick={() => amallar.hajm(idlar(g.qatorlar))}>{t('To‘g‘ri')}</button>}
        <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" aria-label={t('Qatorlarini ko‘rish: {i}', { i: `${ustunMatni(g.ustun)} ${g.birlik}` })} onClick={() => amallar.korsat(idlar(g.qatorlar))}>{t('Qatorlarini ko‘rish')}</button>
      </div>
    </li>)}</ul>
    <div className="studio-royxat__tugmalar"><button type="button" className="fz-btn fz-btn--sm fz-btn--primary" onClick={() => amallar.hajm(guruhlar.flatMap(g => idlar(g.qatorlar)))}>{t('Hamma hajm to‘g‘ri o‘qilgan ({n})', { n: jami })}</button></div>
  </article>;
}

/** Javob hamma qatorga qo‘yiladi: qatorlar to‘liq ko‘rinmaguncha tugma chiqmaydi. */
function UstunKartasi({ s, amallar }: { s: UstunSavoli; amallar: SavolAmallari }) {
  const [hammasi, setHammasi] = useState(false), yashirin = hammasi ? 0 : Math.max(0, s.qatorlar.length - KORINADI);
  return <article className="studio-royxat__karta">
    <h3>{UstunSarlavhasi[s.tur](s)}</h3>
    <p>{[s.ustun && ustunMatni(s.ustun), s.birlik && `«${s.birlik}»`, t('{n} qator', { n: s.qatorlar.length })].filter(Boolean).join(' · ')}</p>
    <div className="studio-royxat__jadvalcha"><table>
      <thead><tr><th scope="col">{t('Ish')}</th><th scope="col">{t('Hujjatda')}</th>{s.javoblar.map(j => <th key={j} scope="col">{j}</th>)}</tr></thead>
      <tbody>{(yashirin ? s.qatorlar.slice(0, KORINADI) : s.qatorlar).map(q => <tr key={q.ish.id}><td>{q.ish.nom}</td><td><q>{aslMatni(q)}</q></td>{q.ish.hajmSavoli!.javoblar.map(j => <td key={j.nom}>{j.hajm ? vergul(j.hajm).replaceAll('*', ' × ') : '—'}</td>)}</tr>)}</tbody>
    </table></div>
    <div className="studio-royxat__tugmalar">
      {yashirin > 0 ? <button type="button" className="fz-btn fz-btn--sm" onClick={() => setHammasi(true)}>{t('Qolgan {n} qatorni ham ko‘rish', { n: yashirin })}</button>
        : s.javoblar.map(j => <button key={j} type="button" className="fz-btn fz-btn--sm" onClick={() => amallar.ustun(idlar(s.qatorlar), j)}>{s.javoblar.length > 1 ? j : t('Ha, to‘g‘ri')} ({s.qatorlar.length})</button>)}
      <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={() => amallar.korsat(idlar(s.qatorlar))}>{t('Qatorlarini ko‘rish')}</button>
    </div>
  </article>;
}

function IchidaKartasi({ s, amallar }: { s: IchidaSavoli; amallar: SavolAmallari }) {
  // Hech biri oldindan belgilanmaydi: hammasi belgili tursa, ko‘rmay bosilgan «ha» hajmni ikki marta sanardi.
  const [tanlov, setTanlov] = useState<ReadonlySet<string>>(new Set());
  return <article className="studio-royxat__karta">
    <h3>{t('Bular jami va qismlari, variantlar yoki takror bo‘lishi mumkin. Qaysilari olinsin?')}</h3>
    <ul className="studio-royxat__tanlov">{s.qatorlar.map(q => <li key={q.ish.id}><label><input type="checkbox" checked={tanlov.has(q.ish.id)} onChange={e => { const x = new Set(tanlov); if (e.target.checked) x.add(q.ish.id); else x.delete(q.ish.id); setTanlov(x); }}/>
      <span>{q.ish.raqam ? `${q.ish.raqam}. ` : ''}{q.ish.nom}{q.ish.bolim ? <small>{q.ish.bolim}</small> : null}</span></label><span><q>{aslMatni(q)}</q> → <b>{oqilgan(q)}</b></span></li>)}</ul>
    <div className="studio-royxat__tugmalar"><button type="button" className="fz-btn fz-btn--sm" disabled={!tanlov.size} onClick={() => amallar.ichida(idlar(s.qatorlar), tanlov)}>{t('Belgilanganlari olinsin ({a} / {b})', { a: tanlov.size, b: s.qatorlar.length })}</button></div>
  </article>;
}

/** Hujjatdagi har bir notanish izoh hajm yonida ko‘rsatiladi: o‘qigich uning ma’nosini taxmin qilmaydi. */
function IzohKartasi({ guruhlar, amallar }: { guruhlar: IzohGuruhi[]; amallar: SavolAmallari }) {
  const [ozgartiradi, setOzgartiradi] = useState<ReadonlySet<string>>(new Set());
  const l = guruhlar.slice(0, BIRGA_BOLAK), tanlangan = l.filter(g => ozgartiradi.has(g.izoh));
  return <article className="studio-royxat__karta">
    <h3>{t('Bu izohlar hajmni o‘zgartiradimi?')}</h3>
    <p>{t('Hajmni o‘zgartiradigan izohni belgilang: uning qatorlarida hajm alohida so‘raladi. Yana {n} ta izoh navbatda.', { n: guruhlar.length - l.length })}</p>
    <ul className="studio-royxat__tanlov">{l.map(g => <li key={g.izoh}><label><input type="checkbox" checked={ozgartiradi.has(g.izoh)} onChange={e => { const x = new Set(ozgartiradi); if (e.target.checked) x.add(g.izoh); else x.delete(g.izoh); setOzgartiradi(x); }}/>
      <span><q>{g.izoh}</q><small>{g.qatorlar.slice(0, 3).map(q => q.ish.nom).join(' · ')}{g.qatorlar.length > 3 ? ` · ${t('{n} qator', { n: g.qatorlar.length })}` : ''}</small></span></label><span>{g.qatorlar.slice(0, 3).map(oqilgan).join(' · ')}</span></li>)}</ul>
    <div className="studio-royxat__tugmalar">
      <button type="button" className="fz-btn fz-btn--sm" onClick={() => amallar.izoh(l.map(g => g.izoh), ozgartiradi)}>{tanlangan.length ? t('Belgilangan {n} tasi o‘zgartiradi, qolgani yo‘q', { n: tanlangan.length }) : t('Hech biri o‘zgartirmaydi ({n})', { n: l.length })}</button>
      <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={() => amallar.korsat(l.flatMap(g => idlar(g.qatorlar)))}>{t('Qatorlarini ko‘rish')}</button>
    </div>
  </article>;
}

/** Bir bo‘lakda ko‘pi bilan BIRGA_BOLAK qator: uzun ro‘yxat o‘qilmay tasdiqlanmasin. Belgisi olingan qator jadvalda alohida so‘raladi. */
function BirgaKartasi({ qatorlar, amallar }: { qatorlar: RoyxatQatori[]; amallar: SavolAmallari }) {
  const [chetda, setChetda] = useState<ReadonlySet<string>>(new Set());
  const l = qatorlar.slice(0, BIRGA_BOLAK), olinadi = l.filter(q => !chetda.has(q.ish.id));
  return <article className="studio-royxat__karta">
    <h3>{t('Bu normalar yaqin, lekin har birida izoh bor. Bir ishmi?')}</h3>
    <p>{t('Chapda hujjatdagi nom, o‘ngda norma. Mos kelmaganining belgisini oling: u jadvalda alohida so‘raladi. Yana {n} ta qator navbatda.', { n: qatorlar.length - l.length })}</p>
    <ul className="studio-royxat__tanlov">{l.map(q => <li key={q.ish.id}><label><input type="checkbox" checked={!chetda.has(q.ish.id)} onChange={e => { const x = new Set(chetda); if (e.target.checked) x.delete(q.ish.id); else x.add(q.ish.id); setChetda(x); }}/>
      <span>{q.ish.nom}{q.niyat.tanlangan?.sabab || q.niyat.taxmin ? <small>{q.niyat.taxmin ?? q.niyat.tanlangan?.sabab}</small> : null}</span></label><span>{q.niyat.tanlangan!.kod} · {q.niyat.tanlangan!.nom}<Qoshimcha q={q}/></span></li>)}</ul>
    <div className="studio-royxat__tugmalar"><button type="button" className="fz-btn fz-btn--sm" disabled={!olinadi.length} onClick={() => amallar.birga(idlar(olinadi), idlar(l.filter(q => chetda.has(q.ish.id))))}>{t('Belgilangan normalar to‘g‘ri ({n})', { n: olinadi.length })}</button></div>
  </article>;
}

function NormaKartasi({ s, amallar }: { s: NormaSavoli; amallar: SavolAmallari }) {
  const [hammasi, setHammasi] = useState(false);
  const korinadi = hammasi ? s.qatorlar : s.qatorlar.slice(0, KORINADI), n = s.tanlangan;
  return <article className="studio-royxat__karta">
    <h3>{t('{n} ta qatorga bitta norma taklif qilindi. To‘g‘rimi?', { n: s.qatorlar.length })}</h3>
    <p><b>{n.kod}</b> · {n.nom}{n.birlik ? ` (${n.birlik})` : ''}</p>
    <ul className="studio-royxat__namuna">{korinadi.map(q => <li key={q.ish.id}><span>{q.ish.nom}{q.niyat.taxmin || (q.niyat.tanlangan?.taxmin && q.niyat.tanlangan.sabab) ? <small>{[q.niyat.taxmin, q.niyat.tanlangan?.taxmin ? q.niyat.tanlangan.sabab : null].filter(Boolean).join(' · ')}</small> : null}</span><span>{oqilgan(q)}<Qoshimcha q={q}/></span></li>)}</ul>
    <div className="studio-royxat__tugmalar">
      {!hammasi && s.qatorlar.length > KORINADI ? <button type="button" className="fz-btn fz-btn--sm" onClick={() => setHammasi(true)}>{t('Qolgan {n} qatorni ham ko‘rish', { n: s.qatorlar.length - KORINADI })}</button>
        : <button type="button" className="fz-btn fz-btn--sm" aria-label={t('Shu norma to‘g‘ri: {k}', { k: n.kod })} onClick={() => amallar.norma(idlar(s.qatorlar), s.birXilNom)}>{t('Shu norma to‘g‘ri ({n})', { n: s.qatorlar.length })}</button>}
      <select aria-label={t('Hammasiga boshqa norma: {k}', { k: n.kod })} value="" onChange={e => { const x = s.nomzodlar.find(c => c.id === e.target.value); if (x) amallar.boshqaNorma(idlar(s.qatorlar), x); }}>
        <option value="">{t('Hammasiga boshqa norma…')}</option>
        {s.nomzodlar.filter(c => c.id !== n.workId).map(c => <option key={c.id} value={c.id}>{c.kod} · {c.nom}</option>)}
      </select>
      <button type="button" className="fz-btn fz-btn--sm fz-btn--ghost" onClick={() => amallar.korsat(idlar(s.qatorlar))}>{t('Qatorlarini ko‘rish')}</button>
    </div>
  </article>;
}
