/** For whom a picture is: all children, also those added later, or only the ones with these ids. */
export type Audience = 'all' | string[];

/** How a picture stores its audience. Built-in pictures have neither and are for all children. */
export interface WithAudience {
  /** Ids of the only children it is for; none if they were deleted. Missing means all children. */
  profileIds?: string[];
  /**
   * Parents said "all children" themselves. Missing in pictures from before
   * version 1.2, which had no choice. Never together with `profileIds`.
   */
  isForAll?: true;
}

export const audienceOf = ({ profileIds }: WithAudience): Audience => profileIds ?? 'all';

export const isFor = ({ profileIds }: WithAudience, childId: string): boolean => profileIds?.includes(childId) ?? true;

/** Nobody has said yet for whom it is. */
export const isUndecided = ({ profileIds, isForAll }: WithAudience): boolean => profileIds === undefined && !isForAll;

/** What is stored for `audience`, of which only the children that still exist count. */
export const fieldsFor = (audience: Audience, childIds: string[]): WithAudience =>
  (audience === 'all' ? { isForAll: true } : { profileIds: childIds.filter((id) => audience.includes(id)) });

/** `audience` with one child more or less. Whoever chooses a child does not mean all any more; the last one stays. */
export function withChild(audience: Audience, id: string, isIn: boolean): Audience {
  const others = audience === 'all' ? [] : audience.filter((other) => other !== id);
  if (isIn) return [...others, id];
  return others.length > 0 ? others : audience;
}
