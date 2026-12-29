// One entry per document type. Add a type here (and in the Prisma DocType enum).
export type Kind = 'text' | 'date' | 'number' | 'items';

export const documentTypes: Record<'INVOICE' | 'RECEIPT' | 'PURCHASE_ORDER', Record<string, Kind>> = {
  INVOICE: {
    invoiceNumber: 'text', invoiceDate: 'date', dueDate: 'date', vendor: 'text', customer: 'text',
    currency: 'text', subtotal: 'number', tax: 'number', total: 'number', paymentTerms: 'text', lineItems: 'items',
  },
  RECEIPT: {
    merchant: 'text', transactionDate: 'date', receiptNumber: 'text', currency: 'text',
    subtotal: 'number', tax: 'number', total: 'number', paymentMethod: 'text', lineItems: 'items',
  },
  PURCHASE_ORDER: {
    poNumber: 'text', orderDate: 'date', deliveryDate: 'date', vendor: 'text', buyer: 'text',
    currency: 'text', total: 'number', lineItems: 'items',
  },
};
export type DocTypeName = keyof typeof documentTypes;
