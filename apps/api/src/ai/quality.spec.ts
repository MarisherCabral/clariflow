import { confidence, duplicateReason, validate } from './quality';

describe('quality rules', () => {
  it('flags values that are not in the document', () => {
    expect(confidence({ total: 156.8, vendor: 'Acme', tax: null }, 'Total: 156.80')).toEqual({ total: 'high', vendor: 'check', tax: 'missing' });
  });
  it('finds totals that do not add up', () => {
    expect(validate({ subtotal: 1, tax: 1, total: 3 })).toHaveLength(1);
    expect(validate({ subtotal: 140, tax: 16.8, total: 156.8 })).toEqual([]);
  });
  it('matches the same number from the same seller only', () => {
    const a = { vendor: 'A Co', invoiceNumber: 'INV-1' };
    expect(duplicateReason(a, { vendor: 'a co.', invoiceNumber: 'inv 1' })).toBe('same number and seller');
    expect(duplicateReason(a, { vendor: 'B Co', invoiceNumber: 'INV-1' })).toBeNull();
  });
});
