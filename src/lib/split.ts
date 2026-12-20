import type { Expense, Member } from "./types";

export interface Balance {
  memberId: string;
  paid: number; // minor units
  share: number; // minor units
  net: number; // paid - share; positive = is owed money
}

export interface Transfer {
  from: string;
  to: string;
  amount: number; // minor units
}

/** Each member's paid amount, fair share and net, in minor units. Plain integer math, no AI. */
export function balances(members: Member[], expenses: Expense[]): Balance[] {
  const ids = members.map((m) => m.id);
  const paid = new Map(ids.map((id) => [id, 0]));
  const share = new Map(ids.map((id) => [id, 0]));

  for (const e of expenses) {
    if (!paid.has(e.paid_by)) continue;
    paid.set(e.paid_by, paid.get(e.paid_by)! + e.amount_minor);
    const among = (e.split_between.length ? e.split_between : ids).filter((id) => share.has(id));
    if (among.length === 0) continue;
    const base = Math.floor(e.amount_minor / among.length);
    let rest = e.amount_minor - base * among.length;
    for (const id of among) {
      share.set(id, share.get(id)! + base + (rest > 0 ? 1 : 0));
      if (rest > 0) rest--;
    }
  }

  return ids.map((id) => ({
    memberId: id,
    paid: paid.get(id)!,
    share: share.get(id)!,
    net: paid.get(id)! - share.get(id)!,
  }));
}

/** Fewest transfers that settle everyone: largest debtor pays largest creditor, repeat. */
export function settle(bal: Balance[]): Transfer[] {
  const debtors = bal.filter((b) => b.net < 0).map((b) => ({ id: b.memberId, amt: -b.net }));
  const creditors = bal.filter((b) => b.net > 0).map((b) => ({ id: b.memberId, amt: b.net }));
  debtors.sort((a, b) => b.amt - a.amt);
  creditors.sort((a, b) => b.amt - a.amt);

  const out: Transfer[] = [];
  let i = 0;
  let j = 0;
  while (i < debtors.length && j < creditors.length) {
    const amount = Math.min(debtors[i].amt, creditors[j].amt);
    if (amount > 0) out.push({ from: debtors[i].id, to: creditors[j].id, amount });
    debtors[i].amt -= amount;
    creditors[j].amt -= amount;
    if (debtors[i].amt === 0) i++;
    if (creditors[j].amt === 0) j++;
  }
  return out;
}

const SYMBOLS: Record<string, string> = { INR: "₹", USD: "$", EUR: "€", GBP: "£" };

export function money(minor: number, currency = "INR"): string {
  const sym = SYMBOLS[currency] ?? `${currency} `;
  const whole = Math.round(minor / 100);
  return `${sym}${whole.toLocaleString(currency === "INR" ? "en-IN" : "en-US")}`;
}
