"use client";

import { createContext, useContext } from "react";
import type { Expense, Member, MonidStats, PlanFacts, Task } from "@/lib/types";

export interface PlanContextValue {
  members: Member[];
  tasks: Task[];
  expenses: Expense[];
  plan: PlanFacts;
  monid: MonidStats;
  meId: string;
  locked: boolean;
  /** Post a chat message as the current member, e.g. from a tapped choice. */
  send: (text: string) => Promise<void>;
  toggleTask: (taskId: string, done: boolean) => Promise<void>;
}

export const PlanContext = createContext<PlanContextValue | null>(null);

export function usePlan(): PlanContextValue {
  const ctx = useContext(PlanContext);
  if (!ctx) throw new Error("usePlan must be used inside PlanContext");
  return ctx;
}
