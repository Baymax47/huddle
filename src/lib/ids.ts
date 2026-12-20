// No 0/o/1/l/i, so invite links are easy to read out loud.
const ALPHABET = "23456789abcdefghjkmnpqrstuvwxyz";

export function shortId(length = 8): string {
  const bytes = crypto.getRandomValues(new Uint8Array(length));
  let out = "";
  for (const b of bytes) out += ALPHABET[b % ALPHABET.length];
  return out;
}

// One colour per member, in join order. All readable on white and on yellow.
export const MEMBER_COLORS = [
  "#2B3BFF", "#FF2D2D", "#00A85A", "#FF7A00", "#A23BFF", "#0097B2",
  "#E6007E", "#6B5B00", "#000000", "#5A5A5A", "#C2185B", "#1B5E20",
];
export const MAX_MEMBERS = MEMBER_COLORS.length;
export const colorFor = (index: number) => MEMBER_COLORS[index % MEMBER_COLORS.length];
