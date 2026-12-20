// Component names, props and descriptions shared by the server prompt and the client renderers.
// No React here, so route handlers can import it.
import { tagSchemaId } from "@openuidev/lang-core";
import { z } from "zod/v4";

const node = z.any();
tagSchemaId(node, "Node");

export const FactProps = z.object({
  label: z.string(),
  value: z.string(),
  status: z.enum(["set", "pending", "clash"]).optional(),
  by: z.string().optional(),
});

export const OptionProps = z.object({
  name: z.string(),
  detail: z.string().optional(),
  price: z.string().optional(),
  rating: z.string().optional(),
  fit: z.string().optional(),
  url: z.string().optional(),
});

export const specs = {
  Board: {
    props: z.object({ children: z.array(node) }),
    description: "Root of the plan panel. Stacks its children top to bottom. Always the root.",
  },
  Row: {
    props: z.object({ children: z.array(node) }),
    description: "Puts 2-3 short blocks side by side on wide screens; stacks them on phones.",
  },
  Headline: {
    props: z.object({ title: z.string(), line: z.string().optional() }),
    description: "The plan's name in huge type, with one optional line saying where things stand.",
  },
  Fact: {
    props: FactProps,
    description:
      'One plan field such as When, Where, Budget or Who. status "set" when agreed, "pending" when unknown or undecided, "clash" when people disagree. by = name of who set it.',
  },
  Facts: {
    props: z.object({ children: z.array(FactProps) }),
    description: "Grid of Fact tiles: the core of the plan. Put the most important facts first.",
  },
  Meter: {
    props: z.object({ label: z.string(), value: z.number() }),
    description: "Chunky progress bar, value 0-100. Use once for how ready the plan is to lock.",
  },
  Clash: {
    props: z.object({ title: z.string(), detail: z.string(), choices: z.array(z.string()) }),
    description:
      "Red conflict card when two people's needs collide. choices = 2-3 short compromises; tapping one posts it to the chat for everyone.",
  },
  Ask: {
    props: z.object({ question: z.string(), choices: z.array(z.string()) }),
    description:
      "One open question the group must answer next, with 2-4 tap-to-answer choices. Use for the single most blocking unknown.",
  },
  Option: {
    props: OptionProps,
    description:
      "A real-world option (place, show, event) from the live results. fit = one short line on who it works for or who it fails. Never invent options.",
  },
  Options: {
    props: z.object({ title: z.string(), children: z.array(OptionProps) }),
    description: "List of Option cards from the live results, best fit first. Max 4.",
  },
  Note: {
    props: z.object({ text: z.string(), tone: z.enum(["info", "warn", "good"]).optional() }),
    description: "Short callout. warn for risks (weather, closing time), good for wins.",
  },
  Tasks: {
    props: z.object({ title: z.string().optional() }),
    description: "Live checklist of who does what, filled from the chat by the app. Takes no items; include it once tasks exist.",
  },
  TicketPreview: {
    props: z.object({}),
    description: "A small preview of the ticket each person will get when the plan locks. Takes no props: the app fills it per viewer. Use at the ready stage.",
  },
  Split: {
    props: z.object({ title: z.string().optional() }),
    description:
      "Live bill split computed by the app from expenses mentioned in chat. Takes no amounts; include it once money is discussed.",
  },
} as const;

export type SpecName = keyof typeof specs;

export const ORDER: SpecName[] = [
  "Board", "Row", "Headline", "Facts", "Fact", "Meter", "Clash", "Ask", "Options", "Option", "Note", "Tasks", "Split", "TicketPreview",
];

export const GROUPS = [
  { name: "Layout", components: ["Board", "Row"] },
  { name: "Plan", components: ["Headline", "Facts", "Fact", "Meter", "Note", "TicketPreview"] },
  { name: "Decide", components: ["Clash", "Ask", "Options", "Option"], notes: ["Choices post to the group chat when tapped."] },
  {
    name: "Live data",
    components: ["Tasks", "Split"],
    notes: ["The app fills these from its database. Never write task or money items yourself."],
  },
];
