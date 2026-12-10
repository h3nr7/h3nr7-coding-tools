/** A source of exchange rates. */
export interface RateClient {
  /** Units of `currency` for one pound. */
  rate(currency: string): Promise<number>;
}

/** Write an amount in pence as pounds: 1250 is "£12.50". */
export function formatPrice(pence: number): string {
  const sign = pence < 0 ? "-" : "";
  const abs = Math.abs(pence);
  const pounds = Math.floor(abs / 100);
  const rest = String(abs % 100).padStart(2, "0");
  return `${sign}£${pounds}.${rest}`;
}

/** Read "£12.50" or "12.50" into pence. */
export function parsePrice(text: string): number {
  const cleaned = text.trim().replace(/^£/, "");
  const amount = Number(cleaned);
  if (Number.isNaN(amount)) {
    throw new TypeError(`not a price: ${text}`);
  }
  if (amount < 0) {
    throw new RangeError("a price must not be negative");
  }
  return Math.round(amount * 100);
}

/** Take `percent` off an amount in pence. */
export function applyDiscount(pence: number, percent: number): number {
  return Math.floor(pence * (1 - percent / 100));
}

/** Convert an amount in pence into another currency's minor units. */
export async function convert(
  pence: number,
  currency: string,
  client: RateClient,
): Promise<number> {
  const rate = await client.rate(currency);
  return Math.round(pence * rate);
}
