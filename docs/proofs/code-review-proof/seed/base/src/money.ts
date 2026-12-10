export const VAT_PERCENT = 20;

/** Rounds to the nearest whole penny. A half rounds up. */
export function roundHalfUp(amount: number): number {
  return Math.floor(amount + 0.5);
}

/** The VAT due on a net amount, in whole pence. */
export function vatOn(netPence: number): number {
  return roundHalfUp((netPence * VAT_PERCENT) / 100);
}

/** Pence as pounds: 1234 is "£12.34", 5 is "£0.05". */
export function formatPence(pence: number): string {
  const pounds = Math.trunc(pence / 100);
  const rest = String(Math.abs(pence) % 100).padStart(2, "0");
  return `£${pounds}.${rest}`;
}
