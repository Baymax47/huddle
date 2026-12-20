// Which member this device is, per huddle. No accounts: the invite link plus a name is enough.
const key = (huddleId: string) => `huddle:${huddleId}:member`;

export function getMemberId(huddleId: string): string | null {
  try {
    return localStorage.getItem(key(huddleId));
  } catch {
    return null;
  }
}

export function setMemberId(huddleId: string, memberId: string): void {
  try {
    localStorage.setItem(key(huddleId), memberId);
  } catch {
    /* private mode: the user rejoins next time */
  }
}

export function clearMemberId(huddleId: string): void {
  try {
    localStorage.removeItem(key(huddleId));
  } catch {
    /* ignore */
  }
}
