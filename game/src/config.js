// Emberfall Isle — tuning numbers in one place. Every value here is a design
// choice for the survival loop: how fast hunger bites, what a shelter costs,
// how long a day lasts, how bold the wolves get after dark.
export const VIEW_W = 1280;
export const VIEW_H = 720;
export const WORLD_W = 2400;
export const WORLD_H = 1500;
export const STEP = 1 / 60;
export const BEST_KEY = 'emberfall-isle-best';

// One full day (dawn to dawn) in seconds of play.
export const DAY_LENGTH = 75;
// Days the survivor must live through before a rescue can come.
export const DAYS_TO_SIGNAL = 3;
// Fraction of the day that is night: night starts here, ends at 0.95.
export const NIGHT_START = 0.58;
export const NIGHT_END = 0.95;

export const PLAYER = {
  radius: 16,
  speed: 265,
  maxHealth: 100,
  maxHunger: 100,
  // Hunger lost per second while awake and moving about.
  hungerDrain: 0.42,
  // Health regained per second while fed and resting by a fire or in shelter.
  restHeal: 1.6,
  // Health lost per second once hunger hits zero.
  starveDrain: 2.5,
  // Axe reach and swing.
  reach: 58,
  swingSeconds: 0.38,
  swingCooldown: 0.45,
};

export const WOLF = {
  radius: 15,
  baseSpeed: 205,
  speedPerDay: 12,
  bite: 11,
  // Seconds between bites from the same wolf.
  biteCooldown: 1.1,
  // A wolf will not step inside a campfire's light.
  fireKeepOut: 150,
  // How many axe hits a wolf takes.
  hits: 2,
};

// What each build costs, in gathered goods.
export const BUILD = {
  campfire: { wood: 5, stone: 3, label: 'Campfire' },
  shelter: { wood: 8, stone: 4, label: 'Shelter' },
  signal: { wood: 10, stone: 5, label: 'Signal fire' },
};

// Food: one berry restores this much hunger.
export const BERRY_FOOD = 30;
// Points for the scoreboard.
export const SCORE = {
  wood: 2,
  stone: 2,
  berry: 3,
  wolf: 40,
  build: 60,
  day: 150,
  win: 500,
};
