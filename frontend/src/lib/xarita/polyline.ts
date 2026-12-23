/** Google «encoded polyline» (5 xona) → [lat, lng][]. Buzuq matn — bo'sh ro'yxat (yarim chiziq chizilmaydi). */
export function polylineOch(s: string, aniqlik = 1e5): Array<[number, number]> {
  const r: Array<[number, number]> = [];
  let i = 0, lat = 0, lng = 0;
  const son = (): number | null => {
    let n = 0, siljish = 0, b = 0;
    do {
      if (i >= s.length) return null;
      b = s.charCodeAt(i++) - 63;
      if (b < 0 || b > 63) return null;
      n |= (b & 0x1f) << siljish; siljish += 5;
    } while (b >= 0x20);
    return n & 1 ? ~(n >> 1) : n >> 1;
  };
  while (i < s.length) {
    const a = son(), b = son();
    if (a == null || b == null) return [];
    lat += a; lng += b;
    r.push([lat / aniqlik, lng / aniqlik]);
  }
  return r;
}
