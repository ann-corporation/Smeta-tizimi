import { useCallback, useEffect, useRef, useState } from 'react';
import { Link } from 'react-router-dom';
import { AlertTriangle, Download, Info, RefreshCw } from 'lucide-react';
import { t } from '../../i18n/til';
import { narxDinamikaOqi, narxDinamikaYangila, narxXatoKaliti } from '../../api/narx-dinamika-api';
import { downloadBlob } from '../../lib/construction-document-control/export/download-helper';
import { narxDinamikaXlsx } from '../../lib/narx-dinamika/eksport';
import { hujjatTokenBilan } from '../../lib/token-hujjat';
import {
  eskirganYorliq, farq, farqFoiz, hajm, ishonchYorliq, keshYorliq, manbaYorliq, narxKiritishHavolasi, pul, qamrovChizigi, sanaMatni,
} from '../../lib/narx-dinamika/korinish';
import type { NarxDinamikaJavob, NarxDinamikaPaket } from '../../lib/narx-dinamika/tiplar';

type Xabar = { tur: 'ok' | 'xato' | 'info'; matn: string };
const MALUM_EMAS = '—';

/**
 * Obyekt → «Narx dinamikasi» (F5). FAQAT keshdan o'qiydi (jonli hisob yo'q): `/api/narx-dinamika` -> t2_narx_dinamika_v1.
 * Pul QQS siz; asosiy raqam USTAMASIZ, ustamali — «taxminiy». Joriy narxi noma'lum qism hech qachon 0 ko'rsatilmaydi:
 * qamrov chizig'ida alohida va resurslar ro'yxatida «narx kiritish» havolasi bilan.
 */
