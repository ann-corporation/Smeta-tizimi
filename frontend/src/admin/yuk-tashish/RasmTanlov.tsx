import { useId, type ReactNode } from 'react';

/** Rasmli tanlov: katta tugmalar, bittasi tanlanadi. `ixtiyoriy` — tanlanganini qayta bosish bekor qiladi. */
export function RasmTanlov<K extends string>({ yorliq, qiymat, variantlar, onTanla, ixtiyoriy = false }: {
  yorliq: string; qiymat: string; variantlar: ReadonlyArray<{ kod: K; nom: string; rasm: ReactNode }>; onTanla: (kod: K | null) => void; ixtiyoriy?: boolean;
}) {
  const id = useId();
  return (
    <div role="group" aria-labelledby={id} className="grid gap-2">
      <span id={id} className="text-[14px] font-medium text-text-dim">{yorliq}</span>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-4">
        {variantlar.map((v) => {
          const on = v.kod === qiymat;
          return (
            <button key={v.kod} type="button" aria-pressed={on} onClick={() => onTanla(on && ixtiyoriy ? null : v.kod)}
              className="dz-plitka min-h-[88px] text-[14px] font-medium leading-tight">
              {v.rasm}{v.nom}
            </button>
          );
        })}
      </div>
    </div>
  );
}
