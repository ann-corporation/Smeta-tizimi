import { useMemo, useRef } from 'react';
import { yangiOperationId } from '../../api/supabase';

/** operation_id mazmunga bog'langan: xatodan keyin xuddi shu yozuv qayta yuborilsa id bir xil (ikki marta yozilmaydi), o'zgarsa — yangi. Muvaffaqiyatdan keyin `tozala()`. */
export function useAmalId(): ((yuk: unknown) => string) & { tozala: () => void } {
  const o = useRef<{ kalit: string; id: string } | null>(null);
  return useMemo(() => Object.assign(
    (yuk: unknown): string => { const kalit = JSON.stringify(yuk); if (o.current?.kalit !== kalit) o.current = { kalit, id: yangiOperationId() }; return o.current.id; },
    { tozala: () => { o.current = null; } }), []);
}
