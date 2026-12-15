/**
 * Superadmin pulti (egasi 05.12): tizimning real holati, kirim, chiqim, sof foyda, AI va disk — bitta ekranda.
 * Yangi API yo'q: mavjud manbalar yig'iladi — /api/boshqaruv (umumiy, tolovlar, token_saga), AI markazi (markazOl),
 * /api/system-control (xatolar, fon ishlari), DbHajmPanel (/api/db-hajm). Har manba alohida yuklanadi: biri
 * o'qilmasa, o'sha blok «noma'lum» deb ko'rinadi, qolganlari ishlayveradi. Noma'lum — NULL, 0 emas.
 */
import { useState, type ReactNode } from 'react';
import { t } from '../../../i18n/til';
import type { BKompaniya } from '../../../api/t2-boshqaruv';
import { DbHajmPanel } from '../DbHajmPanel';
import { hujjatDaromad, kirimHisobla, oyKaliti, qatorSom, sofHisobla, tavsiyalar, xarajatQatorlari } from './pult-hisob';
import { HujjatDaromadBolimi } from './HujjatDaromadBolimi';
import { DiskBolimi } from './DiskBolimi';
import { ManbaBolimi } from './ManbaBolimi';
import { XarajatShakli, type XarajatBoshlangich } from './XarajatShakli';
import { usePultManbalar } from './usePultManbalar';

const son = (x: number | null | undefined) => (x == null ? null : Number(x).toLocaleString('ru-RU', { maximumFractionDigits: 2 }));
const som = (x: number | null | undefined) => (x == null ? null : `${son(x)} ${t('so‘m')}`);
const usdM = (x: number | null | undefined) => (x == null ? null : `$${Number(x).toLocaleString('en-US', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`);

/** Noma'lum qiymat — aniq yozuv bilan (0 emas). */
function Q({ v, sabab }: { v: ReactNode | null; sabab?: string | null }) {
  if (v != null) return <>{v}</>;
  return <span className="text-text-mute" title={sabab ?? undefined}>{t('noma’lum')}</span>;
}

function Karta({ sarlavha, qiymat, izoh, rang, testId }: { sarlavha: string; qiymat: ReactNode; izoh?: ReactNode; rang?: string; testId?: string }) {
  return (
    <div className="fz-panel" data-testid={testId}>
      <div className="fz-panel__h">{sarlavha}</div>
      <div className={`text-2xl font-semibold tabular-nums ${rang ?? 'text-text'}`}>{qiymat}</div>
      {izoh && <div className="text-[12px] text-text-dim">{izoh}</div>}
    </div>
  );
}

function Bolim({ sarlavha, children, label }: { sarlavha: string; children: ReactNode; label?: string }) {
  return (
    <section className="space-y-2" aria-label={label ?? sarlavha}>
      <h2 className="text-[14px] font-semibold text-text">{sarlavha}</h2>
      {children}
    </section>
  );
}

