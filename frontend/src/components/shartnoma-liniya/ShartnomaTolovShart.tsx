/**
 * SHARTNOMANING TO'LOV SHARTLARI — bitta shartnoma: ushlanma (retention), avans zachoti va kafolat parametrlari (kiritish),
 * server hisoblagan ushlanma/zachot/qoldiq (faqat ko'rsatish) va yakuniy qabul sanasi (hujjat asosi bilan; tuzatish sabab bilan).
 * Belgilanmagan parametr — «belgilanmagan», 0 emas. Hisob formulasi bu yerda yo'q (lib/tolov-zanjir/shart.ts, server hisobi).
 */
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Percent } from 'lucide-react';
import { t } from '../../i18n/til';
import { toast } from '../../umumiy/ui/Toast';
import { pulMatni } from '../../lib/format-yagona';
import { bugunToshkent } from '../../lib/aosr-sana';
import { KafolatOgohi } from './KafolatOgohi';
import { useAmalId } from './useAmalId';
import { shartnomaHisobiOl, tolovParamOl, tolovParamYoz, yakuniyQabulOl, yakuniyQabulYoz, type ShartNatija, type ShartYozish } from '../../api/t2-tolov-shart';
import {
  avansKatak, avansQoldiqKatak, paramFarqi, qabulXatosi, qaytarishVaqtiKatak, shaklQur, ushlanmaJamiKatak, zachetKatak,
  type AktHisob, type BazaDaraja, type HisobKatak, type HisobSabab, type ParamKalit, type ParamShakl, type QabulShakl, type QabulTarix, type ShartnomaHisob, type TolovParam, type YakuniyQabul,
} from '../../lib/tolov-zanjir/shart';

const BOSH_QABUL: QabulShakl = { sana: '', hujjat: '', sabab: '' };
const kirish = 'fz-input min-h-[44px] w-full text-[13px]';
const yorliq = 'flex min-w-0 flex-col gap-1 text-[12px] text-text-dim';
const tugma = 'fz-btn min-h-[44px]';

const SABAB: Record<HisobSabab, () => string> = {
  belgilanmagan: () => t('belgilanmagan'), akt_yoq: () => t('tasdiqlangan akt yo‘q'), baza_nomalum: () => t('noma‘lum: ba‘zi akt summasi topilmadi'),
  sana_yoq: () => t('noma‘lum: qaytarish sanasi yo‘q'), avans_yoq: () => t('avans to‘lovi yo‘q'),
  daraja_mos_emas: () => t('sub shartnomada hisoblanmaydi'), akt_summa_nomalum: () => t('noma‘lum: ba‘zi akt summasi topilmadi'),
};
const DARAJA: Record<BazaDaraja, () => string> = {
  f3_qqs: () => t('QQS bilan'), f2_ustamali: () => t('ustamali (QQS siz)'), sub_akt_qqs_siz: () => t('QQS siz'),
};
const PARAM_NOM: Record<ParamKalit, () => string> = {
  retention_foiz: () => t('Ushlanma, %'), avans_zachet_foiz: () => t('Avans zachoti, %'), kafolat_oy: () => t('Kafolat muddati, oy'), retention_baza: () => t('Ushlanma nimadan olinadi'),
};
const AKT_HOLAT: Record<NonNullable<AktHisob['ushlanma']['holat']>, () => string> = {
  nomalum: () => t('belgilanmagan'), yoq: () => t('ushlanmaydi'), baza_nomalum: () => t('akt summasi noma‘lum'), ushlanmoqda: () => t('ushlab turilibdi'), qaytarish_vaqti: () => t('qaytarish vaqti kelgan'),
};
const TARIX_AMAL: Record<QabulTarix['amal'], () => string> = { yozildi: () => t('Yozildi'), tuzatildi: () => t('Tuzatildi'), bekor: () => t('Bekor qilindi') };

