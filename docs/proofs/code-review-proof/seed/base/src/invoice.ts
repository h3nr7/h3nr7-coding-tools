import { subtotal, total, type Cart } from "./cart";
import { formatPence } from "./money";

/** The lines of an invoice: one per cart line, then the sums. */
export function invoiceLines(cart: Cart): string[] {
  const lines = cart.lines.map(
    (line) => `${line.qty} x ${line.sku} @ ${formatPence(line.unitPence)}`,
  );
  const net = subtotal(cart);
  const gross = total(cart);
  lines.push(`Subtotal: ${formatPence(net)}`);
  lines.push(`VAT: ${formatPence(gross - net)}`);
  lines.push(`Total: ${formatPence(gross)}`);
  return lines;
}
