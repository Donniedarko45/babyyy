import type { IUser } from "@/models/User";

export interface MemberLockInfo {
  id: string;
  hasPin: boolean;
}

/**
 * Returns the set of memberIds that currently have a Profile PIN AND are NOT in unlockedMemberIds.
 */
export function getLockedMemberIdSet(
  members: MemberLockInfo[],
  unlockedMemberIds: string[]
): Set<string> {
  const unlocked = new Set(unlockedMemberIds);
  const locked = new Set<string>();
  for (const m of members) {
    if (m.hasPin && !unlocked.has(m.id)) {
      locked.add(m.id);
    }
  }
  return locked;
}

export function isMemberLocked(
  members: MemberLockInfo[],
  unlockedMemberIds: string[],
  memberId?: string | null
): boolean {
  if (!memberId) return false; // Shared Family docs are never profile-locked
  const locked = getLockedMemberIdSet(members, unlockedMemberIds);
  return locked.has(memberId);
}

/**
 * Ensures any MongoDB user document has at least one primary family member.
 */
export async function ensureMongoPrimaryMember(user: IUser): Promise<void> {
  if (!user.members || user.members.length === 0) {
    user.members.push({
      name: user.name,
      relation: "Self",
      avatarColor: "emerald",
      pinHash: null,
      isPrimary: true,
      createdAt: new Date(),
    } as never);
    await user.save();
  }
}
