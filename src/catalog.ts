import {expansion} from './expansion';

/** All projects in directory order: [name, genre, game id ('' when it is not a game)]. */
export const cards: [string, string, string][] = [
  ['Neon Snake', 'SNAKE', 'snake'],
  ['Brick Breaker', 'BREAKOUT', 'breakout'],
  ['Pixel Invaders', 'SHOOTER', 'invaders'],
  ['Ember & Bean', 'CAFÉ', ''],
  ['Trailhead Supply', 'SHOP', ''],
  ['Plotline', 'DASHBOARD', ''],
  ['Comet Drift', 'SURVIVAL', 'comet'],
  ['Pixel Memory', 'PUZZLE', 'memory'],
  ['Pocket Synth', 'MUSIC', ''],
  ['Pixel Paint', 'CREATIVE', ''],
  ...expansion.map(r => [r[0], r[1], r[2]] as [string, string, string]),
];

export const descriptions: string[] = [
  'Chase apples without crossing your own trail.',
  'Clear a rainbow wall one bounce at a time.',
  'Take on waves of retro alien invaders.',
  'Explore a neighborhood café and build an order.',
  'Browse gear for your next outdoor adventure.',
  'Plan projects in an interactive dashboard.',
  'Pilot a ship through a falling comet shower.',
  'Flip tiles and match six pairs in as few moves as possible.',
  'Play a chiptune keyboard and shape its sound.',
  'Draw on a pixel canvas and export your art as a PNG.',
  ...expansion.map(r => r[3]),
];

/** Symbol and accent colour for each project, shared by its page and its directory card. */
export const looks: [string, string][] = [
  ['▰', '#77f5b0'], ['▥', '#ff9b78'], ['▟', '#c59bff'], ['☕', '#e7aa6f'], ['▲', '#8bb99a'],
  ['▤', '#9585ff'], ['☄', '#ffad76'], ['◆', '#80e9df'], ['♫', '#ed93ff'], ['▦', '#f7c575'],
  ...expansion.map(r => [r[4], r[5]] as [string, string]),
];

export type ProjectKind = 'arcade' | 'website' | 'studio' | 'workshop';

export function projectKind(i: number): ProjectKind {
  return cards[i][2] ? 'arcade' : i >= 20 ? 'workshop' : i >= 8 ? 'studio' : 'website';
}

export const kindLabel: Record<ProjectKind, string> = {
  arcade: 'ARCADE CABINET',
  website: 'INTERACTIVE WEBSITE',
  studio: 'CREATIVE STUDIO',
  workshop: 'WORKSHOP PROJECT',
};
