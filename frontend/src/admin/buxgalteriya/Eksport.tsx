import { useCallback, useEffect, useMemo, useState } from 'react';
import { AlertTriangle, CheckCircle2, Download } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { bank1cMatn, ppExcel } from '../../lib/buxgalteriya/tashqi/bank-1c';
import { xlsx1c, xml1c } from '../../lib/buxgalteriya/tashqi/bux-1c';
import { soliqExcel } from '../../lib/buxgalteriya/tashqi/soliq';
import { KODLASHLAR, type Kodlash } from '../../lib/buxgalteriya/tashqi/kodlash';
import { SUKUT_DEPS, malumotYigish, xulosaQur, type Deps, type SverkaQator, type Xulosa } from '../../lib/buxgalteriya/tashqi/yigish';
import { HUJJAT_KALITLARI, MATN_FORMAT_TOKEN, eksportKorishRuxsati, type MatnTokenQoidasi } from '../../lib/buxgalteriya/tashqi/ruxsat';
import { tiyinKorsat } from '../../lib/buxgalteriya/tashqi/tiyin';
import { Izoh, XatoQator } from './umumiy';
import { kirit, type Davr } from './yordamchi';

type Tur = 'bank' | 'bux1c' | 'soliq';
const TURLAR: Array<[Tur, () => string, () => string]> = [
  ['bank', () => t('Bank: to‘lov topshiriqlari'), () => t('Chiquvchi to‘lovlar: bank fayli (1CClientBankExchange) va chop etiladigan Excel.')],
  ['bux1c', () => t('1C: provodka, kontragent, hujjat'), () => t('Davr bo‘yicha Excel (barqaror ustunlar) va oddiy XML — 1C tashqi ishlovi o‘qishi uchun.')],
  ['soliq', () => t('Soliq: QQS reestrlari'), () => t('Sotuv va xarid reestri, QQS 12% alohida, jurnal bilan sverka. Faqat tayyorlash — soliq organiga topshirilmaydi.')],
];

function Sverka({ s }: { s: SverkaQator }) {
  const mos = s.farq === 0n;
  return (
    <p role="status" className={`flex flex-wrap items-center gap-1 text-[12.5px] ${mos ? 'text-ok' : 'text-warn'}`}>
      {mos ? <CheckCircle2 size={14} /> : <AlertTriangle size={14} />}
      <span>{s.nom}: {t('eksport')} <b>{tiyinKorsat(s.eksport)}</b> · {t('daftar')} <b>{tiyinKorsat(s.daftar)}</b> · {t('farq')} <b>{tiyinKorsat(s.farq)}</b></span>
      <Izoh matn={t('Farq nolga teng bo‘lmasa, sabab pastda ko‘rsatiladi. Bu son yashirilmaydi va jimgina to‘g‘rilanmaydi.')} />
    </p>
  );
}

