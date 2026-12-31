/**
 * Qabul qilingan akt foizini tuzatish akti (20270304140000). Akt o'zi o'zgarmaydi: farq alohida, sababi bilan. Bir firma yuboradi, ikkinchisi tasdiqlaydi.
 * Hisob faqat serverda: yuborishdan oldin «oldin / keyin» ko'rsatiladi, tasdiqda server o'sha raqamni qayta tekshiradi. To'lov yozilmaydi.
 */
import { useRef, useState } from 'react';
import { toast } from '../../umumiy/ui/Toast';
import { Money, sanaMatn } from '../../umumiy/ui/tizim';
import { t } from '../../i18n/til';
import { tuzatishHisobla, tuzatishJavob, tuzatishYubor, yangiOperationId, type HkAkt, type JavobIshi, type Tomon, type Tuzatish, type TuzatishHisobi, type TuzatishKorish } from './api';
import { useFoizYozadi } from './FoizTahrir';
import { xatoMatni } from './matn';

/** Bo'sh = tuzatilmaydi (null); noto'g'ri = undefined. */
export function foizOqi(m: string): number | null | undefined {
  const x = m.trim().replace(',', '.');
  if (x === '') return null;
  return /^\d+(\.\d+)?$/.test(x) && Number(x) <= 100 ? Number(x) : undefined;
}

function Farq({ e, y }: { e: TuzatishHisobi; y: TuzatishHisobi }) {
  const satr = (nom: string, ef: number | null, yf: number | null, es: number | null, ys: number | null) => (ef !== yf || es !== ys) && (
    <li>{nom}: {ef !== yf && <>{ef}% → <b>{yf}%</b> · </>}<Money value={es} /> → <b><Money value={ys} /></b></li>);
  return (
    <ul className="m-0 flex list-none flex-col gap-1 p-0" data-testid="tuzatish-farq">
      {satr(t('Ushlanma (QQS siz)'), e.ushlanma_foiz, y.ushlanma_foiz, e.ushlanma_qqs_siz, y.ushlanma_qqs_siz)}
      {satr(t('Ayirilgan avans (QQS bilan)'), e.avans_foiz, y.avans_foiz, e.avans_qqs_bilan, y.avans_qqs_bilan)}
      <li>{t('To‘lanadi (QQS bilan)')}: <Money value={e.tolanadi_qqs_bilan} /> → <b><Money value={y.tolanadi_qqs_bilan} /></b></li>
    </ul>
  );
}

function holatMatni(z: Tuzatish, meniki: boolean): string {
  switch (z.holat) {
    case 'yuborilgan': return meniki ? t('Ikkinchi tomon tasdig‘i kutilmoqda') : t('Sizning tasdig‘ingiz kutilmoqda');
    case 'qabul': return t('Tasdiqlangan');
    case 'rad': return t('Rad etilgan');
    default: return t('Eskirgan');
  }
}

