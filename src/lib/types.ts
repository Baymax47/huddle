export type Stage = "planning" | "locked" | "burned";

export interface PlanFacts {
  title?: string;
  kind?: string;
  date?: string | null; // YYYY-MM-DD
  time?: string | null; // HH:MM, 24h
  end_time?: string | null;
  place?: string | null;
  area?: string | null;
  address?: string | null;
  headcount?: number | null;
  budget_per_person?: number | null;
  currency?: string;
  notes?: string[];
  open_questions?: string[];
  conflicts?: { kind?: "budget" | "time" | "diet"; summary: string; between: string[]; choices: string[] }[];
  /** Each person's own constraints, as they said them. */
  people?: { name: string; budget_max?: number | null; diet?: string | null; free_from?: string | null; free_until?: string | null; in?: boolean | null }[];
  /** Who set each fact and the exact words they used. Only kept when the words are really in the chat. */
  sources?: Record<string, { by: string; quote: string }>;
  /** One-line nudges the host can send to people who haven't replied. */
  nudges?: { name: string; text: string }[];
  stage?: "gathering" | "choosing" | "conflict" | "ready";
  decided?: string[];
  search?: string | null;
  options?: PlanOption[];
  monid?: { provider: string; endpoint: string; description?: string } | null;
  readiness?: number;
}

export interface PlanOption {
  name: string;
  detail?: string;
  price?: string;
  rating?: string;
  url?: string;
  /** Why it fits or fails this group, computed in code. */
  why?: string[];
}

export interface Huddle {
  id: string;
  title: string;
  kind: string;
  stage: Stage;
  plan: PlanFacts;
  plan_ui: string | null;
  plan_error: string | null;
  host_id: string;
  tz: string;
  planned_through: number;
  planning: boolean;
  updated_at: string;
  approved: string[];
  /** 1 for the first plan; goes up each time someone reopens it. */
  version?: number;
  /** The facts as they were at the last lock. */
  locked_plan?: LockedPlan | null;
  /** Set while a reopened plan is being changed. */
  reopened?: { by: string; name: string; reason: string; at: string } | null;
  /** What changed between the last two locked versions. */
  changes?: PlanChange[] | null;
}

export interface LockedPlan {
  when: string | null;
  where: string | null;
  budget: string | null;
  headcount: string | null;
}

export interface PlanChange {
  label: string;
  from: string;
  to: string;
}

export interface Member {
  id: string;
  name: string;
  color: string;
  /** False for people imported from a pasted chat who haven't opened the link yet. */
  claimed?: boolean;
}

export interface Message {
  id: number;
  kind: "chat" | "system";
  member_id: string | null;
  body: string;
  created_at: string;
}

export interface Task {
  id: string;
  member_id: string | null;
  body: string;
  done: boolean;
}

export interface Expense {
  id: string;
  paid_by: string;
  amount_minor: number;
  label: string;
  split_between: string[];
  currency: string;
  source?: "chat" | "manual" | "settle";
}

export interface MonidStats {
  calls: number;
  cached: number;
  cost_usd: number;
}

export interface HuddleState {
  huddle: Huddle;
  members: Member[];
  messages: Message[];
  tasks: Task[];
  expenses: Expense[];
  monid: MonidStats;
}
