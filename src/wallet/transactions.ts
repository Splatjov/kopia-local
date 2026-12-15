import type { TerminalPayment, WalletAccount, WalletActivity } from "./types";

export type Transaction = Omit<WalletActivity, "amount"> & {
  amount?: number;
  currency: string;
  outcome?: TerminalPayment["outcome"];
};

// Only a matching provider ID establishes that two entries describe the same event.
export function transactions(account: WalletAccount, payments: TerminalPayment[] = []): Transaction[] {
  const result: Transaction[] = account.activities.map((item) => ({ ...item, currency: account.currency }));
  const seen = new Set(account.activities.map((row) => row.paymentId).filter(Boolean));
  for (const payment of payments) {
    if (seen.has(payment.paymentId)) continue;
    seen.add(payment.paymentId);
    result.push({
      id: "terminal:" + payment.paymentId,
      paymentId: payment.paymentId,
      title: payment.merchant,
      amount: payment.amount === undefined ? undefined : -Math.abs(payment.amount),
      date: payment.paidAt,
      category: "QR",
      currency: payment.currency,
      outcome: payment.outcome,
    });
  }
  return result.sort((a, b) => b.date - a.date);
}
