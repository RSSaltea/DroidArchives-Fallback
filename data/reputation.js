export const reputationImages = Object.freeze({
  token: 'assets/syndicate-shop/T_Icon_SyndicateToken.png',
  xp: 'assets/syndicate/xp.png',
  crest: 'assets/syndicate/crest.png',
  contract: 'assets/syndicate/contract.png'
});

export const ranks = Object.freeze([
  {name: 'Outsider', level: 1},
  {name: 'Associate', level: 10, shop: 'syndicate-elite'},
  {name: 'Trusted', level: 20, shop: 'special-contracts'},
  {name: 'Made Man', level: 30, shop: 'syndicate-leader'},
  {name: 'Underboss', level: 40, unlock: 'Boss B9'}
].map(Object.freeze));

// XP from each level to the next, grouped by rank. Level 50 is the cap.
const xpPerLevel = [
  170, 190, 200, 225, 250, 250, 275, 300, 325,
  300, 350, 375, 425, 450, 500, 525, 575, 600, 650,
  900, 1050, 1150, 1300, 1400, 1550, 1650, 1800, 1900, 2050,
  2300, 2350, 2350, 2400, 2450, 4450, 4900, 5400, 5950, 6500,
  7750, 11050, 12200, 13400, 14700, 16250, 17800, 19650, 21600, 35600,
  0
];
const thresholds = [];
let total = 0;
for (const next of xpPerLevel) {
  thresholds.push(Object.freeze({next, total}));
  total += next;
}
export const levels = Object.freeze(thresholds);

export const standingRules = Object.freeze({
  min: 0.5, max: 1.5,
  help: 'Help at another player’s depot or scrap pile to raise your standing. Each hit adds 0.00025, up to 0.1 per week. Attacking other players can lower it. Below neutral, you recover 0.05 per hour towards 1×.'
});

// Each row is one job board offer. Tokens default to 1.6 per XP unless the offer sets its own amount.
export const contractMinutes = Object.freeze({Easy: 15, Medium: 30, Hard: 60, Special: 90});
function offer(id, name, difficulty, rank, task, xp, tokens = xp * 1.6, minutes = contractMinutes[difficulty]) {
  return Object.freeze({id, name, difficulty, level: ranks[rank].level, task, xp, tokens, minutes});
}

