import { useId, type ReactNode } from 'react';

/** Rasmli tanlov: katta tugmalar, bittasi tanlanadi. `ixtiyoriy` — tanlanganini qayta bosish bekor qiladi. */
export function RasmTanlov<K extends string>({ yorliq, qiymat, variantlar, onTanla, ixtiyoriy = false }: {
  yorliq: string; qiymat: string; variantlar: ReadonlyArray<{ kod: K; nom: string; rasm: ReactNode }>; onTanla: (kod: K | null) => void; ixtiyoriy?: boolean;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="grid gap-2">
      <span id={id} className="text-[14px] font-semibold">{yorliq}</span>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {variantlar.map((v) => {
          const on = v.kod === qiymat;
          return (
            <button key={v.kod} type="button" aria-pressed={on} onClick={() => onTanla(on && ixtiyoriy ? null : v.kod)}
              className={`flex min-h-[88px] flex-col items-start justify-between rounded-xl border px-3 py-2 text-left text-[14px] leading-tight ${on ? 'border-accent bg-accent/10 font-semibold ring-1 ring-accent' : 'border-border'}`}>
              {v.rasm}{v.nom}
            </button>
          );
        })}
      </div>
    </div>
  );
}
