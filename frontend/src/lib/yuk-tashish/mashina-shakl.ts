/** Mashina rasmlari shakli (yon ko'rinish, 72×36): kabina o'ngda, kuzov chapda, g'ildiraklar pastda. Chizish — admin/yuk-tashish/MashinaRasm.tsx. */
export type MashinaShakl = {
  /** Kuzov konturi. */ kuzov: string;
  /** Kabina qayerdan boshlanadi; yo'q bo'lsa — kabina kuzovning o'zida (yengil mashina). */ kabina?: number;
  /** To'ldirilgan bo'lak (qum, oyna). */ tola?: string;
  /** Ingichka chiziqlar (bort, belbog', qor belgisi). */ chiziq?: string; uzuq?: boolean; qalin?: number;
  gildirak: readonly number[]; radius?: number;
};
export const MASHINA_SHAKL: Readonly<Record<string, MashinaShakl>> = {
  yuk: { kuzov: 'M5 18h41v9H5z', chiziq: 'M15 18v9M25.5 18v9M36 18v9', kabina: 48, gildirak: [15, 26, 54] },
  samosval: { kuzov: 'M7 8l34 5-3 11H14z', tola: 'M10 8c7-7 19-6 27 4z', chiziq: 'M9 27h39', qalin: 2, kabina: 48, gildirak: [15, 26, 54] },
  tent: { kuzov: 'M5 27V11q0-5 5-5h31q5 0 5 5v16z', chiziq: 'M15 6v21M25.5 6v21M36 6v21', uzuq: true, kabina: 48, gildirak: [15, 26, 54] },
  ref: { kuzov: 'M5 5h41v22H5z', chiziq: 'M25.5 9v13M20 12.3l11 6.4M31 12.3l-11 6.4', qalin: 2, kabina: 48, gildirak: [15, 26, 54] },
  boshqa: { kuzov: 'M5 14h41v13H5z', chiziq: 'M21 19.5h.1M25.5 19.5h.1M30 19.5h.1', qalin: 3.5, kabina: 48, gildirak: [15, 54] },
  yengil: { kuzov: 'M8 27v-9h10l7-7h10l4 8 6 1v7z', tola: 'M25 14h8l2 5H21z', gildirak: [16, 38] },
  kichik: { kuzov: 'M5 13h24v14H5z', kabina: 31, gildirak: [13, 38] },
  orta: { kuzov: 'M5 10h35v17H5z', kabina: 42, gildirak: [13, 49] },
  katta: { kuzov: 'M2 7h48v20H2z', kabina: 53, gildirak: [9, 18, 27, 44, 60], radius: 3.5 },
};
