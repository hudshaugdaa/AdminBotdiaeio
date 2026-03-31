import type { GuildMember, APIInteractionGuildMember } from "discord.js";

export const ROLE_IDS = {
  OWNER: "1488291968344657980",
  MEDIADOR: "1488292284968468590",
  SUPORTE: "1488292384847691796",
  MEMBRO: "1488292485938548817",
} as const;

export const MAX_QUEUE_PLAYERS = 50;

export const SOLO_CATEGORY_ID = "1488294011859898478";
export const MEDIADOR_CATEGORY_ID = "1488296645790793909";
export const INFORMACOES_CATEGORY_ID = "1488290936676159518";

export const COLORS = {
  BLUE: 0x5865f2,
  GREEN: 0x57f287,
  RED: 0xed4245,
  YELLOW: 0xfee75c,
  ORANGE: 0xff6b35,
  PURPLE: 0x9b59b6,
  WHITE: 0xffffff,
  DARK: 0x2f3136,
} as const;

type AnyMember = GuildMember | APIInteractionGuildMember | null | undefined;

export function memberHasRole(member: AnyMember, ...roleIds: string[]): boolean {
  if (!member) return false;
  const roles = member.roles;
  if (Array.isArray(roles)) {
    return roleIds.some((id) => roles.includes(id));
  }
  return roleIds.some((id) => (roles as GuildMember["roles"]).cache.has(id));
}

export function isOwner(member: AnyMember): boolean {
  return memberHasRole(member, ROLE_IDS.OWNER);
}

export function isMediador(member: AnyMember): boolean {
  return memberHasRole(member, ROLE_IDS.MEDIADOR, ROLE_IDS.OWNER);
}

export function isSuporte(member: AnyMember): boolean {
  return memberHasRole(member, ROLE_IDS.SUPORTE, ROLE_IDS.MEDIADOR, ROLE_IDS.OWNER);
}
