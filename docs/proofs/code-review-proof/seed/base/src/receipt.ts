import { total, type Cart } from "./cart";
import { formatPence } from "./money";

/** The text of a till receipt: the item count and what was paid. */
export function receiptText(cart: Cart): string {
  const items = cart.lines.reduce((count, line) => count + line.qty, 0);
  return `${items} items. Paid ${formatPence(total(cart))} inc. VAT.`;
}
