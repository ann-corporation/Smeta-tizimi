import { useRef, useState } from 'react';
import { yangiOperationId } from '../../api/supabase';
import { mexanikXato } from '../../lib/texnika/mexanik';
import { t } from '../../i18n/til';

/** Ro'yxat eskirganini bildiradigan kodlar: xato bilan birga ro'yxat qayta o'qiladi. */
const ESKIRGAN = new Set(['HOLAT_OZGARMADI', 'VERSION_CONFLICT', 'HOLAT_NOTOGRI', 'VARAQ_OCHIQ']);
type Natija = { ok: true } | { ok: false; code?: string };

/** Saqlash: oyna uchun bitta operation_id (qayta bosish ikkinchi yozuv qilmaydi), takror bosish himoyasi, tushunarli xato. */
export function useSaqla(yangila: () => void) {
  const op = useRef(yangiOperationId());
  const band = useRef(false);
  const [yuradi, setYuradi] = useState(false);
  const [xato, setXato] = useState('');
  const bajar = async (f: (operationId: string) => Promise<Natija>): Promise<boolean> => {
    if (band.current) return false;
    band.current = true; setYuradi(true); setXato('');
    const r: Natija = await f(op.current).catch(() => ({ ok: false, code: 'TARMOQ' }));
    band.current = false; setYuradi(false);
    if (r.ok) return true;
    setXato(t(mexanikXato(r.code)));
    if (ESKIRGAN.has(r.code ?? '')) yangila();
    return false;
  };
  return { band: yuradi, xato, setXato, bajar };
}
