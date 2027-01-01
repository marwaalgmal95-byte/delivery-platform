// OWNER: Member 1 — Merchant. How the customer pays (server: PAYMENT_METHODS).
// Either way the money goes to the platform, and the platform pays the merchant:
// CASH: the courier collects the order + delivery at the door and transfers it to the platform (settlement).
// CARD: paid to the platform by card before delivery (simulated, like the plans); the courier collects nothing. Orders from before this have no
// paymentMethod and were all cash.
export const PAYMENT = {
  CASH: { label: 'كاش', long: 'كاش عند الاستلام', icon: 'bi-cash-coin', tone: 'bg-success-soft text-success' },
  CARD: { label: 'فيزا', long: 'فيزا (مدفوع)', icon: 'bi-credit-card', tone: 'bg-info-soft text-info' },
};
export const paymentOf = (o) => PAYMENT[o?.paymentMethod] || PAYMENT.CASH;
export const isCard = (o) => o?.paymentMethod === 'CARD';