function xatoMatni(r: { code?: string; error?: string } | null): string {
  const k = `${r?.code ?? ''} ${r?.error ?? ''}`;
  if (/STALE_VERSION/.test(k)) return t('Shartnoma shu orada o‘zgargan — yangilandi, qayta tekshirib saqlang.');
  if (/OPERATION_ID_BAND/.test(k)) return t('Bu so‘rov raqami boshqa amalda ishlatilgan: hech narsa saqlanmadi. Sahifani yangilab, qayta urining.');
  if (/FUNKSIYA_YOQ/.test(k)) return t('Bu qism serverda hali yoqilmagan.');
  if (/DOIRA_YOQ/.test(k)) return t('Shartnoma obyektlari sizga biriktirilmagan: yakuniy qabulni ularning hammasi ochiq xodim yuritadi.');
  if (/WRITE_ROLE_REQUIRED|PERMISSION_DENIED|42501|\b403\b/.test(k)) return t('Bu amal uchun ruxsat yo‘q.');
  if (/SANA_KELAJAKDA/.test(k)) return t('Yakuniy qabul sanasi kelajakda bo‘lishi mumkin emas.');
  if (/SANA_KERAK/.test(k)) return t('Yakuniy qabul sanasini kiriting.');
  if (/HUJJAT_KERAK/.test(k)) return t('Hujjat asosini yozing (dalolatnoma raqami va sanasi).');
  if (/SABAB_KERAK/.test(k)) return t('O‘zgartirish sababini yozing.');
  if (/SHARTNOMA_(NOT_FOUND|BEKOR)/.test(k)) return t('Shartnoma topilmadi yoki bekor qilingan.');
  return r?.error || t('Saqlab bo‘lmadi.');
}

function Maydon({ k, children }: { k: ParamKalit; children: ReactNode }) {
  return <label className={yorliq}>{PARAM_NOM[k]()}{children}</label>;
}
function Qator({ nom, izoh, katak, kalit }: { nom: string; izoh?: string; katak: HisobKatak; kalit: string }) {
  return (
    <div className="flex flex-wrap items-baseline justify-between gap-x-3 border-t border-border/40 py-1.5" data-testid={`shart-${kalit}`} data-holat={katak.qiymat == null ? katak.sabab : 'qiymat'}>
      <span>{nom}{izoh && <span className="ml-1 text-[11px] text-text-mute">({izoh})</span>}</span>
      {katak.qiymat == null ? <span className="text-text-mute">{SABAB[katak.sabab]()}</span> : <b className="tabular-nums">{pulMatni(katak.qiymat)}</b>}
    </div>
  );
}

function Hisob({ h, ogoh }: { h: ShartnomaHisob; ogoh: ReactNode }) {
  const daraja = DARAJA[h.baza]();
  return (
    <section aria-label={t('Ushlanma va avans hisobi')} data-testid="shart-hisob">
      <h5 className="m-0 mb-1 text-[12.5px] font-semibold">{t('Ushlanma va avans hisobi')} <span className="font-normal text-text-mute">({t('server hisobi')})</span></h5>
      <Qator kalit="ushlanma" nom={t('Ushlangan jami')} izoh={daraja} katak={ushlanmaJamiKatak(h)} />
      <Qator kalit="qaytarish" nom={t('Shundan qaytarish vaqti kelgan')} izoh={daraja} katak={qaytarishVaqtiKatak(h)} />
      {h.retentionFoiz !== 0 && ogoh}
      <Qator kalit="avans" nom={t('Berilgan avans')} izoh={t('QQS bilan')} katak={avansKatak(h)} />
      <Qator kalit="zachet" nom={t('Zachot qilingan avans')} izoh={t('QQS bilan')} katak={zachetKatak(h)} />
      <Qator kalit="qoldiq" nom={t('Avans qoldig‘i')} izoh={t('QQS bilan')} katak={avansQoldiqKatak(h)} />
      {h.ushlanmaNomalumAkt > 0 && h.retentionFoiz != null && <p className="m-0 mt-1 text-[11.5px] text-warn" data-testid="shart-nomalum-akt">{t('{n} ta aktda ushlanma summasi noma‘lum — jami shuning uchun ko‘rsatilmadi.', { n: h.ushlanmaNomalumAkt })}</p>}
      <p className="m-0 mt-1 text-[11.5px] text-text-mute">{t('Ushlanma haqiqatda qaytarilgani alohida yozilmaydi: bu yerda faqat qaytarish vaqti kelgani ko‘rinadi.')}</p>
      {h.aktlar.length > 0 && (
        <details className="mt-1">
          <summary className="min-h-[44px] cursor-pointer py-3 text-[12px]">{t('Aktlar bo‘yicha')} ({h.aktlar.length})</summary>
          <ul className="m-0 flex list-none flex-col gap-1 p-0">
            {h.aktlar.map((a) => (
              <li key={a.id} className="rounded border border-border/60 px-2 py-1 text-[12px]" data-testid="shart-akt">
                <b>{t('Akt')} № {a.raqam ?? a.id}</b> <span className="text-text-mute">{a.oy?.slice(0, 7) ?? '—'}</span>
                <span className="block">{t('Ushlanma')}: {a.ushlanma.summa == null ? '—' : pulMatni(a.ushlanma.summa)} · {a.ushlanma.holat ? AKT_HOLAT[a.ushlanma.holat]() : t('noma‘lum')}{a.ushlanma.qaytarishSanasi && ` · ${a.ushlanma.qaytarishSanasi}`}</span>
                {h.avansSoni > 0 && <span className="block text-text-dim">{t('Avans zachoti')}: {a.zachet.summa == null ? '—' : pulMatni(a.zachet.summa)}</span>}
                <span className="block text-text-dim">{t('Aktga bog‘langan to‘lov')}: {a.tolangan == null ? t('yozilmagan') : pulMatni(a.tolangan)}</span>
              </li>))}
          </ul>
        </details>)}
    </section>
  );
}