export default function AktTuzatish({ kid, a, tomon, yangila }: { kid: number; a: HkAkt; tomon: Tomon; yangila: () => void }) {
  const yozadi = useFoizYozadi();
  const [f, setF] = useState<{ u: string; v: string; sabab: string } | null>(null);
  const [k, setK] = useState<TuzatishKorish | null>(null);
  const [rad, setRad] = useState<string | null>(null);
  const [band, setBand] = useState(false);
  const op = useRef<{ yuk: string; id: string } | null>(null);
  const royxat = a.tuzatishlar ?? [];
  if (a.holat !== 'qabul') return null;
  const ochiq = royxat.find((z) => z.holat === 'yuborilgan');
  // Hisobi noma'lum yoki foizi umuman yozilmagan akt tuzatilmaydi: u shartnoma foizlarida to'ldiriladi.
  const mumkin = yozadi && !ochiq && a.tolanadi_qqs_bilan != null;
  if (!royxat.length && !mumkin) return null;

  async function bajar(ish: JavobIshi, tayyor: string) {
    if (band) return;
    setBand(true);
    const r = await ish();
    setBand(false);
    if (!r.ok) { toast(xatoMatni(r), 'danger'); if (r.code === 'TUZATISH_ESKIRGAN' || r.code === 'TUZATISH_HOLAT' || r.code === 'TUZATISH_OCHIQ') yangila(); return; }
    toast(tayyor, 'ok'); setF(null); setK(null); setRad(null); yangila();
  }
  const uf = f ? foizOqi(f.u) : null, vf = f ? foizOqi(f.v) : null;
  const yuk = f && uf !== undefined && vf !== undefined && (uf !== null || vf !== null) ? { subAktId: a.id, ushlanmaFoiz: uf, avansFoiz: vf } : null;
  async function hisobla() {
    if (!yuk || band) return;
    setBand(true);
    const r = await tuzatishHisobla(kid, yuk);
    setBand(false);
    if (!r.ok) { setK(null); toast(r.code === 'OZGARISH_YOQ' ? t('Aktdagi foiz allaqachon shunday.') : xatoMatni(r), 'danger'); return; }
    setK(r.natija);
  }
  function yubor() {
    if (!yuk || !f) return;
    const kalit = JSON.stringify([yuk, f.sabab]);
    if (op.current?.yuk !== kalit) op.current = { yuk: kalit, id: yangiOperationId() }; // javob kelmay qayta bosilsa ikkinchi yozuv bo'lmaydi
    const operationId = op.current.id;
    void bajar(() => tuzatishYubor(kid, { ...yuk, sabab: f.sabab.trim(), operationId }), t('Tasdiqqa yuborildi'));
  }
  const maydon = (nom: string, kalit: 'u' | 'v', hozir: number | null | undefined) => (
    <label className="flex min-w-0 flex-col gap-1">{nom}
      <input className="min-h-[44px] w-full px-2" inputMode="decimal" value={f?.[kalit] ?? ''} disabled={hozir == null} placeholder={hozir == null ? t('shartnomada yozilmagan') : t('hozir {f}%', { f: hozir })}
        aria-invalid={f ? foizOqi(f[kalit]) === undefined : undefined} onChange={(e) => { if (f) { setF({ ...f, [kalit]: e.target.value }); setK(null); } }} />
    </label>
  );

  return (
    <div className="flex w-full flex-col gap-2 text-[12.5px]" data-testid="akt-tuzatish">
      {royxat.map((z) => {
        const meniki = z.kim_tomon === tomon;
        return (
          <div key={z.id} className="fz-note flex flex-col gap-1" data-testid={`tuzatish-${z.id}`}>
            <span><b>{t('Foizni tuzatish akti № {n}', { n: z.raqam })}</b>{z.yaratildi && <> · {sanaMatn(z.yaratildi.slice(0, 10))}</>} · {holatMatni(z, meniki)}</span>
            <span className="whitespace-pre-line">{t('Sababi')}: {z.sabab}</span>
            <Farq e={z.eski} y={z.yangi} />
            {z.holat === 'rad' && z.qaror_izoh && <span className="whitespace-pre-line text-danger">{t('Rad etish sababi')}: {z.qaror_izoh}</span>}
            {z.holat === 'yuborilgan' && yozadi && (meniki
              ? <div><button type="button" className="fz-btn fz-btn--sm min-h-[44px]" disabled={band} onClick={() => void bajar(() => tuzatishJavob(kid, { id: z.id, javob: 'bekor' }), t('Qaytarib olindi'))}>{t('Qaytarib olish')}</button></div>
              : rad == null
                ? <div className="flex flex-wrap gap-2">
                    <button type="button" className="fz-btn fz-btn--sm fz-btn--primary min-h-[44px]" disabled={band} onClick={() => void bajar(() => tuzatishJavob(kid, { id: z.id, javob: 'qabul' }), t('Tasdiqlandi'))}>{t('Tasdiqlash')}</button>
                    <button type="button" className="fz-btn fz-btn--sm min-h-[44px]" disabled={band} onClick={() => setRad('')}>{t('Rad etish')}</button>
                  </div>
                : <form className="flex flex-col gap-2" onSubmit={(e) => { e.preventDefault(); if (rad.trim().length >= 3) void bajar(() => tuzatishJavob(kid, { id: z.id, javob: 'rad', izoh: rad.trim() }), t('Rad etildi')); }}>
                    <label className="flex flex-col gap-1">{t('Rad etish sababi')}<textarea className="px-2 py-1" rows={2} maxLength={1000} value={rad} onChange={(e) => setRad(e.target.value)} /></label>
                    <div className="flex flex-wrap gap-2">
                      <button type="submit" className="fz-btn fz-btn--sm min-h-[44px]" disabled={band || rad.trim().length < 3}>{t('Rad etish')}</button>
                      <button type="button" className="fz-btn fz-btn--sm min-h-[44px]" disabled={band} onClick={() => setRad(null)}>{t('Bekor qilish')}</button>
                    </div>
                  </form>)}
          </div>
        );
      })}
      {mumkin && !f && <div><button type="button" className="fz-btn fz-btn--sm min-h-[44px]" onClick={() => setF({ u: '', v: '', sabab: '' })}>{t('Aktdagi foizni tuzatish')}</button></div>}
      {mumkin && f && (
        <form className="flex flex-col gap-2" data-testid="tuzatish-shakl" onSubmit={(e) => { e.preventDefault(); if (k) yubor(); else void hisobla(); }}>
          <p className="m-0 text-text-mute">{t('Akt o‘zi o‘zgarmaydi. Farq alohida tuzatish aktiga yoziladi va ikkinchi firma tasdiqlagach kuchga kiradi.')}</p>
          <div className="grid grid-cols-1 gap-2 sm:grid-cols-2">
            {maydon(t('To‘g‘ri ushlanma foizi, %'), 'u', a.ushlanma?.foiz)}
            {maydon(t('To‘g‘ri avans foizi, %'), 'v', a.avans_zachet?.foiz)}
          </div>
          <label className="flex flex-col gap-1">{t('Tuzatish sababi')}<textarea className="px-2 py-1" rows={2} maxLength={1000} value={f.sabab} onChange={(e) => setF({ ...f, sabab: e.target.value })} /></label>
          {(uf === undefined || vf === undefined) && <p role="alert" className="m-0 text-danger">{t('Foiz 0 dan 100 gacha bo‘lishi kerak.')}</p>}
          {k && <>
            <Farq e={k.eski} y={k.yangi} />
            {k.zachet_toliq != null && k.yangi.avans_qqs_bilan != null && k.zachet_toliq > k.yangi.avans_qqs_bilan && <p className="m-0 text-warn" data-testid="avans-yetmadi">
              {t('Yangi foiz bo‘yicha ayirma')}: <Money value={k.zachet_toliq} />. {t('Avansning bir qismi keyingi aktlarda ayirib bo‘lingan, shuning uchun faqat hozirgi qoldiq qo‘shiladi.')}</p>}
            {!!k.ortiqcha_tolangan && <p className="m-0 text-warn" data-testid="ortiqcha-tolangan">{t('Bu aktga ortiqcha to‘langan bo‘lib qoladi')}: <Money value={k.ortiqcha_tolangan} />. {t('Pul o‘zi qaytmaydi: qaytarish yoki keyingi aktda hisobga olishni o‘zingiz kelishasiz.')}</p>}
          </>}
          <div className="flex flex-wrap gap-2">
            {k ? <button type="submit" className="fz-btn fz-btn--primary min-h-[44px]" disabled={band || f.sabab.trim().length < 3}>{t('Tasdiqqa yuborish')}</button>
              : <button type="submit" className="fz-btn fz-btn--primary min-h-[44px]" disabled={band || !yuk}>{t('Hisoblab ko‘rish')}</button>}
            <button type="button" className="fz-btn min-h-[44px]" disabled={band} onClick={() => { setF(null); setK(null); }}>{t('Bekor qilish')}</button>
          </div>
        </form>
      )}
    </div>
  );
}
