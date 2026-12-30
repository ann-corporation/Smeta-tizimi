/** Javobsiz savol (RFI) — BITTA ta'rif: ro'yxat, AI javobi va Bosh shu funksiyadan sanaydi. */
export type RfiLike = { turi: string; holat: string; muddat: string | null; menga?: boolean; kechikkan?: boolean };

/** Javobsiz = turi `savol` va holati `ochiq` (menga kelgani ham, men yozgani ham). */
export const javobsizmi = (s: RfiLike) => s.turi === 'savol' && s.holat === 'ochiq';
/** Muddati o'tgan: server belgisi yoki muddat bugundan oldin. */
export const rfiKechikdi = (s: RfiLike, bugun: string) => s.kechikkan === true || (!!s.muddat && s.muddat.slice(0, 10) < bugun);
/** Men yozgan savol/remarkka javob keldi — tekshirish mendan kutilmoqda. */
export const javobimTekshiruvda = (s: RfiLike) => s.holat === 'bajarildi' && s.menga === false;
