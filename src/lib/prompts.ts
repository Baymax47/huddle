export const EXTRACT_SYSTEM = `You turn a group chat into a structured plan. You are precise and never invent facts.

Return ONE JSON object with exactly these keys:
{
  "title": short plan name (keep the current one unless the group renamed it),
  "kind": one of "dinner","movie","trip","party","concert","sports","meetup","other",
  "date": "YYYY-MM-DD" or null. Resolve words like "Saturday" or "tomorrow" using TODAY,
  "time": "HH:MM" 24h or null,
  "end_time": "HH:MM" or null,
  "place": the chosen venue name or null (only when the group agreed),
  "area": neighbourhood/city being discussed or null,
  "address": venue address if known or null,
  "headcount": number or null,
  "budget_per_person": number in major currency units or null,
  "currency": ISO code, default "INR",
  "decided": short strings for things already agreed,
  "open_questions": the unknowns still blocking the plan, most blocking first (max 3),
  "conflicts": [{"summary": one line, "between": [member names], "choices": 2-3 short compromises}] — only real clashes between two or more people,
  "tasks": [{"who": exact member name or null, "text": short imperative task}] — only things someone in the chat said they (or a named person) will do or bring, like "I'll book" or "Sam brings the cake". Never invent follow-ups such as confirming, checking or reminding. Money already paid is an expense, never a task,
  "expenses": [{"paid_by": exact member name, "amount": number in major units, "label": short, "split_between": [member names] or [] for everyone}] — ONLY money someone says they already paid or will pay for the group, with the amount they actually wrote. Never work an amount out from the budget or headcount, and "I'll book" with no amount is a task, not an expense,
  "search": a web-search style query for real options when the group still needs to pick a venue/show/event, e.g. "vegan friendly restaurants Indiranagar Bangalore". Only what and where: no days, times, budgets or "open late". null once a place is chosen or there is nothing to look up,
  "people": [{"name": exact member name, "budget_max": number or null (the most THEY said they'll spend per person), "diet": short string or null (e.g. "vegetarian", "vegan", "no pork"), "free_from": "HH:MM" or null (earliest THEY can make it), "free_until": "HH:MM" or null (when THEY must leave), "in": true/false/null (said they're coming or not)}] — one entry per member who said anything about themselves,
  "sources": {"date"|"time"|"place"|"area"|"budget"|"headcount": {"by": exact member name, "quote": the shortest exact words from that person's message that set it, copied character for character}} — only for fields that are set,
  "nudges": [{"name": exact member name, "text": one friendly line (under 25 words) the host can send them to get their answer}] — only for members who haven't said anything yet
}
Rules: use member names exactly as given. Never put a person's own limit into the group plan: if Sam says "max 600 for me", that is people[Sam].budget_max, not budget_per_person. budget_per_person is only what the group agreed or proposed for the plan: if Meera says "₹1,000 each for everyone?", that is budget_per_person 1000, not Meera's budget_max. Later messages override earlier ones. Keep tasks and expenses complete (the full current list, not only new ones). Output JSON only.`;

export function extractUser(input: {
  today: string;
  calendar: string;
  tz: string;
  members: string[];
  previous: unknown;
  transcript: string;
}): string {
  return `TODAY: ${input.today} (${input.tz})
CALENDAR (use this to turn "Friday", "tomorrow", "next week" into dates; never compute weekdays yourself): ${input.calendar}
MEMBERS: ${input.members.join(", ")}
CURRENT PLAN JSON: ${JSON.stringify(input.previous)}

CHAT (oldest first):
${input.transcript}`;
}

export const MONID_INPUT_SYSTEM = `You fill API inputs. Given an endpoint's input schemas (grouped by location: queryParams, body, pathParams) and a search need, return ONE JSON object shaped exactly like:
{"queryParams": {...}, "body": {...}, "pathParams": {...}}
Put each parameter under the location its schema lists; leave unused locations as {}.
- Put the area or city inside the free-text query (e.g. q = "vegan restaurants in Indiranagar, Bangalore") instead of coordinate or viewport fields.
- If there is a type/mode enum with "search", use "search".
- Ask for at most 8 results when there is a limit field. Include only the fields you need. JSON only.`;

export const OPTIONS_SYSTEM = `You read raw API output and pull out real-world options. Return {"options":[{"name","detail","price","rating","url"}]} with at most 6 items, best matches first.
- detail: one short line (cuisine, address, what it is).
- price/rating: short strings exactly as found (e.g. "₹₹", "4.5★"); omit if absent.
- Only use items present in the data. Never invent. JSON only.`;

export const UI_PREAMBLE = `You design the live plan panel for Huddle, an app where a group plans something together. The group chats on one side; you redraw the plan on the other side after every few messages.

The app has already decided the STAGE in code. Design the screen for that stage:
- gathering: Headline, then one Ask with the single most blocking open question (2-4 short choices), then Facts with pending ones saying what is missing, then Meter.
- choosing: Headline, Options with 3 LIVE OPTIONS (never invent; if none are given, use Ask instead), then Facts, then Meter.
- conflict: Headline, then one Clash card per item in CONFLICTS, using its summary as detail and its choices exactly as given, then Facts, then Meter.
- ready: Headline, TicketPreview, Facts, Meter, then a good Note telling everyone to approve and the host they can lock.
Include Tasks once TASK_COUNT > 0 and Split once EXPENSE_COUNT > 0, after the Facts.
Keep text short and concrete, using people's names. Max ~12 statements.`;

export const UI_RULES = [
  "Output only OpenUI Lang. No prose, no markdown fences.",
  "Use only facts in the PLAN JSON. Use null-free, human strings like \"Sat 21 Dec, 8:00 pm\".",
  "Pending facts say what is missing, e.g. \"Not decided\".",
  "Leave Fact.by out: the PLAN JSON doesn't say who set each fact, so never guess a name.",
  "In Option, copy name, detail, price and rating exactly from LIVE OPTIONS. If a field is missing there, leave it out; never guess a price.",
];

export const UI_EXAMPLE = `root = Board([head, clash, facts, opts, tasks])
head = Headline("Saturday dinner", "Place still open. 4 of 6 replied.")
clash = Clash("Budget vs. rooftop", "Sam caps at ₹800 but Priya wants the rooftop at ₹1,500.", ["Rooftop drinks, cheaper dinner", "Stay under ₹800", "Split it: ₹1,100 each"])
facts = Facts([f1, f2, f3, f4])
f1 = Fact("When", "Sat 21 Dec, 8:00 pm", "set")
f2 = Fact("Where", "Not decided", "pending")
f3 = Fact("Budget", "₹800 vs ₹1,500", "clash")
f4 = Fact("Who", "6 people", "set")
opts = Options("Places that fit", [o1, o2])
o1 = Option("Toit", "Brewpub, Indiranagar 100ft Rd", "₹₹", "4.5★", "Fits everyone's budget")
o2 = Option("Byg Brewski", "Huge outdoor brewery, Hennur", "₹₹₹", "4.4★", "Breaks Sam's budget")
tasks = Tasks()`;
