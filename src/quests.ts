export type StationId = 'ash' | 'arcade' | 'toolkit' | 'mailbox' | 'cat' | 'workshop' | 'computer';
export type Filter = 'All projects' | 'New' | 'Games' | 'Workshop' | 'Interactive demos';

/** Where the quest log sends the player when a quest is picked. */
export type QuestTarget =
  | {to: 'station'; id: StationId}
  | {to: 'project'; index: number}
  | {to: 'filter'; filter: Filter}
  | {to: 'stamps'}
  | {to: 'map'; hint: string}
  | {to: 'pinefall'};

export interface Quest {
  name: string;
  desc: string;
  target: QuestTarget;
  secret?: boolean;
}

/**
 * Quest ids are stored in localStorage by index, so only ever append to this list.
 * Indices 0–14 are the original quests; 15+ were added with the lookout refresh.
 */
export const Q = {
  meetAsh: 0, arcade: 1, toolkit: 2, mailbox: 3, cat: 4,
  playCabinet: 5, highScore: 6, liveDemo: 7, newCabinet: 8, studio: 9,
  firstClear: 10, useful: 11, explorer: 12, regular: 13, expedition: 14,
  wishes: 15, catFriend: 16, shards: 17, secret: 18, pinefall: 19,
} as const;

export const quests: Quest[] = [
  {name: 'Meet Ash', desc: 'Talk to Ash at the lookout', target: {to: 'station', id: 'ash'}},
  {name: 'Visit the arcade', desc: 'Discover the game collection', target: {to: 'station', id: 'arcade'}},
  {name: 'Inspect the toolkit', desc: 'Explore Ash’s skills', target: {to: 'station', id: 'toolkit'}},
  {name: 'Open the mailbox', desc: 'Find a way to say hello', target: {to: 'station', id: 'mailbox'}},
  {name: 'Pet the cat', desc: 'Say hi to the lookout companion', target: {to: 'station', id: 'cat'}},
  {name: 'Play a cabinet', desc: 'Start any arcade game', target: {to: 'project', index: 0}},
  {name: 'Set a high score', desc: 'Earn a new personal best', target: {to: 'project', index: 1}},
  {name: 'Explore a live demo', desc: 'Enter any interactive project', target: {to: 'project', index: 3}},
  {name: 'Try a new cabinet', desc: 'Start Comet Drift or Pixel Memory', target: {to: 'project', index: 6}},
  {name: 'Visit the creative studio', desc: 'Open Pocket Synth or Pixel Paint', target: {to: 'project', index: 8}},
  {name: 'First clear', desc: 'Finish a challenge in the new arcade', target: {to: 'project', index: 17}},
  {name: 'Make it useful', desc: 'Complete an action in a workshop project', target: {to: 'project', index: 29}},
  {name: 'Arcade explorer', desc: 'Clear five different new games', target: {to: 'filter', filter: 'Games'}},
  {name: 'Workshop regular', desc: 'Use five different workshop projects', target: {to: 'filter', filter: 'Workshop'}},
  {name: 'Expedition complete', desc: 'Complete all twenty expansion activities', target: {to: 'stamps'}},
  {name: 'Wish upon a star', desc: 'Catch three shooting stars over the lookout', target: {to: 'map', hint: 'Watch the sky above the valley. Click a shooting star, or press Space while one is falling.'}},
  {name: 'Cat person', desc: 'Pet the lookout cat five times', target: {to: 'station', id: 'cat'}},
  {name: 'Treasure hunter', desc: 'Walk over all five lost pixel shards', target: {to: 'map', hint: 'Five shards are glowing around the lookout. Walk over them to pick them up.'}},
  {name: 'Cheat code', desc: 'Found the secret star shower', secret: true, target: {to: 'map', hint: 'Old gamers know a certain code… or try tapping the little invader logo seven times.'}},
  {name: 'Frontier scout', desc: 'Step through the portal to Pinefall', target: {to: 'pinefall'}},
];

export const XP_PER_QUEST = 20;
const XP_PER_LEVEL = 100;
const RANKS = ['Newcomer', 'Explorer', 'Adventurer', 'Pathfinder', 'Legend'];

export function levelInfo(done: number) {
  const xp = done * XP_PER_QUEST;
  const level = Math.floor(xp / XP_PER_LEVEL) + 1;
  const maxed = done >= quests.length;
  const rank = RANKS[Math.min(level, RANKS.length) - 1];
  const nextRank = RANKS[Math.min(level + 1, RANKS.length) - 1];
  const into = maxed ? XP_PER_LEVEL : xp % XP_PER_LEVEL;
  return {xp, level, rank, nextRank, into, size: XP_PER_LEVEL, toNext: XP_PER_LEVEL - into, maxed};
}
