/** Builds the Finance line chart: what was paid each month, and what is expected from this month on. */
export type TrendRecord = {
  category: string; name: string; amount: number | null; status: string; frequency: string | null; amount_kind: string;
  payment_status: string; actual_amount: number | null; paid_on: string | null; renewal_date: string | null; campaign_start: string | null;
  payment_instances?: Array<{ amount: number; purchased_on: string | null }>;
};
/** `actual` is null after this month and `expected` is null before it. Both are set for this month: paid so far, and where it should end up. */
export type TrendPoint = { month: string; actual: number | null; expected: number | null };

const addMonths = (month: string, count: number) => {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1 + count, 1)).toISOString().slice(0, 7);
};

export function financeTrend<T extends TrendRecord>(records: T[], options: { today: string; rateOf: (record: T) => number; back?: number; ahead?: number; runningTotal?: boolean }) {
  const { today, rateOf, back = 11, ahead = 6, runningTotal = false } = options;
  const now = today.slice(0, 7);
  const months = Array.from({ length: back + ahead + 1 }, (_, index) => addMonths(now, index - back));
  const last = months[months.length - 1];
  const paid = new Map<string, number>(), due = new Map<string, number>();
  let before = 0, undated = 0;
  const add = (map: Map<string, number>, month: string, amount: number) => map.set(month, (map.get(month) || 0) + amount);
  const pay = (date: string | null, amount: number) => date && date.slice(0, 7) >= months[0] ? add(paid, date.slice(0, 7), amount) : (before += amount);

  for (const record of records) {
    const payments = record.payment_instances || [];
    const made = payments.filter(payment => !payment.purchased_on || payment.purchased_on <= today);
    const scheduled = payments.filter(payment => payment.purchased_on && payment.purchased_on > today);
    made.forEach(payment => pay(payment.purchased_on, payment.amount));
    const paidOnce = !payments.length && record.payment_status === "paid" && record.paid_on !== null && record.actual_amount !== null;
    if (paidOnce) pay(record.paid_on, record.actual_amount!);
    scheduled.forEach(payment => add(due, payment.purchased_on!.slice(0, 7), payment.amount));
    if (record.status === "cancelled" || record.status === "completed" || record.amount === null) continue;

    if (record.amount_kind === "recurring_rate") {
      const rate = rateOf(record);
      if (record.frequency === "monthly") {
        // A month that already has a charge, made or scheduled, isn't counted twice.
        const covered = new Set(payments.map(payment => payment.purchased_on?.slice(0, 7)));
        for (const month of months) if (month >= now && !covered.has(month)) add(due, month, rate);
      } else if (record.frequency === "annual" && !scheduled.length) {
        const latest = made.map(payment => payment.purchased_on).filter(Boolean).sort().at(-1);
        const month = record.renewal_date && record.renewal_date > today ? record.renewal_date.slice(0, 7) : latest ? addMonths(latest.slice(0, 7), 12) : null;
        if (!month || month < now) undated += rate;
        else if (month <= last) add(due, month, rate);
      }
    } else if (!payments.length && !paidOnce) {
      const date = record.campaign_start && record.campaign_start > today ? record.campaign_start : null;
      if (date) add(due, date.slice(0, 7), record.amount); else undated += record.amount;
    }
  }

  let paidSum = before, expectedSum = 0;
  const points: TrendPoint[] = months.map(month => {
    const spent = paid.get(month) || 0, coming = due.get(month) || 0;
    if (month <= now) paidSum += spent;
    if (month === now) expectedSum = paidSum + coming; else if (month > now) expectedSum += coming;
    return {
      month,
      actual: month > now ? null : runningTotal ? paidSum : spent,
      expected: month < now ? null : runningTotal ? expectedSum : month === now ? spent + coming : coming,
    };
  });
  return { points, undated, now };
}