export function Eksport({ kid, davr, versiya, perm, deps = SUKUT_DEPS, matnToken = MATN_FORMAT_TOKEN }: {
  kid: number; davr: Davr; versiya: number; perm?: ReadonlyArray<string> | null; deps?: Deps; matnToken?: MatnTokenQoidasi;
}) {
  const [tur, setTur] = useState<Tur>('bank');
  const [kodlash, setKodlash] = useState<Kodlash>('windows-1251');
  const [x, setX] = useState<Xulosa | null>(null);
  const [kompNom, setKompNom] = useState<string | null>(null);
  const [profilXato, setProfilXato] = useState<string | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const korishMumkin = eksportKorishRuxsati(perm);

  const yukla = useCallback(async () => {
    if (!korishMumkin) return;
    setX(null); setXato(null);
    const r = await malumotYigish(kid, davr.dan, davr.gacha, deps);
    if (!r.ok) { setXato(r.error); return; }
    setKompNom(r.m.kompaniya ? (r.m.kompaniya.toliq_nom || r.m.kompaniya.nom) : null);
    setProfilXato(r.m.profilXato);
    setX(xulosaQur(r.m, new Date().toISOString().slice(0, 10)));
  }, [kid, davr.dan, davr.gacha, deps, korishMumkin]);
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { void yukla(); }, [yukla, versiya]);

  const bank = x?.bank.natija;
  const bankTxt = useMemo(() => (x && bank && bank.tayyor.length > 0
    ? bank1cMatn(bank.tayyor, { kodlash, dan: davr.dan, gacha: davr.gacha, yaratildi: new Date() }) : null), [x, bank, kodlash, davr.dan, davr.gacha]);

  if (!korishMumkin) return <p className="text-[13px] text-text-mute">{t('Eksport uchun moliyaviy ma‘lumotni ko‘rish ruxsati kerak.')}</p>;

  const matnYopiq = matnToken == null ? t('Matn va XML fayllar uchun token tarifi hali belgilanmagan — yuklash o‘chiq. Excel hujjatlar ishlaydi.') : null;
  const bekorSabab = (bor: boolean, bosh: boolean): string | null => (!x ? t('Ko‘rik yuklanmoqda…') : bosh ? t('Bu davrda eksport qilinadigan ma‘lumot yo‘q.') : !bor ? t('Eksport qilinadigan tayyor qator yo‘q.') : null);

  const yuklab = async (nom: string, bytes: Uint8Array, kalit: string, sabab: string, mime: string | undefined, yacheyka?: number) => {
    if (!kid) return;
    setBand(true);
    const r = await hujjatTokenBilan({ kompaniyaId: kid, bytes, hujjat: kalit, sabab: sabab.slice(0, 120), ...(yacheyka != null ? { yacheykalar: yacheyka } : {}) }, () => downloadBlob(bytes, nom, mime));
    setBand(false);
    toast(r.ok ? (r.xabar || t('Fayl yuklandi')) : r.xabar, r.ok ? 'ok' : 'danger');
  };

  const bankExcel = () => { if (!bank) return; const f = ppExcel(bank.tayyor, { dan: davr.dan, gacha: davr.gacha }); void yuklab(f.faylNomi, f.bytes, HUJJAT_KALITLARI.bank, `Платёжные поручения · ${davr.dan}…${davr.gacha}`, undefined); };
  const bankFayl = () => { if (!bankTxt) return; void yuklab(bankTxt.faylNomi, bankTxt.bytes, HUJJAT_KALITLARI.bank, `1CClientBankExchange · ${davr.dan}…${davr.gacha}`, 'text/plain', bank?.tayyor.length); };
  const m1 = x?.buxgalteriya.model;
  const faylNomi1c = `QURAI_1C_${davr.dan}_${davr.gacha}`;
  const bux1cExcel = async () => { if (!m1) return; void yuklab(`${faylNomi1c}.xlsx`, await xlsx1c(m1), HUJJAT_KALITLARI.bux1c, `1C · ${davr.dan}…${davr.gacha}`, undefined); };
  const bux1cXml = () => { if (!m1) return; void yuklab(`${faylNomi1c}.xml`, new TextEncoder().encode(xml1c(m1)), HUJJAT_KALITLARI.bux1c, `1C XML · ${davr.dan}…${davr.gacha}`, 'application/xml', m1.provodkalar.length); };
  const sq = x?.soliq.model;
  const soliqYukla = () => { if (!sq) return; const f = soliqExcel(sq, kompNom); void yuklab(f.faylNomi, f.bytes, HUJJAT_KALITLARI.soliq, `НДС реестры · ${davr.dan}…${davr.gacha}`, undefined); };

  const tugma = (nom: string, onClick: () => void, sabab: string | null) => (
    <div className="flex flex-col gap-0.5">
      <button type="button" className="fz-btn" disabled={band || sabab != null} onClick={onClick}><Download size={13} /> {nom}</button>
      {sabab && <span className="text-[11px] text-text-mute">{sabab}</span>}
    </div>
  );

  return (
    <div className="space-y-4">
      <XatoQator xato={xato ?? (profilXato && tur === 'bank' ? `${t('Kompaniya profili o‘qilmadi')}: ${profilXato}` : null)} />
      <div role="radiogroup" aria-label={t('Nimani eksport qilish')} className="flex flex-wrap gap-2">
        {TURLAR.map(([k, nom, izoh]) => (
          <button key={k} type="button" role="radio" aria-checked={tur === k} title={izoh()} onClick={() => setTur(k)}
            className={`fz-btn ${tur === k ? 'border-accent font-semibold' : ''}`}>{nom()}</button>
        ))}
      </div>
      <p className="text-[12px] text-text-mute">{TURLAR.find(([k]) => k === tur)?.[2]()}</p>

      {!x && !xato && <p className="text-[13px] text-text-mute">{t('Ko‘rik yuklanmoqda…')}</p>}
      {x && x.bosh && <p role="status" className="text-[13px] text-text-mute">{t('Bu davrda eksport qilinadigan ma‘lumot yo‘q.')}</p>}

      {x && !x.bosh && tur === 'bank' && bank && (
        <section className="fz-panel space-y-3" aria-label={t('Bank: ko‘rik')}>
          <div className="grid grid-cols-1 gap-2 text-[12.5px] sm:grid-cols-3">
            <div><span className="block text-[11px] uppercase text-text-mute">{t('Tayyor to‘lovlar')}</span><b>{bank.tayyor.length}</b> · {tiyinKorsat(bank.tayyorTiyin)}</div>
            <div><span className="block text-[11px] uppercase text-text-mute">{t('Rekvizit yetishmaydi')}</span><b>{bank.bloklangan.length}</b> · {tiyinKorsat(bank.bloklanganTiyin)}</div>
            <div><span className="block text-[11px] uppercase text-text-mute">{t('Jurnalga yozilmagan')}</span><b>{x.bank.yozilmagan}</b></div>
          </div>
          <Sverka s={x.bank.sverka} />
          {bank.bloklangan.length > 0 && (
            <details open className="text-[12.5px]">
              <summary className="cursor-pointer font-semibold text-warn">{t('Bu to‘lovlar eksportdan chiqarildi — rekvizitni to‘ldiring')}</summary>
              <ul className="mt-1 space-y-1">
                {bank.bloklangan.map((b) => (
                  <li key={b.tolovId}><b>{b.raqam ?? `#${b.tolovId}`}</b> · {b.kontragent ?? '—'} · {b.sana.slice(0, 10)}: {b.yetishmaydi.join('; ')}</li>
                ))}
              </ul>
            </details>
          )}
          <div className="flex flex-wrap items-end gap-3">
            <label className="text-[12px]">
              <span className="mb-1 block text-[11px] uppercase text-text-mute">{t('Kodlash')}<Izoh matn={t('1CClientBankExchange formati Windows kod sahifasi (windows-1251) uchun yozilgan — bank dasturi boshqasini so‘ramasa, shuni qoldiring. Yangi mijozlar UTF-8 ni ham o‘qiydi.')} /></span>
              <select className={`${kirit} w-40`} value={kodlash} onChange={(e) => setKodlash(e.target.value as Kodlash)} aria-label={t('Kodlash')}>
                {KODLASHLAR.map((k) => <option key={k} value={k}>{k === 'utf-8' ? 'UTF-8' : 'windows-1251'}</option>)}
              </select>
            </label>
            {tugma(t('Excel (chop etish)'), bankExcel, bekorSabab(bank.tayyor.length > 0, false))}
            {tugma(t('Bank fayli (.txt)'), bankFayl, bekorSabab(bank.tayyor.length > 0, false) ?? matnYopiq ?? (bankTxt && bankTxt.kodlanmagan.length > 0 ? t('windows-1251 da yo‘q belgi: {b}. UTF-8 ni tanlang.', { b: bankTxt.kodlanmagan.join(' ') }) : null))}
          </div>
        </section>
      )}

      {x && !x.bosh && tur === 'bux1c' && m1 && (
        <section className="fz-panel space-y-3" aria-label={t('1C: ko‘rik')}>
          <div className="grid grid-cols-2 gap-2 text-[12.5px] sm:grid-cols-4">
            <div><span className="block text-[11px] uppercase text-text-mute">{t('Provodkalar')}</span><b>{m1.meta.provodkaSoni}</b></div>
            <div><span className="block text-[11px] uppercase text-text-mute">{t('Kontragentlar')}</span><b>{m1.meta.kontragentSoni}</b></div>
            <div><span className="block text-[11px] uppercase text-text-mute">{t('Hujjatlar')}</span><b>{m1.meta.hujjatSoni}</b></div>
            <div><span className="block text-[11px] uppercase text-text-mute">{t('Jami summa')}</span><b>{tiyinKorsat(m1.jamiTiyin)}</b></div>
          </div>
          <Sverka s={x.buxgalteriya.sverka} />
          {m1.noaniq.length > 0 && <p role="alert" className="text-[12.5px] text-danger">{t('Summasi tiyinga aniq sig‘maydigan provodkalar bor (id: {n}) — eksport bloklandi.', { n: m1.noaniq.slice(0, 10).join(', ') })}</p>}
          <div className="flex flex-wrap items-end gap-3">
            {tugma(t('Excel'), () => void bux1cExcel(), m1.noaniq.length > 0 ? t('Aniq emas summa bor.') : bekorSabab(m1.provodkalar.length > 0, false))}
            {tugma(t('XML'), bux1cXml, m1.noaniq.length > 0 ? t('Aniq emas summa bor.') : bekorSabab(m1.provodkalar.length > 0, false) ?? matnYopiq)}
          </div>
        </section>
      )}

      {x && !x.bosh && tur === 'soliq' && sq && (
        <section className="fz-panel space-y-3" aria-label={t('Soliq: ko‘rik')}>
          <div className="grid grid-cols-2 gap-2 text-[12.5px] sm:grid-cols-4">
            <div><span className="block text-[11px] uppercase text-text-mute">{t('Sotuv: hujjat')}</span><b>{sq.sotuv.qatorlar.length}</b></div>
            <div><span className="block text-[11px] uppercase text-text-mute">{t('Sotuv: QQS')}</span><b>{tiyinKorsat(sq.sotuv.nds)}</b></div>
            <div><span className="block text-[11px] uppercase text-text-mute">{t('Xarid: hujjat')}</span><b>{sq.xarid.qatorlar.length}</b></div>
            <div><span className="block text-[11px] uppercase text-text-mute">{t('Xarid: QQS')}</span><b>{tiyinKorsat(sq.xarid.nds)}</b></div>
          </div>
          <Sverka s={x.soliq.sverka} />
          <ul className="space-y-0.5 text-[12px]">
            {sq.sverka.map((q) => <li key={q.nom} className={q.farq === 0n ? 'text-text-mute' : 'text-warn'}>{q.nom}: {tiyinKorsat(q.reestr)} / {tiyinKorsat(q.jurnal)} → {tiyinKorsat(q.farq)}</li>)}
          </ul>
          {sq.stavkaOgohSoni > 0 && <p className="text-[12px] text-warn">{t('QQS 12% dan farq qiladigan qatorlar: {n} (Excel da belgilangan).', { n: sq.stavkaOgohSoni })}</p>}
          <p className="text-[12px] text-text-mute">{t('Bu faqat hisobotga tayyorlash: soliq organiga topshirilmaydi.')}</p>
          <div className="flex flex-wrap gap-3">
            {tugma(t('Excel'), soliqYukla, sq.noaniq > 0 ? t('Aniq emas summa bor.') : bekorSabab(sq.sotuv.qatorlar.length + sq.xarid.qatorlar.length > 0, false))}
          </div>
        </section>
      )}
    </div>
  );
}
