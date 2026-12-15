/** Storage keys (auto-prefixed with 'zugzwang:' by the storage module). */
export const KEYS = {
  analysis: (gameId: string) => `review:analysis:${gameId}`,
  draft: (gameId: string) => `review:draft:${gameId}`,
  index: 'review:index',
  settings: 'review:settings',
  profile: 'review:profile',
  drills: 'review:drills',
} as const;
