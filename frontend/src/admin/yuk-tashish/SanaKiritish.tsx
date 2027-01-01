/**
 * O'zi saqlanadigan sana maydoni. Klaviaturada yil yozilayotganda brauzer «0002-05-01» kabi oraliq qiymat beradi: shuning uchun har o'zgarishda emas,
 * yozib bo'lingach (maydondan chiqish, Enter yoki «Saqlash») va sana haqiqiy bo'lsagina saqlanadi. Yozish paytida maydon hech qachon o'chirilmaydi.
 */
import { useEffect, useId, useRef, useState, type ReactNode } from 'react';
import { t } from '../../i18n/til';
import { sanaYaroqli, type SanaSaqla } from '../../lib/yuk-tashish/sana-tekshir';

export function SanaKiritish({ nom, yorliq, qiymat, onSaqla, izoh }: { nom: string; /** Ekran o'quvchi uchun to'liq nom. */ yorliq?: string; qiymat: string | null; /** false — saqlanmadi. */ onSaqla: SanaSaqla; izoh?: ReactNode }) {
  const id = useId();
  const maydon = useRef<HTMLInputElement>(null);
  const [matn, setMatn] = useState(qiymat ?? '');
  const [xato, setXato] = useState(false);
  const saqlangan = useRef(qiymat ?? '');
  useEffect(() => { saqlangan.current = qiymat ?? ''; setMatn(qiymat ?? ''); setXato(false); }, [qiymat]);
  const yakunla = () => {
    const el = maydon.current;
    if (!el) return;
    const v = el.value;
    /* Bo'sh qiymat ikki xil: odam tozalagan yoki sana chala yozilgan (badInput) — chalasi saqlangan sanani o'chirmaydi. */
    if (el.validity?.badInput || (v !== '' && !sanaYaroqli(v))) { setXato(true); return; }
    setXato(false);
    if (v === saqlangan.current) return;
    const oldingi = saqlangan.current;
    saqlangan.current = v;
    void Promise.resolve(onSaqla(v || null)).then((ok) => { if (!ok) saqlangan.current = oldingi; });
  };
  return (
    <div className="dz-yorliq">
      <label htmlFor={id}>{nom}</label>
      <span className="flex gap-2">
        <input ref={maydon} id={id} type="date" className="dz-maydon min-w-0 flex-1" aria-label={yorliq ?? nom} min="2000-01-01" max="2100-12-31" aria-invalid={xato} aria-describedby={xato ? `${id}-xato` : undefined}
          value={matn} onChange={(e) => { setMatn(e.target.value); setXato(false); }} onBlur={yakunla} onKeyDown={(e) => { if (e.key === 'Enter') { e.preventDefault(); yakunla(); } }} />
        {matn !== (qiymat ?? '') && <button type="button" className="dz-btn dz-btn--kichik shrink-0" onClick={yakunla}>{t('Saqlash')}</button>}
      </span>
      {xato ? <span id={`${id}-xato`} role="alert" className="text-[13px] text-danger">{t('Sana noto‘g‘ri yoki to‘liq emas. Saqlanmadi: kun, oy va 4 xonali yilni yozing.')}</span> : izoh}
    </div>
  );
}