export function ShartnomaTolovShart({ kompaniyaId, shartnomaId, ochiq = false, onVersiya, onKafolat }: {
  kompaniyaId: number | null; shartnomaId: number; ochiq?: boolean;
  /** Saqlangach shartnoma versiyasi oshadi: atrofdagi karta shakli eski versiya bilan qolib «eskirgan» xatosiga uchramasin. */
  onVersiya?: (eski: number, yangi: number) => void;
  /** Ogohlantirishdagi «Nuqsonlarni ochish»: kafolat bo'limi shu sahifada bo'lsa o'sha ochiladi. */
  onKafolat?: () => void;
}) {
  const [ochildi, setOchildi] = useState(ochiq);
  const [param, setParam] = useState<ShartNatija<TolovParam> | null>(null);
  const [hisob, setHisob] = useState<ShartNatija<ShartnomaHisob | null> | null>(null);
  const [qabul, setQabul] = useState<ShartNatija<YakuniyQabul> | null>(null);
  const [f, setF] = useState<ParamShakl | null>(null);
  const [q, setQ] = useState<QabulShakl>(BOSH_QABUL);
  const [tuzat, setTuzat] = useState(false);
  const [band, setBand] = useState(false);
  const navbat = useRef(0);
  const op = useAmalId();

  const yukla = useCallback(async () => {
    if (!kompaniyaId) return;
    const men = ++navbat.current;
    const joriy = () => navbat.current === men;
    await Promise.all([
      tolovParamOl(kompaniyaId, shartnomaId).then((r) => { if (joriy()) { setParam(r); setF(r.ok ? shaklQur(r.data) : null); } }),
      shartnomaHisobiOl(kompaniyaId, shartnomaId).then((r) => { if (joriy()) setHisob(r); }),
      yakuniyQabulOl(kompaniyaId, shartnomaId).then((r) => { if (joriy()) setQabul(r); }),
    ]);
  }, [kompaniyaId, shartnomaId]);
  useEffect(() => {
    if (!ochildi) return undefined;
    setParam(null); setHisob(null); setQabul(null); setF(null); setQ(BOSH_QABUL); setTuzat(false);
    void yukla();
    return () => { navbat.current += 1; };
  }, [ochildi, yukla]);

  const yubor = async (eski: number, ish: ShartYozish, matn: string) => {
    setBand(true);
    const r = await ish();
    setBand(false);
    if (!r.ok) { toast(xatoMatni(r), 'danger'); if (r.code === 'STALE_VERSION') void yukla(); return false; }
    toast(matn, 'ok');
    if (typeof r.versiya === 'number' && r.versiya !== eski) onVersiya?.(eski, r.versiya);
    void yukla();
    return true;
  };

  const farq = param?.ok && f ? paramFarqi(param.data, f) : null;
  const saqlaParam = async () => {
    if (!kompaniyaId || !param?.ok || !farq || band) return;
    if (!farq.ok) { toast(t('{nom}: qiymat noto‘g‘ri', { nom: PARAM_NOM[farq.kalit]() }), 'danger'); return; }
    const yuk = { shartnomaId, versiya: param.data.versiya, param: farq.param };
    await yubor(yuk.versiya, () => tolovParamYoz({ kompaniyaId, ...yuk, operationId: op(yuk) }), t('To‘lov shartlari saqlandi'));
  };
  const joriySana = qabul?.ok ? qabul.data.sana : null;
  const saqlaQabul = async (bekor = false) => {
    if (!kompaniyaId || !qabul?.ok || band) return;
    const x = qabulXatosi(q, joriySana, bugunToshkent(), bekor);
    if (x) { toast(xatoMatni({ code: x }), 'danger'); return; }
    const yuk = { shartnomaId, versiya: qabul.data.versiya, sana: bekor ? null : q.sana, hujjatRef: bekor ? null : q.hujjat.trim(), sabab: joriySana != null ? q.sabab.trim() : null };
    let ogoh = false;
    const ok = await yubor(yuk.versiya, async () => { const r = await yakuniyQabulYoz({ kompaniyaId, ...yuk, operationId: op(yuk) }); ogoh = r.ogohlantirish === 'SHARTNOMA_SANASIDAN_OLDIN'; return r; },
      bekor ? t('Yakuniy qabul sanasi bekor qilindi') : t('Yakuniy qabul sanasi saqlandi'));
    if (!ok) return;
    if (ogoh) toast(t('Diqqat: yakuniy qabul sanasi shartnoma sanasidan oldin. Sanani tekshiring.'), 'warn');
    setQ(BOSH_QABUL); setTuzat(false);
  };

  const raqam = (k: Exclude<ParamKalit, 'retention_baza'>) => (
    <Maydon k={k}><input className={kirish} inputMode={k === 'kafolat_oy' ? 'numeric' : 'decimal'} value={f![k]} placeholder={t('belgilanmagan')} aria-invalid={farq?.ok === false && farq.kalit === k}
      onChange={(e) => setF({ ...f!, [k]: e.target.value })} /></Maydon>);
  const ozgardi = !!farq && (!farq.ok || Object.keys(farq.param).length > 0);
  const yopiqObyekt = qabul?.ok ? qabul.data.yopiqObyektSoni : 0;
  const shaklOchiq = qabul?.ok && yopiqObyekt === 0 && (joriySana == null || tuzat);

  return (
    <details open={ochildi} onToggle={(e) => setOchildi((e.currentTarget as HTMLDetailsElement).open)} className="fz-panel text-[12.5px]" data-testid="shartnoma-tolov-shart">
      <summary className="min-h-[44px] cursor-pointer py-2 text-[13px] font-semibold"><Percent size={14} className="mr-1.5 inline text-text-mute" aria-hidden />{t('Ushlanma, avans zachoti va yakuniy qabul')}</summary>
      {ochildi && (
        <div className="grid gap-3 lg:grid-cols-3">
          <section aria-label={t('Shartnoma shartlari')}>
            <h5 className="m-0 mb-1 text-[12.5px] font-semibold">{t('Shartnoma shartlari')}</h5>
            {!param && <div className="skel h-24 rounded-md" aria-busy="true" />}
            {param && !param.ok && <p role="alert" className="m-0 text-danger">{t('Shartnoma shartlari o‘qilmadi')}: {xatoMatni(param)}</p>}
            {param?.ok && f && (
              <div className="flex flex-col gap-2">
                <div className="grid grid-cols-2 gap-2">{raqam('retention_foiz')}{raqam('avans_zachet_foiz')}{raqam('kafolat_oy')}
                  <Maydon k="retention_baza">
                    <select className={kirish} value={f.retention_baza} onChange={(e) => setF({ ...f, retention_baza: e.target.value })}>
                      <option value="">{t('Standart (tanlanmagan)')}</option>
                      <option value="f3_qqs">{t('F-3 summasi (QQS bilan)')}</option>
                      <option value="f2_ustamali">{t('F-2 ustamali (QQS siz)')}</option>
                    </select></Maydon>
                </div>
                <p className="m-0 text-[11.5px] text-text-mute">{t('Bo‘sh maydon — belgilanmagan. 0 — shartnomada ushlanma yoki zachot yo‘qligi aniq bo‘lsa yoziladi.')}</p>
                <button type="button" className={`${tugma} fz-btn--primary`} disabled={band || !ozgardi} onClick={() => void saqlaParam()}>{t('Shartlarni saqlash')}</button>
              </div>)}
          </section>

          {!hisob && <div className="skel h-24 rounded-md" aria-busy="true" />}
          {hisob?.ok === false && <p className="m-0 text-text-mute" data-testid="shart-hisob-yoq">{t('Hisob ko‘rsatilmadi')}: {xatoMatni(hisob)}</p>}
          {hisob?.ok && hisob.data == null && <p className="m-0 text-text-mute" data-testid="shart-hisob-yoq">{t('Bu shartnoma to‘lov zanjirida yo‘q (faol emas yoki to‘lov yo‘nalishi belgilanmagan).')}</p>}
          {hisob?.ok && hisob.data != null && <Hisob h={hisob.data} ogoh={<KafolatOgohi kompaniyaId={kompaniyaId} shartnomaId={shartnomaId} onOch={onKafolat} />} />}

          <section aria-label={t('Yakuniy qabul')} data-testid="shart-qabul">
            <h5 className="m-0 mb-1 text-[12.5px] font-semibold">{t('Yakuniy qabul')}</h5>
            {!qabul && <div className="skel h-24 rounded-md" aria-busy="true" />}
            {qabul && !qabul.ok && <p className="m-0 text-text-mute" data-testid="shart-qabul-yoq">
              {qabul.code !== 'DOIRA_YOQ' && <>{t('Yakuniy qabul sanasi')}: <b>{param?.ok && param.data.yakuniy_qabul_sana ? param.data.yakuniy_qabul_sana : t('belgilanmagan')}</b><br /></>}{xatoMatni(qabul)}</p>}
            {qabul?.ok && (
              <div className="flex flex-col gap-2">
                <div>
                  <div>{t('Yakuniy qabul sanasi')}: <b data-testid="qabul-sana">{qabul.data.sana ?? t('belgilanmagan')}</b></div>
                  {qabul.data.sana && <div>{t('Hujjat asosi')}: {qabul.data.hujjatRef ?? t('yozilmagan')}</div>}
                  <div>{t('Kafolat tugashi')}: <b data-testid="qabul-kafolat">{qabul.data.kafolatTugash ?? (qabul.data.sana == null ? t('noma‘lum: qabul sanasi yo‘q') : t('noma‘lum: kafolat muddati belgilanmagan'))}</b>
                    {qabul.data.kafolatTugagan != null && <span className="text-text-mute"> · {qabul.data.kafolatTugagan ? t('tugagan') : t('davom etmoqda')}</span>}</div>
                  {qabul.data.sana == null && qabul.data.obyektSanalari.map((o) => <div key={o.obyektId} className="text-text-mute">{t('Obyekt bo‘yicha qabul sanasi')}: {o.nom} — {o.sana}</div>)}
                </div>
                {yopiqObyekt > 0 && <p className="m-0 text-text-mute" data-testid="qabul-yopiq-obyekt">{t('Shartnomaning {n} ta obyekti sizga biriktirilmagan: sanani hamma obyektlari ochiq xodim yozadi.', { n: yopiqObyekt })}</p>}
                {joriySana != null && !tuzat && yopiqObyekt === 0 && <button type="button" className={tugma} onClick={() => { setTuzat(true); setQ({ sana: joriySana, hujjat: qabul.data.hujjatRef ?? '', sabab: '' }); }}>{t('Sanani tuzatish')}</button>}
                {shaklOchiq && (
                  <>
                    <label className={yorliq}>{t('Yakuniy qabul sanasi')}<input type="date" className={kirish} max={bugunToshkent()} value={q.sana} onChange={(e) => setQ({ ...q, sana: e.target.value })} /></label>
                    <label className={yorliq}>{t('Hujjat asosi (dalolatnoma raqami va sanasi)')}<input className={kirish} maxLength={300} value={q.hujjat} onChange={(e) => setQ({ ...q, hujjat: e.target.value })} /></label>
                    {joriySana != null && <label className={yorliq}>{t('O‘zgartirish sababi')}<input className={kirish} maxLength={500} value={q.sabab} onChange={(e) => setQ({ ...q, sabab: e.target.value })} /></label>}
                    <div className="flex flex-wrap gap-2">
                      <button type="button" className={`${tugma} fz-btn--primary`} disabled={band} onClick={() => void saqlaQabul()}>{t('Qabul sanasini saqlash')}</button>
                      {joriySana != null && <button type="button" className={tugma} disabled={band} onClick={() => void saqlaQabul(true)}>{t('Sanani olib tashlash')}</button>}
                      {joriySana != null && <button type="button" className={tugma} disabled={band} onClick={() => { setTuzat(false); setQ(BOSH_QABUL); }}>{t('Yopish')}</button>}
                    </div>
                  </>)}
                {qabul.data.tarix.length > 0 && (
                  <details>
                    <summary className="min-h-[44px] cursor-pointer py-3 text-[12px]">{t('Tarix')} ({qabul.data.tarix.length})</summary>
                    <ul className="m-0 flex list-none flex-col gap-1 p-0 text-[12px]">{qabul.data.tarix.map((x) => (
                      <li key={x.id} data-testid="qabul-tarix">{x.yaratildi} · {TARIX_AMAL[x.amal]()}: {x.oldingiSana && `${x.oldingiSana} → `}{x.sana ?? '—'}{x.hujjatRef && ` · ${x.hujjatRef}`}{x.sabab && ` · ${x.sabab}`}{x.kim && ` · ${x.kim}`}</li>))}</ul>
                  </details>)}
              </div>)}
          </section>
        </div>)}
    </details>
  );
}
