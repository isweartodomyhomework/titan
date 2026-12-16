// The side contracts the board starts with: small, quick and free to drop
// (side runs end at their deadline at no cost and count toward the daily
// side cap). One per class, then three for the modes Titan's servers run:
// Orange control points and Mann vs. Machine. Rewards sit well below the
// first class rank (S Class pays 25 $ and 5,000 XP) and below most jobs.
// Seeded once by the `seed-side-contracts` job (./side-contracts-seed.ts);
// staff edit them in the admin console afterwards and the seed never
// overwrites an edit.
//
// Objectives use LAW module codes of include/titan/law/codes.inc that
// titan-law fires outside MvM (scripts/game/rank-contracts.test.ts checks
// every code), and the legacy parameter grammar: `scout!SELF` (played as),
// `robot!ENEMY` (the target is a robot). `map` is the legacy map rule:
// `*orange*` is any map whose name contains "orange".

export interface SideTaskSeed {
	description: string;
	goal: number;
	/** Legacy map rule, "" = any map. */
	map?: string;
	module: string;
	parameters?: string;
}

export interface SideContractSeed {
	description: string;
	/** Stars shown on the card (1 easy, 2 a little longer). */
	level: 1 | 2;
	name: string;
	rewards: { credits: number; xp: number };
	tasks: SideTaskSeed[];
}

export const SIDE_CONTRACT_AUTHOR = "Titan Guild";

/** Hours a taken side contract runs before it ends (free) on its own. */
export const SIDE_TIME_LIMIT_SECONDS = 3 * 3600;

/** Restock: chance per slot (%), copies on the board, days an offer stays. */
export const SIDE_OFFER = { chance: 100, copies: 25, days: 1 } as const;

const ORANGE = "*orange*";
const MVM = "*mvm_*";

export const SIDE_CONTRACTS: readonly SideContractSeed[] = [
	{
		description: "Get in fast, get out faster.",
		level: 1,
		name: "Quick Feet",
		rewards: { credits: 2, xp: 600 },
		tasks: [
			{
				description: "Get 15 kills as Scout",
				goal: 15,
				module: "kill",
				parameters: "scout!SELF",
			},
			{
				description: "Capture 3 control points",
				goal: 3,
				module: "capture_point",
			},
		],
	},
	{
		description: "Take the high road and deliver from above.",
		level: 1,
		name: "Airmail",
		rewards: { credits: 2, xp: 600 },
		tasks: [
			{
				description: "Land 5 rocket jumps",
				goal: 5,
				module: "rocket_jump_land",
			},
			{
				description: "Get 10 kills as Soldier",
				goal: 10,
				module: "kill",
				parameters: "soldier!SELF",
			},
		],
	},
	{
		description: "Warm them up and send their rockets home.",
		level: 1,
		name: "Hot Reception",
		rewards: { credits: 2, xp: 600 },
		tasks: [
			{
				description: "Set 25 enemies on fire as Pyro",
				goal: 25,
				module: "ignite",
				parameters: "pyro!SELF",
			},
			{ description: "Reflect 10 projectiles", goal: 10, module: "deflect" },
		],
	},
	{
		description: "Lay the traps, then ride one out.",
		level: 1,
		name: "Sticky Situation",
		rewards: { credits: 2, xp: 600 },
		tasks: [
			{
				description: "Get 15 kills as Demoman",
				goal: 15,
				module: "kill",
				parameters: "demoman!SELF",
			},
			{
				description: "Land 3 sticky jumps",
				goal: 3,
				module: "sticky_jump_land",
			},
		],
	},
	{
		description: "Plant your feet and keep the barrel spinning.",
		level: 2,
		name: "Heavy Lifting",
		rewards: { credits: 3, xp: 800 },
		tasks: [
			{
				description: "Deal 6,000 damage as Heavy",
				goal: 6000,
				module: "damage",
				parameters: "heavy!SELF",
			},
			{
				description: "Get 20 kills as Heavy",
				goal: 20,
				module: "kill",
				parameters: "heavy!SELF",
			},
		],
	},
	{
		description: "Keep the team moving and the line fixed.",
		level: 1,
		name: "Night Shift",
		rewards: { credits: 2, xp: 600 },
		tasks: [
			{
				description: "Teleport teammates 15 times",
				goal: 15,
				module: "teleport",
			},
			{
				description: "Get 10 kills as Engineer",
				goal: 10,
				module: "kill",
				parameters: "engineer!SELF",
			},
		],
	},
	{
		description: "Nobody on your team stays hurt for long.",
		level: 2,
		name: "House Call",
		rewards: { credits: 3, xp: 800 },
		tasks: [
			{
				description: "Heal 6,000 health as Medic",
				goal: 6000,
				module: "heal",
				parameters: "medic!SELF",
			},
			{
				description: "Deploy 3 ÜberCharges",
				goal: 3,
				module: "deploy_ubercharge",
			},
		],
	},
	{
		description: "One shot, one clean result.",
		level: 1,
		name: "Clean Shot",
		rewards: { credits: 2, xp: 600 },
		tasks: [
			{
				description: "Deal 1,500 headshot damage",
				goal: 1500,
				module: "headshot_damage",
			},
			{
				description: "Get 10 kills as Sniper",
				goal: 10,
				module: "kill",
				parameters: "sniper!SELF",
			},
		],
	},
	{
		description: "Quiet work behind their lines.",
		level: 2,
		name: "Paperwork",
		rewards: { credits: 3, xp: 800 },
		tasks: [
			{ description: "Sap 5 buildings", goal: 5, module: "sap_building" },
			{
				description: "Get 8 kills as Spy",
				goal: 8,
				module: "kill",
				parameters: "spy!SELF",
			},
		],
	},
	{
		description: "A short shift on the Orange maps: take the points.",
		level: 1,
		name: "Orange Shift",
		rewards: { credits: 2, xp: 600 },
		tasks: [
			{
				description: "Capture 5 control points on Orange maps",
				goal: 5,
				map: ORANGE,
				module: "capture_point",
			},
			{
				description: "Win 3 rounds on Orange maps",
				goal: 3,
				map: ORANGE,
				module: "win_round",
			},
		],
	},
	{
		description: "Stand on the point and let nobody take it.",
		level: 2,
		name: "Hold the Line",
		rewards: { credits: 3, xp: 800 },
		tasks: [
			{ description: "Block 3 captures", goal: 3, module: "capture_block" },
			{
				description: "Kill 10 enemies on the objective",
				goal: 10,
				module: "kill_capper",
			},
		],
	},
	{
		description: "The robots keep coming. Send a few back as scrap.",
		level: 1,
		name: "Scrap Duty",
		rewards: { credits: 2, xp: 600 },
		tasks: [
			{
				description: "Destroy 60 robots in Mann vs. Machine",
				goal: 60,
				map: MVM,
				module: "kill",
				parameters: "robot!ENEMY",
			},
		],
	},
];
