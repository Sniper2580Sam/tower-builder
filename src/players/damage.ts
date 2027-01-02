import type { Tuning } from './player';

/** How a weapon hurts. */
export type Damage = 'cutting' | 'piercing' | 'blunt';
/** What someone has on. It's what they look like they're wearing, so players can choose a weapon by looking. */
export const WEARS = ['cloth', 'leather', 'padding', 'mail', 'plate'] as const;
export type Wears = (typeof WEARS)[number];

/** What each kind of damage is right and wrong for. It's as good as usual against anything else. */
const SUITS: Record<Damage, { right: readonly Wears[]; wrong: readonly Wears[] }> = {
  cutting: { right: ['cloth', 'leather'], wrong: ['mail', 'plate'] },
  piercing: { right: ['mail'], wrong: ['plate'] },
  blunt: { right: ['mail', 'plate'], wrong: ['padding'] },
};

/** How much a weapon hurts someone, for what they're wearing. A nudge, not a wall: every weapon still works on everyone. */
export function harm(by: number, damage: Damage, wears: Wears | undefined, t: Tuning): number {
  if (!wears) return by;
  const { right, wrong } = SUITS[damage];
  return by * (right.includes(wears) ? t.rightWeapon : wrong.includes(wears) ? t.wrongWeapon : 1);
}