export const contracts = Object.freeze([
  offer(100, "The Supplier", "Easy", 0, "Hand in 2 Rare droids.", 20),
  offer(101, "The Collector", "Easy", 1, "Hand in 2 Gold droids.", 35),
  offer(102, "High Roller", "Easy", 0, "Deliver 8 blueprints.", 30),
  offer(103, "Conveyor Hunter", "Easy", 1, "Hand in 2 Epic or higher blueprints.", 45),
  offer(104, "Salvage Expert", "Easy", 0, "Collect 5 minutes’ worth of Upgrade Chips, at least 100.", 40),
  offer(105, "The Regular", "Easy", 0, "Complete 2 Cantina requests.", 50),
  offer(106, "Astromech Contractor", "Easy", 0, "Complete 1 Astromech mission round.", 25),
  offer(107, "Credit Launderer", "Easy", 0, "Collect 12 minutes’ worth of droid credits.", 70),
  offer(108, "Syndicate Associate", "Easy", 0, "Hit another player’s depot 50 times.", 20),
  offer(109, "The Scavenger", "Easy", 0, "Open 20 world crates.", 70),
  offer(110, "The Fixer", "Easy", 0, "Fuse a droid of Epic rarity or higher.", 60),
  offer(111, "The Alchemist", "Easy", 0, "Fuse a Diamond or better droid.", 80),
  offer(112, "The Mechanic", "Easy", 0, "Upgrade droids 3 times.", 25),
  offer(113, "The Overhaul", "Easy", 1, "Upgrade a droid to Rainbow or better.", 40),
  offer(114, "Crystal Run", "Easy", 0, "Roll a Kyber colour at Huyang.", 40),
  offer(115, "The Talent Scout", "Easy", 0, "Hand in a droid with a Gold or better trait.", 35),
  offer(200, "The Supplier", "Medium", 0, "Hand in 4 Rare droids.", 35, 64),
  offer(201, "The Collector", "Medium", 1, "Hand in 2 Diamond droids.", 70, 128),
  offer(202, "High Roller", "Medium", 1, "Deliver 4 Epic or higher blueprints.", 100),
  offer(203, "Conveyor Hunter", "Medium", 1, "Hand in 3 Legendary or higher blueprints.", 100, 192),
  offer(204, "Salvage Expert", "Medium", 0, "Collect 12 minutes’ worth of Upgrade Chips, at least 300.", 100),
  offer(205, "The Regular", "Medium", 0, "Complete 5 Cantina requests.", 120),
  offer(206, "Astromech Contractor", "Medium", 0, "Complete 3 Astromech mission rounds.", 70),
  offer(207, "Credit Launderer", "Medium", 0, "Collect 25 minutes’ worth of droid credits.", 130, 240),
  offer(208, "Syndicate Associate", "Medium", 0, "Hit another player’s depot 150 times.", 50),
  offer(209, "The Scavenger", "Medium", 1, "Open 10 Gold or better world crates.", 140),
  offer(210, "The Fixer", "Medium", 1, "Fuse a droid of Legendary rarity or higher.", 150),
  offer(211, "The Alchemist", "Medium", 2, "Fuse a Beskar or better droid.", 200),
  offer(212, "The Mechanic", "Medium", 0, "Upgrade droids 6 times.", 50),
  offer(213, "The Overhaul", "Medium", 2, "Upgrade a droid to Galactic or better.", 110),
  offer(214, "Crystal Run", "Medium", 1, "Roll Kyber Blue or better at Huyang.", 80),
  offer(215, "The Talent Scout", "Medium", 1, "Hand in a droid with a Diamond or better trait.", 70),
  offer(300, "The Supplier", "Hard", 1, "Hand in 5 Epic or higher droids.", 100, 192),
  offer(301, "The Collector", "Hard", 2, "Hand in 5 Rainbow droids.", 190, 352),
  offer(310, "The Collector", "Hard", 3, "Hand in 4 Beskar droids.", 270, 512),
  offer(311, "The Collector", "Hard", 4, "Hand in 3 Galactic droids.", 360, 672),
  offer(302, "High Roller", "Hard", 2, "Deliver 4 Legendary or higher blueprints.", 320),
  offer(303, "Conveyor Hunter", "Hard", 3, "Hand in 2 Mythic blueprints.", 340, 640),
  offer(304, "Salvage Expert", "Hard", 0, "Collect 25 minutes’ worth of Upgrade Chips, at least 750.", 200),
  offer(305, "The Enforcer", "Hard", 0, "Complete a World Mission with 3 stars.", 300),
  offer(306, "The Regular", "Hard", 0, "Complete 10 Cantina requests.", 260),
  offer(307, "Astromech Contractor", "Hard", 0, "Complete 6 Astromech mission rounds.", 200),
  offer(308, "Credit Launderer", "Hard", 0, "Collect 50 minutes’ worth of droid credits.", 260, 480),
  offer(309, "Syndicate Associate", "Hard", 0, "Hit another player’s depot 400 times.", 100),
  offer(312, "The Scavenger", "Hard", 2, "Open 3 Rainbow world crates.", 330),
  offer(313, "Flight Risk", "Hard", 0, "Complete a Jetpack Trial.", 120),
  offer(314, "The Fixer", "Hard", 3, "Fuse a Mythic droid.", 400),
  offer(315, "The Alchemist", "Hard", 4, "Fuse a Stellar or better droid.", 500),
  offer(316, "The Mechanic", "Hard", 0, "Upgrade droids 9 times.", 80),
  offer(317, "The Overhaul", "Hard", 3, "Upgrade a droid to Kyber.", 220),
  offer(318, "Crystal Run", "Hard", 2, "Roll Kyber Purple or better at Huyang.", 160),
  offer(319, "The Talent Scout", "Hard", 2, "Hand in a droid with a Rainbow trait.", 150),
  offer(400, "The Big Score", "Special", 2, "Hand in 10 Legendary or higher blueprints.", 380, 720),
  offer(401, "Syndicate Supply Run", "Special", 2, "Hand in 3 Workers, 3 Astromechs and 3 Battle droids, all Epic or higher.", 340, 640),
  offer(402, "Golden Opportunity", "Special", 3, "Hand in 3 Beskar droids of Legendary rarity or higher.", 470, 880),
  offer(403, "The Syndicate's Finest", "Special", 3, "Hand in 3 Rainbow droids. Deliver 10 blueprints and hand in 2 Legendary or higher blueprints.", 700),
  offer(404, "The Marathon", "Special", 2, "Complete 2 World Missions with at least 1 star each and 5 Cantina requests.", 700, undefined, 120),
  offer(405, "The Crown Jewel", "Special", 4, "Hand in 2 Stellar droids of Legendary rarity or higher.", 680, 1280),
  offer(406, "The Masterpiece", "Special", 2, "Create 2 Fusion droids.", 900),
  offer(407, "The Kingpin's Prize", "Special", 4, "Hand in 1 Stellar Mythic droid.", 2150, 4000),
  offer(408, "Clean Sweep", "Special", 4, "Complete 2 World Missions with 3 stars each.", 2500, undefined, 120),
  offer(409, "Cantina Takeover", "Special", 4, "Complete 25 Cantina requests.", 2000, undefined, 120),
  offer(410, "Galactic Forge", "Special", 4, "Fuse 3 Stellar or better droids.", 2200, undefined, 120),
  offer(411, "High Flyer", "Special", 4, "Complete the Yellow and Orange Jetpack Trials.", 2500, undefined, 120),
]);

const whole = (value, min, max) => Number.isFinite(Number(value)) ? Math.min(max, Math.max(min, Math.floor(Number(value)))) : min;
const maxLevel = levels.length;
const rankAt = level => ranks.findLast(rank => rank.level <= level);

export function normaliseReputation(value) {
  const level = whole(value?.level, 1, maxLevel);
  const xp = whole(value?.xp, 0, Math.max(0, levels[level - 1].next - 1));
  const standing = Number(value?.standing);
  return {level, xp, standing: Number.isFinite(standing) && standing >= standingRules.min && standing <= standingRules.max ? standing : 1};
}

export function reputationProgress(value) {
  const {level, xp, standing} = normaliseReputation(value);
  const {total, next} = levels[level - 1];
  const rank = rankAt(level), target = ranks.find(item => item.level > level);
  return {level, xp, standing, rank, next, total: total + xp, target,
    toRank: levels[(target?.level ?? maxLevel) - 1].total - total - xp};
}

export function contractRewards(contract, standing = 1, bossEquipped = false) {
  // Each payout is rounded down before the companion bonus is applied.
  const xp = Math.floor(contract.xp * standing);
  const tokens = Math.floor(contract.tokens * standing) * (bossEquipped ? 2 : 1);
  return {xp, tokens};
}

export function standingTier(standing) {
  if (standing < 0.7) return 'Notorious';
  if (standing < 0.95) return 'Suspect';
  if (standing < 1.05) return 'Neutral';
  if (standing < 1.3) return 'Respected';
  return 'Honored';
}
