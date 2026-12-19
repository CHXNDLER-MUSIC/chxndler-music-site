/** Builds the Finance timeline: what was paid each month, and what is expected from this month on. */
export type TrendRecord = {
  category: string; name: string; amount: number | null; status: string; frequency: string | null; amount_kind: string;
  payment_status: string; actual_amount: number | null; paid_on: string | null; renewal_date: string | null; campaign_start: string | null;
  payment_instances?: Array<{ amount: number; purchased_on: string | null; notes?: string }>;
};
/** One charge on the timeline. `date` is null when only its month is known; `estimated` dates follow the last payment's day. */
export type TrendCharge = { month: string; date: string | null; estimated: boolean; upcoming: boolean; name: string; category: string; amount: number };
/** `actual` is null after this month and `expected` is null before it. Both are set for this month: paid so far, and where it should end up. */
export type TrendPoint = { month: string; actual: number | null; expected: number | null };

const addMonths = (month: string, count: number) => {
  const [year, value] = month.split("-").map(Number);
  return new Date(Date.UTC(year, value - 1 + count, 1)).toISOString().slice(0, 7);
};

/** The same day in another month, or its last day when that month is shorter. */
const sameDay = (date: string, month: string) => {
  const [year, value] = month.split("-").map(Number);
  return `${month}-${String(Math.min(Number(date.slice(8, 10)), new Date(Date.UTC(year, value, 0)).getUTCDate())).padStart(2, "0")}`;
};

export function financeTrend<T extends TrendRecord>(records: T[], options: { today: string; rateOf: (record: T) => number; nameOf: (record: T, notes?: string) => string; back?: number; ahead?: number; runningTotal?: boolean }) {
  const { today, rateOf, nameOf, back = 11, ahead = 6, runningTotal = false } = options;
  const now = today.slice(0, 7);
  const months = Array.from({ length: back + ahead + 1 }, (_, index) => addMonths(now, index - back));
  const last = months[months.length - 1];
  const paid = new Map<string, number>(), due = new Map<string, number>();
  let before = 0, undated = 0;
  const charges: TrendCharge[] = [];
  const add = (map: Map<string, number>, month: string, amount: number) => map.set(month, (map.get(month) || 0) + amount);
  const pay = (record: T, date: string | null, amount: number, notes?: string) => {
    if (!date || date.slice(0, 7) < months[0]) { before += amount; return; }
    add(paid, date.slice(0, 7), amount);
    charges.push({ month: date.slice(0, 7), date, estimated: false, upcoming: false, name: nameOf(record, notes), category: record.category, amount });
  };
  const expect = (record: T, month: string, amount: number, date: string | null, estimated = false, notes?: string) => {
    if (month > last) return;
    add(due, month, amount);
    // A day that already went by without a payment can't be the date of an upcoming charge.
    const day = date && date > today ? date : null;
    if (amount > 0) charges.push({ month, date: day, estimated: estimated && day !== null, upcoming: true, name: nameOf(record, notes), category: record.category, amount });
  };

  for (const record of records) {
    const payments = record.payment_instances || [];
    const made = payments.filter(payment => !payment.purchased_on || payment.purchased_on <= today);
    const scheduled = payments.filter(payment => payment.purchased_on && payment.purchased_on > today);
    made.forEach(payment => pay(record, payment.purchased_on, payment.amount, payment.notes));
    const latest = made.map(payment => payment.purchased_on).filter((date): date is string => Boolean(date)).sort().at(-1) || null;
    const paidOnce = !payments.length && record.payment_status === "paid" && record.paid_on !== null && record.actual_amount !== null;
    if (paidOnce) pay(record, record.paid_on, record.actual_amount!);
    scheduled.forEach(payment => expect(record, payment.purchased_on!.slice(0, 7), payment.amount, payment.purchased_on, false, payment.notes));
    if (record.status === "cancelled" || record.status === "completed") continue;
    // Only software repeats. Merch, performance and ads are one-off costs, whatever kind of amount they have.
    const recurring = record.category === "Software" && record.amount_kind === "recurring_rate";
    // With no listed price, a subscription's rate comes from its latest payment.
    if (record.amount === null && !(recurring && latest)) continue;

    if (recurring) {
      const rate = rateOf(record);
      if (record.frequency === "monthly") {
        // A month that already has a charge, made or scheduled, isn't counted twice.
        const covered = new Set(payments.map(payment => payment.purchased_on?.slice(0, 7)));
        for (const month of months) if (month >= now && !covered.has(month)) expect(record, month, rate, latest && sameDay(latest, month), true);
      } else if (record.frequency === "annual" && !scheduled.length) {
        const renewal = record.renewal_date && record.renewal_date > today ? record.renewal_date : null;
        const month = renewal ? renewal.slice(0, 7) : latest ? addMonths(latest.slice(0, 7), 12) : null;
        if (!month || month < now) undated += rate;
        else expect(record, month, rate, renewal || sameDay(latest!, month), !renewal);
      }
    } else if (!payments.length && !paidOnce) {
      const date = record.campaign_start && record.campaign_start > today ? record.campaign_start : null;
      if (date) expect(record, date.slice(0, 7), record.amount!, date); else undated += record.amount!;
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
  // Oldest first. A charge with no known day goes at the end of its month.
  charges.sort((a, b) => (a.date || `${a.month}-99`).localeCompare(b.date || `${b.month}-99`) || a.name.localeCompare(b.name));
  return { points, undated, now, charges };
}
