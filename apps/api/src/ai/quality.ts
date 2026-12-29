type Data = Record<string, unknown>;
type Item = { quantity?: number | null; unitPrice?: number | null; amount?: number | null };
export type Level = 'high' | 'check' | 'missing';

const plain = (v: unknown) => String(v ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
const num = (v: unknown) => (typeof v === 'number' ? v : null);

/** Rule-based confidence: is the value really in the document text? */
export function confidence(fields: Data, text: string) {
  const flat = plain(text);
  const amounts = new Set((text.match(/\d[\d,]*(\.\d+)?/g) ?? []).map((m) => Number(m.replace(/,/g, ''))));
  const out: Record<string, Level> = {};
  for (const [name, value] of Object.entries(fields)) {
    if (Array.isArray(value)) continue;
    if (value === null || value === '') out[name] = 'missing';
    else if (typeof value === 'number') out[name] = amounts.has(value) ? 'high' : 'check';
    else out[name] = flat.includes(plain(value)) ? 'high' : 'check';
  }
  return out;
}

export function validate(data: Data) {
  const problems: string[] = [];
  const before = (later: string, earlier: string, message: string) => {
    if (data[later] && data[earlier] && String(data[later]) < String(data[earlier])) problems.push(message);
  };
  before('dueDate', 'invoiceDate', 'The due date is before the invoice date.');
  before('deliveryDate', 'orderDate', 'The delivery date is before the order date.');
  const tomorrow = new Date(Date.now() + 86_400_000).toISOString().slice(0, 10);
  for (const name of ['invoiceDate', 'transactionDate', 'orderDate'])
    if (data[name] && String(data[name]) > tomorrow) problems.push('The document date is in the future.');

  const differs = (a: number, b: number) => Math.abs(a - b) > 0.01;
  const items = (Array.isArray(data.lineItems) ? data.lineItems : []) as Item[];
  items.forEach((item, i) => {
    const q = num(item.quantity), p = num(item.unitPrice), a = num(item.amount);
    if (q !== null && p !== null && a !== null && differs(q * p, a)) problems.push(`Item ${i + 1}: quantity × price does not equal the amount.`);
  });
  const subtotal = num(data.subtotal), tax = num(data.tax), total = num(data.total);
  if (subtotal !== null && tax !== null && total !== null && differs(subtotal + tax, total)) problems.push('Subtotal plus tax does not equal the total.');
  if (total !== null && total <= 0) problems.push('The total should be more than zero.');
  return problems;
}

/** Why two records of the same type look like the same transaction, or null. */
export function duplicateReason(a: Data, b: Data) {
  const same = (key: string) => plain(a[key]) !== '' && plain(a[key]) === plain(b[key]);
  const party = same('vendor') || same('merchant');
  if (party && ['invoiceNumber', 'receiptNumber', 'poNumber'].some(same)) return 'same number and seller';
  if (party && same('total') && ['invoiceDate', 'transactionDate', 'orderDate'].some(same)) return 'same seller, date and total';
  return null;
}