export function NarxDinamikaPanel({ kompaniyaId, obyektId, obyektNomi }: { kompaniyaId: number; obyektId: number; obyektNomi?: string | null }) {
  const [sana, setSana] = useState<string | null>(null); // null = server «bugun» (Asia/Tashkent)
  const [javob, setJavob] = useState<NarxDinamikaJavob | null>(null);
  const [yuklanmoqda, setYuklanmoqda] = useState(true);
  const [xato, setXato] = useState('');
  const [yangilanmoqda, setYangilanmoqda] = useState(false);
  const [eksportBand, setEksportBand] = useState(false);
  const [xabar, setXabar] = useState<Xabar | null>(null);
  const eng = useRef(0);

  const yukla = useCallback(async (s: string | null) => {
    const n = ++eng.current;
    setYuklanmoqda(true); setXato('');
    const r = await narxDinamikaOqi(kompaniyaId, obyektId, s);
    if (n !== eng.current) return; // eskirgan javob (sana/obyekt almashgan)
    if ('code' in r) { setJavob(null); setXato(r.code); } else setJavob(r);
    setYuklanmoqda(false);
  }, [kompaniyaId, obyektId]);

  useEffect(() => { setSana(null); setJavob(null); setXabar(null); void yukla(null); }, [yukla]);

  const sanaOzgardi = (v: string) => { const s = /^\d{4}-\d{2}-\d{2}$/.test(v) ? v : null; setSana(s); setXabar(null); void yukla(s); };

  const qaytaHisobla = async () => {
    setYangilanmoqda(true); setXabar(null);
    const r = await narxDinamikaYangila(kompaniyaId, obyektId, sana);
    setYangilanmoqda(false);
    if ('code' in r) { setXabar({ tur: 'xato', matn: t(narxXatoKaliti(r.code)) }); return; }
    if (!r.yangilandi) setXabar({ tur: 'info', matn: r.sabab === 'band' ? t('Hisob hozir boshqa so‘rov bilan bajarilmoqda — birozdan keyin qayta urinib ko‘ring.') : t('Hisob yangi (oxirgi 60 soniyada hisoblangan) — qayta hisoblash shart emas.') });
    else setXabar({ tur: 'ok', matn: t('Qayta hisoblandi.') });
    await yukla(sana);
  };

  const paket = javob?.paket ?? null;
  const eksport = async () => {
    if (!paket || !javob) return;
    setEksportBand(true); setXabar(null);
    try {
      const { bytes, faylNomi } = await narxDinamikaXlsx({ paket, obyektNomi: obyektNomi ?? `#${obyektId}`, hisobSana: javob.hisob_sana, kesh: javob.kesh });
      const r = await hujjatTokenBilan({ kompaniyaId, bytes, hujjat: 'NARX_DINAMIKA', obyekt: obyektId, sabab: `Narx dinamikasi · ${obyektNomi ?? `#${obyektId}`} · ${javob.hisob_sana}`.slice(0, 120) }, () => downloadBlob(bytes, faylNomi));
      if (r.ok) { if (r.xabar) setXabar({ tur: 'ok', matn: r.xabar }); } else setXabar({ tur: 'xato', matn: r.xabar });
    } catch { setXabar({ tur: 'xato', matn: t('Excel fayli tuzilmadi. Qayta urinib ko‘ring.') }); }
    finally { setEksportBand(false); }
  };

  const kesh = javob ? keshYorliq(javob.kesh) : null;

  return (
    <div className="space-y-4 text-[13px]" aria-label={t('Narx dinamikasi')} data-testid="narx-dinamika-panel">
      <div className="flex flex-wrap items-center gap-2">
        <label className="flex items-center gap-1.5 text-text-dim">
          <span>{t('Hisob sanasi')}</span>
          <input type="date" aria-label={t('Hisob sanasi')} value={sana ?? javob?.hisob_sana ?? ''} onChange={(e) => sanaOzgardi(e.target.value)}
            className="h-8 rounded-md border border-[var(--border-strong)] bg-bg px-2 text-[13px]" data-testid="narx-sana" />
        </label>
        {kesh && <span className={kesh.chip} data-testid="narx-kesh-belgi" data-kesh={javob?.kesh}>{kesh.matn}</span>}
        {javob?.hisoblandi && <span className="text-[12px] text-text-mute">{t('Hisoblangan')}: {sanaMatni(javob.hisoblandi)}</span>}
        <span className="ml-auto flex flex-wrap items-center gap-1.5">
          <button type="button" className="fz-btn fz-btn--sm" onClick={() => void qaytaHisobla()} disabled={yangilanmoqda || yuklanmoqda} data-testid="narx-qayta-hisobla">
            <RefreshCw aria-hidden="true" className={yangilanmoqda ? 'animate-spin' : ''} />{t('Qayta hisoblash')}
          </button>
          <button type="button" className="fz-btn fz-btn--sm" onClick={() => void eksport()} disabled={!paket || eksportBand} data-testid="narx-excel">
            <Download aria-hidden="true" />{t('Excel')}
          </button>
        </span>
      </div>

      {xabar && <div role="status" className={`fz-note ${xabar.tur === 'xato' ? 'fz-note--danger' : xabar.tur === 'ok' ? 'fz-note--info' : 'fz-note--warn'}`}><Info aria-hidden="true" /><span>{xabar.matn}</span></div>}
      {yuklanmoqda && !javob && <div className="skel min-h-[160px] rounded-xl" aria-busy="true" />}
      {xato && (
        <div role="alert" className="fz-note fz-note--danger">
          <AlertTriangle aria-hidden="true" /><span className="flex-1">{t(narxXatoKaliti(xato))}</span>
          <button type="button" className="fz-btn fz-btn--sm" onClick={() => void yukla(sana)}>{t('Qayta urinish')}</button>
        </div>
      )}

      {javob && javob.kesh === 'eskirgan' && (
        <div role="status" className="fz-note fz-note--warn" data-testid="narx-eskirgan-izoh"><AlertTriangle aria-hidden="true" />
          <span>{t('Smeta, F2 yoki narxlar o‘zgargan — ko‘rsatilgan raqamlar oxirgi hisobdan. «Qayta hisoblash» ni bosing.')}</span></div>
      )}
      {javob && javob.kesh === 'yoq' && !paket && (
        <div role="status" className="fz-note fz-note--info" data-testid="narx-yoq-izoh"><Info aria-hidden="true" />
          <span className="flex-1">{t('Bu sana uchun narx dinamikasi hisoblanmagan. «Qayta hisoblash» ni bosing — raqamlar o‘ylab topilmaydi.')}
            {javob.mavjud_sanalar && javob.mavjud_sanalar.length > 0 && <> {t('Hisoblangan sanalar')}: {javob.mavjud_sanalar.map((s) => (
              <button key={s} type="button" className="mx-0.5 underline" onClick={() => sanaOzgardi(s)}>{sanaMatni(s)}</button>))}</>}</span></div>
      )}

      {paket && <PaketKorinishi paket={paket} obyektId={obyektId} />}
    </div>
  );
}

function Plitka({ nom, children, izoh, testId }: { nom: string; children: React.ReactNode; izoh?: React.ReactNode; testId?: string }) {
  return (
    <div className="karta flex min-w-0 flex-col gap-1.5 p-4" data-testid={testId}>
      <span className="text-[12px] font-medium uppercase tracking-[0.04em] text-text-dim">{nom}</span>
      <div className="min-w-0 text-[20px] font-semibold tabular-nums text-text">{children}</div>
      {izoh && <div className="text-[12px] text-text-mute tabular-nums">{izoh}</div>}
    </div>
  );
}

export function PaketKorinishi({ paket, obyektId }: { paket: NarxDinamikaPaket; obyektId: number }) {
  const { smeta, qoldiq, qamrov, kat, resurslar, nomalum_resurslar: nomalum, kesilgan } = paket;
  const chiziq = qamrovChizigi(qamrov);
  const ustamali = qoldiq.ustamali;
  const malumKesilgan = kesilgan.malum_jami > kesilgan.malum_royxatda;
  const nomalumKesilgan = kesilgan.nomalum_jami > kesilgan.nomalum_royxatda;
  return (
    <>
      <div className="grid gap-3 sm:grid-cols-3">
        <Plitka nom={t('Smeta: baza narxda')} testId="narx-plitka-baza"
          izoh={<>{t('Joriy narxi ma‘lum qism')}: {pul(smeta.malum.baza)}</>}>{pul(smeta.baza)}</Plitka>
        <Plitka nom={t('Smeta: joriy narxda')} testId="narx-plitka-joriy"
          izoh={<>{t('Farq')}: {farq(smeta.malum.farq)} · {t('Noma‘lum qism baza narxda')}: {pul(smeta.nomalum.baza)}</>}>
          {pul(smeta.malum.joriy)} <span className="text-[12px] font-normal text-text-mute">{t('faqat narxi ma‘lum qism')}</span></Plitka>
        <Plitka nom={t('Qolgan ish: kutilayotgan o‘sish')} testId="narx-plitka-qoldiq"
          izoh={<>{t('Narxi noma‘lum qism (baza narxda)')}: {pul(qoldiq.nomalum.baza)}</>}>
          <span data-testid="narx-qoldiq-asosiy">{farq(qoldiq.malum.farq)}</span>{' '}
          <span className="text-[12px] font-normal text-text-mute">{t('ustamasiz, QQS siz')}</span>
          <div className="mt-1 text-[13px] font-medium text-text-dim" data-testid="narx-qoldiq-ustamali">
            {ustamali
              ? <>{t('Ustamali')}: {farq(ustamali.malum_farq)} <span className="fz-chip fz-chip--warn" data-testid="narx-taxminiy-belgi">{t('taxminiy')}</span></>
              : <>{t('Ustamali')}: {MALUM_EMAS} <span className="text-[12px] font-normal text-text-mute">{t('hisoblanmadi')}</span></>}
          </div>
        </Plitka>
      </div>
      {qoldiq.ortiqcha.soni > 0 && (
        <p className="text-[12px] text-text-mute">{t('F2 hajmi smetadan oshgan {n} qator qolgan ish o‘sishiga kirmaydi.', { n: qoldiq.ortiqcha.soni })}</p>
      )}

      <section aria-label={t('Narx qamrovi')} data-testid="narx-qamrov" className="space-y-1.5">
        <h4 className="text-[13px] font-semibold text-text">{t('Narx qamrovi (qolgan ish qiymati bo‘yicha)')}</h4>
        {chiziq ? (
          <>
            <div className="flex h-3 w-full overflow-hidden rounded-full bg-surface-2" role="img"
              aria-label={`${t('Joriy narxi ma‘lum')} ${foizMatn(chiziq.aniq + chiziq.taxminiy)}, ${t('noma‘lum')} ${foizMatn(chiziq.nomalum)}`}>
              <span style={{ width: `${chiziq.aniq}%`, background: 'var(--accent)' }} data-testid="narx-qamrov-aniq" />
              <span style={{ width: `${chiziq.taxminiy}%`, background: 'var(--warn, #d9a441)' }} data-testid="narx-qamrov-taxminiy" />
              <span style={{ width: `${chiziq.nomalum}%`, background: 'var(--danger, #c0392b)' }} data-testid="narx-qamrov-nomalum" />
            </div>
            <p className="text-[12px] text-text-dim tabular-nums" data-testid="narx-qamrov-matn">
              {t('Joriy narxi ma‘lum')}: {foizMatn(chiziq.aniq + chiziq.taxminiy)}{chiziq.taxminiy > 0 && <> ({t('shundan taxminiy')}: {foizMatn(chiziq.taxminiy)})</>} · {t('Joriy narxi noma‘lum')}: {foizMatn(chiziq.nomalum)}
            </p>
          </>
        ) : (
          <p className="text-[12px] text-text-mute" data-testid="narx-qamrov-yoq">{t('Qolgan ish qiymati yo‘q — qamrov ulushi aniqlanmaydi.')} {MALUM_EMAS}</p>
        )}
        {(qamrov.bazasiz_qator_soni > 0 || qamrov.kalitsiz_qator_soni > 0 || qamrov.yaxlit_qator_soni > 0) && (
          <p className="text-[12px] text-text-mute">
            {t('Baza narxsiz qator')}: {qamrov.bazasiz_qator_soni} · {t('Kalitsiz qator')}: {qamrov.kalitsiz_qator_soni} · {t('Yaxlit ichidagi qator')}: {qamrov.yaxlit_qator_soni}
          </p>
        )}
      </section>

      {kat.length > 0 && (
        <section aria-label={t('Kategoriyalar bo‘yicha')} className="space-y-1.5">
          <h4 className="text-[13px] font-semibold text-text">{t('Kategoriyalar bo‘yicha')}</h4>
          <div className="fz-table-wrap">
            <table className="fz-table min-w-[760px]" data-testid="narx-kat-jadval">
              <thead><tr>
                <th>{t('Kategoriya')}</th><th className="text-right">{t('Smeta baza')}</th><th className="text-right">{t('Smeta joriy')}</th><th className="text-right">{t('Farq')}</th>
                <th className="text-right">{t('Qolgan baza')}</th><th className="text-right">{t('Qolgan joriy')}</th><th className="text-right">{t('Qolgan farqi')}</th><th className="text-right">{t('Narxi noma‘lum (baza)')}</th>
              </tr></thead>
              <tbody>
                {kat.map((c) => (
                  <tr key={c.kat ?? '?'}>
                    <td>{c.kat ?? t('Kategoriya noma‘lum')}</td>
                    <td className="text-right tabular-nums">{pul(c.smeta_baza_malum)}</td>
                    <td className="text-right tabular-nums">{pul(c.smeta_joriy_malum)}</td>
                    <td className="text-right tabular-nums">{farq(c.smeta_joriy_malum - c.smeta_baza_malum)}</td>
                    <td className="text-right tabular-nums">{pul(c.qoldiq_baza_malum)}</td>
                    <td className="text-right tabular-nums">{pul(c.qoldiq_joriy_malum)}</td>
                    <td className="text-right tabular-nums">{farq(c.qoldiq_joriy_malum - c.qoldiq_baza_malum)}</td>
                    <td className="text-right tabular-nums">{pul(c.smeta_baza_nomalum + c.qoldiq_baza_nomalum)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </section>
      )}

      <section aria-label={t('Eng katta farqli resurslar')} className="space-y-1.5">
        <h4 className="text-[13px] font-semibold text-text">{t('Eng katta farqli resurslar')}</h4>
        {resurslar.length === 0 ? <p className="text-[12px] text-text-mute" data-testid="narx-resurs-yoq">{t('Joriy narxi ma‘lum resurs yo‘q.')}</p> : (
          <div className="fz-table-wrap">
            <table className="fz-table min-w-[980px]" data-testid="narx-resurs-jadval">
              <thead><tr>
                <th>{t('Resurs')}</th><th>{t('Birlik')}</th><th className="text-right">{t('Qolgan hajm')}</th><th className="text-right">{t('Baza narx')}</th><th className="text-right">{t('Joriy narx')}</th>
                <th className="text-right">{t('Farq')}</th><th className="text-right">{t('Farq, %')}</th><th className="text-right">{t('Qolgan ish farqi')}</th><th>{t('Manba')}</th><th>{t('Narx sanasi')}</th><th>{t('Ishonch')}</th>
              </tr></thead>
              <tbody>
                {resurslar.map((r) => (
                  <tr key={r.kalit} data-testid="narx-resurs-qator">
                    <td title={r.kod ?? undefined}>{r.nom ?? r.kod ?? t('Nomsiz resurs')}{r.kod && r.nom ? <span className="ml-1 text-text-mute">{r.kod}</span> : null}</td>
                    <td>{r.birlik ?? MALUM_EMAS}</td>
                    <td className="text-right tabular-nums">{hajm(r.qoldiq_hajm)}</td>
                    <td className="text-right tabular-nums">{pul(r.baza_narx)}{r.baza_narx_har_xil && <span title={t('Qatorlarda baza narx har xil — vaznli o‘rtacha')}> *</span>}</td>
                    <td className="text-right tabular-nums">{pul(r.joriy_narx)}</td>
                    <td className="text-right tabular-nums">{farq(r.farq)}</td>
                    <td className="text-right tabular-nums">{farqFoiz(r.farq_foiz)}</td>
                    <td className="text-right tabular-nums">{farq(r.qoldiq_farq)}</td>
                    <td>{manbaYorliq(r.manba)}</td>
                    <td>{sanaMatni(r.narx_sana)}{r.eskirgan_kun != null && <span className="ml-1 text-text-mute">({eskirganYorliq(r.eskirgan_kun)})</span>}</td>
                    <td><span className={`fz-chip ${r.taxminiy ? 'fz-chip--warn' : 'fz-chip--accent'}`}>{ishonchYorliq(r.ishonch)}</span></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {malumKesilgan && (
          <p className="text-[12px] text-text-mute" data-testid="narx-kesilgan">{t('Ro‘yxat qisqartirilgan: {a} / {b} resurs ko‘rsatilgan.', { a: kesilgan.malum_royxatda, b: kesilgan.malum_jami })}</p>
        )}
      </section>

      <section aria-label={t('Joriy narxi noma‘lum resurslar')} className="space-y-1.5" data-testid="narx-nomalum-royxat">
        <h4 className="text-[13px] font-semibold text-text">{t('Joriy narxi noma‘lum resurslar')}</h4>
        <p className="text-[12px] text-text-mute">{t('Bu resurslar baza (smeta) narxida qoladi va «joriy» deb hisoblanmaydi — narx kiriting.')}</p>
        {nomalum.length === 0 ? <p className="text-[12px] text-text-mute">{t('Narxi noma‘lum resurs yo‘q.')}</p> : (
          <div className="fz-table-wrap">
            <table className="fz-table min-w-[720px]">
              <thead><tr><th>{t('Resurs')}</th><th>{t('Birlik')}</th><th className="text-right">{t('Qolgan hajm')}</th><th className="text-right">{t('Baza narx')}</th><th className="text-right">{t('Qolgan (baza narxda)')}</th><th /></tr></thead>
              <tbody>
                {nomalum.map((r) => (
                  <tr key={r.kalit} data-testid="narx-nomalum-qator">
                    <td title={r.kod ?? undefined}>{r.nom ?? r.kod ?? t('Nomsiz resurs')}{r.kod && r.nom ? <span className="ml-1 text-text-mute">{r.kod}</span> : null}</td>
                    <td>{r.birlik ?? MALUM_EMAS}</td>
                    <td className="text-right tabular-nums">{hajm(r.qoldiq_hajm)}</td>
                    <td className="text-right tabular-nums">{pul(r.baza_narx)}</td>
                    <td className="text-right tabular-nums">{pul(r.qoldiq_baza)}</td>
                    <td className="text-right"><Link className="fz-btn fz-btn--sm" to={narxKiritishHavolasi(obyektId)} data-testid="narx-kiritish">{t('narx kiritish')}</Link></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
        {nomalumKesilgan && (
          <p className="text-[12px] text-text-mute">{t('Ro‘yxat qisqartirilgan: {a} / {b} resurs ko‘rsatilgan.', { a: kesilgan.nomalum_royxatda, b: kesilgan.nomalum_jami })}</p>
        )}
      </section>
    </>
  );
}

const foizMatn = (v: number): string => `${(Math.round(v * 10) / 10).toString().replace('.', ',')}%`;