export function PultBolimi({ kompaniyalar, kompaniyaId }: { kompaniyalar: BKompaniya[] | null; kompaniyaId: number | null }) {
  const { umumiy, tolov, saga, ai, tizim, xarajat: qolda, disk, manba, hujjat, kurs, vaqt, yukla } = usePultManbalar(kompaniyaId);
  const hd = hujjatDaromad(hujjat.d?.qatorlar ?? null, oyKaliti(), hujjat.d?.token_som ?? null);
  const [shakl, setShakl] = useState<XarajatBoshlangich | null>(null);

  const oy = oyKaliti();
  const kirim = kirimHisobla(tolov.d, oy);
  const aiTannarx = ai.d ? Number(ai.d.oy_sarfi_usd) : null;
  const xarajat = xarajatQatorlari(aiTannarx, qolda.d?.qatorlar ?? null, oy);
  const sof = sofHisobla(kirim ? kirim.oySom : null, xarajat, kurs.d);

  const ochiqXato = tizim.d ? tizim.d.incidents.filter((i) => i.status !== 'resolved') : null;
  const jiddiy = ochiqXato ? ochiqXato.filter((i) => i.severity === 'error' || i.severity === 'critical').length : null;
  const ishlar = tizim.d?.jobs ?? null;
  const navbat = ishlar ? ishlar.filter((j) => j.status === 'queued' || j.status === 'running').length : null;
  const yiqilgan = ishlar ? ishlar.filter((j) => j.status === 'failed').length : null;
  const sagaSoni = saga.d ? saga.d.kutilmoqda.length : null;

  const sofRang = sof.sofSom == null ? 'text-text' : sof.sofSom >= 0 ? 'text-ok' : 'text-danger';
  const aiKomp = ai.d ? [...ai.d.kompaniyalar].sort((a, b) => b.narx_usd - a.narx_usd).slice(0, 10) : [];
  const aiLimit = ai.d?.limit_usd ?? null;
  const tv = tavsiyalar({
    qolda: qolda.d?.qatorlar ?? null, oy, oldingiOy: oyKaliti(new Date(), -1), usdKurs: kurs.d, sof,
    kutilmoqdaTolov: kirim?.kutilmoqda ?? null, saga: sagaSoni, ai: ai.d, jiddiyXato: jiddiy,
    hujjat: hd, disk: disk.d?.qatorlar ?? null,
  });

  return (
    <div className="space-y-5" data-testid="superadmin-pult">
      <div className="flex flex-wrap items-center gap-2 text-[12px] text-text-mute">
        <span>{t('Oy: {o}', { o: oy })}</span>
        {vaqt && <span>· {t('yangilandi {v}', { v: vaqt.toLocaleTimeString('ru-RU') })}</span>}
        <button type="button" className="fz-btn fz-btn--sm" onClick={() => void yukla()}>{t('Yangilash')}</button>
      </div>

      {/* ── Tavsiyalar: raqamlardan «nima o'zgardi va nega» (qoidaga asoslangan) ── */}
      {tv.length > 0 && (
        <section className="karta space-y-1 p-3" aria-label={t('Tavsiyalar')} data-testid="pult-tavsiya">
          <h2 className="text-[14px] font-semibold text-text">{t('Tavsiyalar')}</h2>
          <ul className="space-y-1 text-[12.5px]">
            {tv.map((x, i) => (
              <li key={i} className={x.daraja === 'xavf' ? 'text-danger' : x.daraja === 'ogoh' ? 'text-warn' : 'text-text-dim'}>• {t(x.matn, x.p)}</li>
            ))}
          </ul>
        </section>
      )}

      {/* ── Pul: kirim, chiqim, sof ── */}
      <Bolim sarlavha={t('Pul — shu oy')}>
        <div className="grid gap-3 sm:grid-cols-3">
          <Karta testId="pult-kirim" sarlavha={t('Kirim (tasdiqlangan to‘lovlar)')} qiymat={<Q v={som(kirim?.oySom)} sabab={tolov.xato} />}
            izoh={kirim ? t('{n} token sotildi · kutilayotgan to‘lov: {k} · jami tarix: {j}', { n: son(kirim.oyToken) ?? '0', k: kirim.kutilmoqda, j: som(kirim.jamiSom) ?? '' }) : tolov.xato} />
          <Karta testId="pult-chiqim" sarlavha={t('Chiqim (xarajatlar)')} qiymat={<Q v={som(sof.chiqimSom)} />}
            izoh={sof.nomalum.length
              ? t('ma’lum qismi: {m} ({u}) · noma’lum: {n}', { m: som(sof.malumChiqimSom) ?? t('kurs noma’lum'), u: usdM(sof.malumUsd) ?? '', n: sof.nomalum.length })
              : usdM(sof.malumUsd)} />
          <Karta testId="pult-sof" sarlavha={t('Sof foyda / zarar')} rang={sofRang} qiymat={<Q v={som(sof.sofSom)} />}
            izoh={sof.sofSom == null && sof.malumSofSom != null ? t('faqat ma’lum xarajatlar bo‘yicha: {s}', { s: som(sof.malumSofSom) ?? '' }) : undefined} />
        </div>
      </Bolim>

      {/* ── Hujjat daromadi — asosiy daromad ── */}
      <Bolim sarlavha={t('Hujjat daromadi — tur, kompaniya va oy bo‘yicha')}>
        <HujjatDaromadBolimi h={hd} xato={hujjat.xato} umumiy={umumiy.d} somM={som} />
      </Bolim>

      {/* ── Tizim holati ── */}
      <Bolim sarlavha={t('Tizim holati')}>
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-4">
          <Karta testId="pult-xatolar" sarlavha={t('Ochiq xatolar')} rang={jiddiy ? 'text-danger' : undefined} qiymat={<Q v={son(ochiqXato?.length)} sabab={tizim.xato} />}
            izoh={ochiqXato ? t('jiddiy: {j}', { j: jiddiy ?? 0 }) : tizim.xato} />
          <Karta testId="pult-navbat" sarlavha={t('Fon ishlari navbati')} rang={yiqilgan ? 'text-warn' : undefined} qiymat={<Q v={son(navbat)} sabab={tizim.xato} />}
            izoh={ishlar ? t('yiqilgan: {y}', { y: yiqilgan ?? 0 }) : tizim.xato} />
          <Karta testId="pult-saga" sarlavha={t('Token qaytarish kutilmoqda')} rang={sagaSoni ? 'text-warn' : undefined} qiymat={<Q v={son(sagaSoni)} sabab={saga.xato} />}
            izoh={t('natijasi 30 daqiqadan beri kelmagan sarflar')} />
          <Karta testId="pult-ai-limit" sarlavha={t('AI oylik limiti')} qiymat={<Q v={aiLimit == null ? null : `${usdM(aiTannarx)} / ${usdM(aiLimit)}`} sabab={ai.xato ?? t('limit belgilanmagan')} />}
            izoh={ai.d?.openrouter_balans?.qoldiq_usd != null ? t('OpenRouter qoldig‘i: {q}', { q: usdM(ai.d.openrouter_balans.qoldiq_usd) ?? '' }) : undefined} />
        </div>
        <DbHajmPanel />
        {ochiqXato && ochiqXato.length > 0 && (
          <details className="karta p-3 text-[12px]">
            <summary className="cursor-pointer text-text-dim">{t('Ochiq xatolar ro‘yxati')}</summary>
            <ul className="mt-1 space-y-0.5">
              {ochiqXato.slice(0, 20).map((i) => (
                <li key={i.id} className="flex gap-2"><span className={i.severity === 'critical' || i.severity === 'error' ? 'text-danger' : 'text-warn'}>{i.severity}</span><span className="text-text-dim">{i.module}</span><span className="truncate text-text">{i.message}</span><span className="ml-auto tabular-nums text-text-mute">×{i.count}</span></li>
              ))}
            </ul>
          </details>
        )}
      </Bolim>

      {/* ── Kirim kompaniyalar bo'yicha ── */}
      <Bolim sarlavha={t('Kirim — kompaniyalar bo‘yicha')}>
        <div className="fz-table-wrap">
          <table className="fz-table" aria-label={t('Kirim — kompaniyalar bo‘yicha')}>
            <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className="p-2">{t('Kompaniya')}</th><th className="p-2 text-right">{t('To‘lov (shu oy)')}</th><th className="p-2 text-right">{t('Token balans')}</th><th className="p-2 text-right">{t('Sarf 30 kun')}</th></tr></thead>
            <tbody>
              {(kompaniyalar ?? []).map((k) => {
                const tl = kirim?.kompaniyalar.find((x) => x.kompaniya_id === k.id);
                return (
                  <tr key={k.id} className="border-t border-border/60">
                    <td className="p-2 text-text">{k.nom}</td>
                    <td className="p-2 text-right tabular-nums">{kirim ? (som(tl?.som ?? 0)) : <Q v={null} sabab={tolov.xato} />}</td>
                    <td className="p-2 text-right tabular-nums">{son(k.balans)}</td>
                    <td className="p-2 text-right tabular-nums text-text-dim">{son(k.sarf_30)}</td>
                  </tr>
                );
              })}
            </tbody>
          </table>
          <p className="p-2 text-[11px] text-text-mute">
            {t('Sotilgan token (jami): {n}', { n: son(umumiy.d?.token.sotilgan) ?? t('noma’lum') })}
          </p>
        </div>
      </Bolim>

      {/* ── Chiqim tafsiloti ── */}
      <Bolim sarlavha={t('Chiqim — manbalar bo‘yicha (shu oy)')}>
        {shakl && <XarajatShakli key={JSON.stringify(shakl)} boshlangich={shakl} yopil={() => setShakl(null)} saqlandi={() => { setShakl(null); void yukla(); }} />}
        <div className="fz-table-wrap">
          <table className="fz-table" aria-label={t('Chiqim — manbalar bo‘yicha')}>
            <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className="p-2">{t('Manba')}</th><th className="p-2 text-right">{t('Summa')}</th><th className="p-2 text-right">{t('So‘m')}</th><th className="p-2">{t('Izoh')}</th><th className="p-2" /></tr></thead>
            <tbody>
              {xarajat.map((x) => (
                <tr key={x.kalit} className="border-t border-border/60" data-testid={`xarajat-${x.kalit}`}>
                  <td className="p-2 text-text">{t(x.nom)}{x.qolda && <span className="ml-1 text-[11px] text-text-mute">· {t('qo‘lda')}</span>}</td>
                  <td className="p-2 text-right tabular-nums"><Q v={x.summa == null ? null : x.valyuta === 'USD' ? usdM(x.summa) : som(x.summa)} /></td>
                  <td className="p-2 text-right tabular-nums"><Q v={som(qatorSom(x, kurs.d))} /></td>
                  <td className="p-2 text-[12px] text-text-mute">{x.qolda ? x.izoh : t(x.izoh)}</td>
                  <td className="p-2 text-right">
                    {x.manba !== 'ai_provayder' || x.qolda ? (
                      <button type="button" className="fz-btn fz-btn--sm" onClick={() => setShakl({ oy, manba: x.manba, nom: x.nom, summa: x.qolda ? x.summa : null, valyuta: x.valyuta, izoh: x.qolda ? x.izoh : null })}>
                        {x.qolda ? t('Tahrir') : t('Kiritish')}
                      </button>
                    ) : null}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
          <div className="flex flex-wrap items-center gap-2 p-2">
            <button type="button" className="fz-btn fz-btn--sm" onClick={() => setShakl({ oy, manba: 'boshqa', nom: '' })}>{t('+ Xarajat qo‘shish')}</button>
            {qolda.xato && <span className="text-[11px] text-warn" role="status">{t('Xarajat jadvali o‘qilmadi ({x}) — kiritilmaganlar noma’lum.', { x: qolda.xato })}</span>}
          </div>
          <p className="p-2 text-[11px] text-text-mute">
            {t('Kiritilmagan xarajat «noma’lum» — sof foyda ham noma’lum deb ko‘rsatiladi. Bir xil oy, manba va nom qayta saqlansa — yozuv yangilanadi.')}
            {kurs.d != null ? ` ${t('Kurs: 1$ = {k} so‘m', { k: son(kurs.d) ?? '' })}` : ` ${t('Dollar kursi: noma’lum')}${kurs.xato ? ` (${kurs.xato})` : ''}`}
          </p>
        </div>
      </Bolim>

      {/* ── AI sarfi ── */}
      <Bolim sarlavha={t('AI sarfi — shu oy')}>
        {ai.d ? (
          <>
            <div className="grid gap-3 sm:grid-cols-3">
              <Karta sarlavha={t('Tannarx (provayderga)')} qiymat={usdM(ai.d.oy_sarfi_usd)} />
              <Karta sarlavha={t('Kompaniyalarga hisoblangan')} qiymat={usdM(ai.d.mijoz_oy_usd)} />
              <Karta sarlavha={t('AI foydasi')} rang={ai.d.foyda_oy_usd >= 0 ? 'text-ok' : 'text-danger'} qiymat={usdM(ai.d.foyda_oy_usd)} izoh={t('ustama: {u}%', { u: ai.d.ustama_foiz })} />
            </div>
            {aiKomp.length > 0 && (
              <div className="fz-table-wrap">
                <table className="fz-table" aria-label={t('AI sarfi kompaniyalar bo‘yicha')}>
                  <thead><tr className="text-left text-[11px] uppercase text-text-mute"><th className="p-2">{t('Kompaniya')}</th><th className="p-2 text-right">{t('Chaqiruv')}</th><th className="p-2 text-right">{t('Tannarx')}</th><th className="p-2 text-right">{t('Hisoblangan')}</th><th className="p-2 text-right">{t('Token')}</th></tr></thead>
                  <tbody>{aiKomp.map((k) => (
                    <tr key={k.kompaniya_id ?? 'platforma'} className="border-t border-border/60">
                      <td className="p-2 text-text">{k.nom ?? t('Platforma')}</td>
                      <td className="p-2 text-right tabular-nums">{son(k.chaqiruv)}</td>
                      <td className="p-2 text-right tabular-nums">{usdM(k.narx_usd)}</td>
                      <td className="p-2 text-right tabular-nums">{usdM(k.mijoz_usd)}</td>
                      <td className="p-2 text-right tabular-nums">{son(k.token)}</td>
                    </tr>
                  ))}</tbody>
                </table>
              </div>
            )}
          </>
        ) : <p className="karta p-3 text-[12px] text-text-dim"><Q v={null} /> {ai.xato ? `— ${ai.xato}` : ''}</p>}
      </Bolim>

      {/* ── Yangi foydalanuvchilar manbasi ── */}
      <Bolim sarlavha={t('Yangi foydalanuvchilar — manba')}>
        <ManbaBolimi d={manba.d} xato={manba.xato} />
      </Bolim>

      {/* ── Disk ── */}
      <Bolim sarlavha={t('Disk sarfi — kompaniyalar bo‘yicha')}>
        <DiskBolimi d={disk.d} xato={disk.xato} />
      </Bolim>
    </div>
  );
}
