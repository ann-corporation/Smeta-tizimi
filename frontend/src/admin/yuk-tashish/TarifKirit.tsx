/**
 * Narx «tarif yo'q» desa — tarif shu yerda, bir qadamda kiritiladi: faqat shu yuk turining 1 t·km narxi. Mavjud tarif_saqla yo'li (versiya bilan):
 * qolgan qatorlar va qoidalar o'zgarmaydi. Yozish huquqini server aytadi (`yozish`); huquqi yo'q odamga kim kiritishi aytiladi. Raqam taklif qilinmaydi.
 */
import { useCallback, useEffect, useRef, useState } from 'react';
import { yangiOperationId } from '../../api/supabase';
import { NARX_XATO, tarifOlish, tarifSaqlash } from '../../api/t2-yuk-narx';
import { t } from '../../i18n/til';
import { yukSinfiNomi, type TarifJavob, type TarifQator, type YukSinfi } from '../../lib/yuk-tashish/tizim-narx';
import { MoneyInput } from '../../umumiy/ui/MoneyInput';
import { toast } from '../../umumiy/ui/Toast';

const xabar = (c: string) => t(NARX_XATO[c] ?? 'Xatolik yuz berdi. Qayta urining.');
/** Bitta umumiy qator (0 km dan, har qanday mashina) almashtiriladi yoki qo'shiladi; boshqa qatorlar o'z holicha. */
export function tarifgaQosh(qatorlar: readonly TarifQator[], sinf: YukSinfi, stavka: number): TarifQator[] {
  const shu = (q: TarifQator) => q.sinf === sinf && !q.mashina_sinf && q.km_dan === 0;
  return [...qatorlar.filter((q) => !shu(q)), { sinf, mashina_sinf: null, km_dan: 0, stavka_tkm: stavka, manba: 'qolda', manba_soni: null }];
}

export function TarifKirit({ kompaniyaId, sinf, onSaqlandi }: { kompaniyaId: number; sinf: YukSinfi; onSaqlandi: () => void }) {
  const [d, setD] = useState<TarifJavob | null>(null);
  const [xato, setXato] = useState<string | null>(null);
  const [stavka, setStavka] = useState('');
  const [band, setBand] = useState(false);
  const op = useRef(yangiOperationId());
  const ol = useCallback(async () => { const r = await tarifOlish(kompaniyaId); if (r.ok) { setD(r.natija); setXato(null); } else setXato(r.code); return r; }, [kompaniyaId]);
  useEffect(() => { void ol(); }, [ol]);
  useEffect(() => { setStavka(''); op.current = yangiOperationId(); }, [sinf]);
  const n = stavka.trim() === '' ? null : Number(stavka.replace(/\s/g, '').replace(',', '.'));
  const yaroqli = n != null && Number.isFinite(n) && n > 0;
  const saqla = async () => {
    if (!d || !yaroqli || band) return;
    setBand(true);
    const r = await tarifSaqlash(kompaniyaId, d.tarif?.versiya ?? 0, d.tarif?.params ?? {}, tarifgaQosh(d.tarif?.qatorlar ?? [], sinf, n), op.current);
    /* Tarifni shu orada boshqa odam o'zgartirgan: yangisi o'qiladi, yozilgan narx maydonda qoladi — yana bosiladi. */
    if (!r.ok && r.code === 'VERSION_CONFLICT') await ol();
    setBand(false); op.current = yangiOperationId();
    if (!r.ok) { toast(xabar(r.code), 'danger'); return; }
    toast(t('Tarif saqlandi. Narx qayta hisoblanmoqda.'), 'ok'); setStavka(''); onSaqlandi();
  };
  if (xato && !d) return <p className="dz-izoh m-0" role="alert">{xabar(xato)} {xato === 'NETWORK' && <button type="button" className="dz-havola" onClick={() => void ol()}>{t('Qayta urinish')}</button>}</p>;
  if (!d) return <p className="dz-izoh m-0" role="status">{t('Yuklanmoqda…')}</p>;
  if (!d.yozish) return <p className="dz-izoh m-0" role="status">{t('Tarifni ta’minotni tasdiqlaydigan xodim kiritadi: Logistika → Tariflar. Kiritilgach narx o‘zi chiqadi.')}</p>;
  return (
    <div className="flex flex-col gap-2 rounded-2xl bg-surface-2 p-3" role="group" aria-label={t('Tarif kiriting')} data-testid="tarif-kirit">
      <label className="dz-yorliq"><span>{t('Tarif kiriting: «{n}» uchun 1 t·km narxi, so‘m (QQS siz)', { n: t(yukSinfiNomi(sinf)) })}</span>
        <MoneyInput className="dz-maydon" value={stavka} onValueChange={(v) => { setStavka(v); op.current = yangiOperationId(); }} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); void saqla(); } }} /></label>
      {stavka.trim() !== '' && !yaroqli && <p className="m-0 text-[13px] text-danger" role="alert">{t('Narx 0 dan katta son bo‘lsin.')}</p>}
      <button type="button" className="dz-btn dz-btn--asosiy" disabled={band || !yaroqli} onClick={() => void saqla()}>{band ? t('Saqlanmoqda…') : t('Saqlash va hisoblash')}</button>
      <p className="dz-izoh m-0">{t('Boshqa yuk turlari va qoidalar o‘zgarmaydi. Hammasi: Logistika → Tariflar.')}</p>
    </div>
  );
}
