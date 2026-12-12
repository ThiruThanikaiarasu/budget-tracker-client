// ── Brand logos ───────────────────────────────────────────────────────
// Official logos (Simple Icons, in each brand's colour) in assets/brands/, shown in place of the
// cartoon picture when an account, merchant, item or note names the brand. Icon kind: `brand-<file>`.
// Logos are trademarks of their owners: used here only to identify the account or merchant.

/**
 * Words that name a brand → its logo file. First match wins, so specific names go first.
 * `payment`: a bank or app you pay *with* (ICICI, GPay). Those name accounts only: "paid via gpay"
 * in a note says how, not what, so it must not swap a record's picture.
 */
const BRAND_WORDS: { re: RegExp; file: string; payment?: boolean }[] = [
  { re: /\bicici\b/, file: 'icici', payment: true },
  { re: /\bzerodha\b|\bkite\b/, file: 'zerodha', payment: true },
  { re: /\bg\s?pay\b|\bgoogle pay\b/, file: 'gpay', payment: true },
  { re: /\bswiggy\b|\binstamart\b/, file: 'swiggy' },
  { re: /\bzomato\b/, file: 'zomato' },
  { re: /\bairtel\b/, file: 'airtel' },
  { re: /\bclaude\b|\banthropic\b/, file: 'claude' },
  { re: /\bspotify\b/, file: 'spotify' },
  { re: /\bsbi\b|\bstate bank\b/, file: 'sbi', payment: true },
  { re: /\bamazon\s?pay(ment)?\b/, file: 'amazon-pay', payment: true },
  // CRED is both a wallet (Cred Reward) and where card bills get paid, so it names merchants too.
  { re: /\bcred\b/, file: 'cred' },
  { re: /\bblinkit\b/, file: 'blinkit' },
  { re: /\bd[\s-]?mart\b/, file: 'dmart' },
  { re: /\bnamma\s?yatri\b/, file: 'namma-yatri' },
  { re: /\brapido\b/, file: 'rapido' },
  { re: /\bred\s?bus\b/, file: 'redbus' },
  { re: /\btnstc\b/, file: 'tnstc' },
  { re: /\bchat\s?gpt\b|\bopenai\b|\bcodex\b/, file: 'openai' },
];

/**
 * The logo kind (`brand-swiggy`) for a merchant, item or note that names a known brand, else null.
 * `account`: an account's name, where banks and payment apps count too.
 */
export function brandOf(text: string | undefined | null, account = false): string | null {
  if (!text) return null;
  const t = text.toLowerCase();
  const hit = BRAND_WORDS.find((b) => (account || !b.payment) && b.re.test(t));
  return hit ? `brand-${hit.file}` : null;
}

export const isBrandKind = (kind: string) => kind.startsWith('brand-');
