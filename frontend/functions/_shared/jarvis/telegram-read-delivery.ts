const LIMIT = 3500;
const MAX_TRANSCRIPT_MESSAGES = 8;

/** Bound delivered pages while retaining controls and a visible notice for longer responses. */
export function telegramJarvisDelivery(body: string, guide: string, overflow = 'Javob qisqartirildi. So‘rovni toraytiring.'): { matn: string; transcript?: string[] } {
  if (!body || body.length + guide.length + 2 <= LIMIT) return { matn: body ? `${guide}\n\n${body}` : guide };
  const transcript: string[] = [];
  let start = 0;
  for (; start < body.length && transcript.length < MAX_TRANSCRIPT_MESSAGES;) {
    let end = Math.min(start + LIMIT, body.length);
    if (end < body.length) {
      const line = body.lastIndexOf('\n', end - 1) + 1;
      const space = body.lastIndexOf(' ', end - 1) + 1;
      if (line > start + LIMIT / 2) end = line;
      else if (space > start + LIMIT / 2) end = space;
      // Telegram limits are in UTF-16 units. Do not divide an emoji's surrogate pair.
      const last = body.charCodeAt(end - 1);
      if (last >= 0xd800 && last <= 0xdbff) end--;
    }
    transcript.push(body.slice(start, end));
    start = end;
  }
  return { matn: start < body.length ? `${guide}\n\n${overflow}` : guide, transcript };
}
