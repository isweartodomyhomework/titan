// The rules of the quests that never got a law module. The 2019 plugin counted
// quests 26-312 with code of its own per quest id; their law columns kept the
// database default (`law_module` 1, absorb damage, no parameters). Read as
// written, "Eliminations as Scout" completes by taking damage. This table is
// what that code did, in the law parameter words of the other quests, with two
// differences: a quest that names a class or a robot counts that one (the old
// code mixed up a few ids), and "robot" quests count on co-op modes only,
// because bots play on other servers now.
//
// `human!ENEMY` is a real player and `robot!ENEMY` any bot, as in the old code.

/** `law_module` of a quest that nobody gave a law: absorb damage, the default. */
export const UNSET_LAW_MODULE = "1";

export interface LegacyQuestRule {
	code: string;
	gamemode: string;
	map: string;
	parameters: string;
}

const BOSS = "*freak fortress,*vs saxton hale";
const COOP = "*mvm,machine attacks,*attack on teufort";
const DEATHRUN = "Deathrun";
const FREAK = "*freak fortress";
const MA = "Machine Attacks";
const MVM = "MvM";
const SAXTON = "*vs saxton hale";
const SLENDER = "Slender Fortress";

const HUMAN = "human!ENEMY";
const ROBOT = "robot!ENEMY";
/** A victim under Übercharge takes no damage. */
const HURT = "cond;5!ENEMY!NOT";
const PLAYER_BOSS = "red!SELF,blue!ENEMY";

const weapons = (...names: string[]) =>
	names.map((name) => `weaponclass;tf_weapon_${name}`).join(",");

const FLAMETHROWER = weapons("flamethrower", "rocketlauncher_fireball");
const MINIGUN = weapons("minigun");
const PISTOL = weapons("pistol", "pistol_scout", "handgun_scout_secondary");
const ROCKET = weapons(
	"rocketlauncher",
	"rocketlauncher_directhit",
	"particle_cannon",
	"rocketlauncher_airstrike"
);
const SHOTGUN = weapons(
	"shotgun",
	"shotgun_soldier",
	"shotgun_pyro",
	"shotgun_hwg",
	"shotgun_primary",
	"shotgun_building_rescue",
	"sentry_revenge"
);
const SNIPER_RIFLE = weapons(
	"sniperrifle",
	"sniperrifle_decap",
	"sniperrifle_classic"
);
const STICKY = weapons("pipebomblauncher");
const EXPLOSIVE = `${ROCKET},${weapons("grenadelauncher", "cannon")},${STICKY}`;
const MELEE = `weaponclass;saxxy,${weapons(
	"bat",
	"bat_wood",
	"bat_fish",
	"bat_giftwrap",
	"shovel",
	"fireaxe",
	"breakable_sign",
	"slap",
	"bottle",
	"stickbomb",
	"sword",
	"katana",
	"fists",
	"wrench",
	"robot_arm",
	"bonesaw",
	"club",
	"knife"
)}`;

const GIANTS = ["Giant", "Super", "Major", "Colonel", "Titan"]
	.map((name) => `name;#*${name}`)
	.join(",");
const SENTRY_BUSTER = "name;*Sentry Buster";

const rule = (
	code: string,
	parameters: string | string[] = "",
	gamemode = "",
	map = ""
): LegacyQuestRule => ({
	code,
	gamemode,
	map,
	parameters:
		typeof parameters === "string" ? parameters : parameters.join(","),
});

/** Quest classes in the order of the old plugin's per-class quest ids. */
const CLASS_ORDER = [
	"scout",
	"soldier",
	"pyro",
	"demoman",
	"heavy",
	"engineer",
	"medic",
	"sniper",
	"spy",
] as const;

type QuestClass = (typeof CLASS_ORDER)[number];

/** One quest per class, from quest `first` on. */
const perClass = (
	first: number,
	build: (tfClass: QuestClass) => LegacyQuestRule,
	classes: readonly QuestClass[] = CLASS_ORDER
): [number, LegacyQuestRule][] =>
	classes.map((tfClass, i) => [first + i, build(tfClass)]);

const humanDamage = (weapon: string) => rule("damage", [HUMAN, HURT, weapon]);
const robotDamage = (what = "") =>
	rule("damage", [ROBOT, HURT, what].filter(Boolean), COOP);
const bossDamage = (what = "") =>
	rule("damage", [PLAYER_BOSS, HURT, what].filter(Boolean), BOSS);
const robotClassKill = (tfClass: QuestClass) =>
	rule("kill", [ROBOT, `${tfClass}!ENEMY`], COOP);
const robotNameKill = (what: string, gamemode = MVM) =>
	rule("kill", [ROBOT, what], gamemode);

/** Last `alive` players of the own team: counted when a teammate dies. */
const lastAlive = (alive: number, gamemode: string) =>
	rule("outlive", `alive,sameteam!ENEMY,placement;${alive};my`, gamemode);

const RULES = new Map<number, LegacyQuestRule>([
	// These had a law module, but one the game never counted: `placement`, a
	// `damagetype` the old plugin ignored, a weapon id next to weapon classes.
	[8, lastAlive(3, SAXTON)],
	[9, lastAlive(3, SLENDER)],
	[10, lastAlive(3, DEATHRUN)],
	[12, lastAlive(6, SAXTON)],
	[13, lastAlive(6, SLENDER)],
	[14, lastAlive(6, DEATHRUN)],
	[15, rule("headshot_damage", [HUMAN, HURT])],
	[16, rule("damage", [HUMAN, HURT, "damagetype;2"])],
	[19, rule("kill", [HUMAN, MELEE])],
	// From here on, quests without a law module.
	[26, rule("ff2_defeat_boss", "", FREAK)],
	[27, robotNameKill(GIANTS, COOP)],
	[28, rule("win_round", "alive,red!SELF", DEATHRUN)],
	[29, rule("win_round", "alive,blue!SELF", DEATHRUN)],
	[30, rule("win_round", "alive,blue!SELF", FREAK)],
	[31, rule("win_wave", "red!SELF", MVM)],
	[34, rule("complete_mission")],
	[35, rule("destroy_tank")],
	[36, rule("kill_bomb_carrier")],
	[39, rule("distance", "alive,red!SELF", DEATHRUN)],
	[40, rule("distance", "alive,red!SELF", SLENDER)],
	[41, rule("damage", [HUMAN, HURT])],
	// Three pages in one round: the third one counts.
	[42, rule("sf_finditem", "oneround;2", SLENDER)],
	[43, rule("kill", HUMAN, "*x1000")],
	[44, humanDamage(MINIGUN)],
	[50, rule("outlive", "alive,red!SELF", MVM)],
	[51, rule("outlive", "alive,red!SELF", MA)],
	[52, rule("collect_money", "", MA)],
	[53, rule("teleport")],
	[54, rule("kill_environment", HUMAN)],
	[55, robotNameKill(SENTRY_BUSTER, COOP)],
	[56, rule("shield_damage", "medic!SELF", MVM)],
	[57, rule("shield_damage", "medic!SELF", MA)],
	[58, rule("direct_projectile", [HUMAN, weapons("compound_bow")])],
	[62, rule("deploy_banner", "soldier!SELF")],
	[63, rule("deploy_ubercharge")],
	[64, rule("headshot_damage", [ROBOT, HURT], COOP)],
	[65, robotDamage()],
	[66, rule("damage_tank")],
	// A buster that taunts is about to blow up and takes no damage.
	[67, rule("damage", [ROBOT, HURT, "cond;7!ENEMY!NOT", SENTRY_BUSTER], COOP)],
	[68, humanDamage(SHOTGUN)],
	[69, rule("kill", [HUMAN, SHOTGUN])],
	[70, rule("kill", [HUMAN, ROCKET])],
	[71, rule("kill", [HUMAN, PISTOL])],
	[72, robotDamage(MINIGUN)],
	[73, robotDamage(STICKY)],
	[74, rule("kill", [ROBOT, STICKY], COOP)],
	[75, rule("complete_mission")],
	[76, rule("kill", [HUMAN, FLAMETHROWER])],
	[77, robotClassKill("sniper")],
	[78, robotClassKill("spy")],
	[79, rule("kill_environment", ROBOT, COOP)],
	[80, rule("kill_deliver_bomb", "", MVM)],
	[81, rule("use_powerup", "", MVM)],
	[82, rule("use_powerup", "", MA)],
	[83, rule("share_powerup", "medic!SELF", MVM)],
	[84, rule("share_powerup", "medic!SELF", MA)],
	[85, rule("extinguish", "sameteam!ENEMY")],
	[86, rule("supply_chest")],
	[87, rule("damage_supplydrop")],
	[88, robotNameKill("scout!ENEMY,name;*Super")],
	[89, robotClassKill("engineer")],
	// 100 robots in one life: the hundredth one counts.
	[90, rule("kill", [ROBOT, "onelife;99"], COOP)],
	[91, robotClassKill("medic")],
	[92, robotNameKill("name;*Extended Buffed Soldier")],
	[93, robotDamage(GIANTS)],
	[94, robotNameKill("name;*Bowman")],
	[95, robotClassKill("scout")],
	[96, robotClassKill("soldier")],
	[97, robotClassKill("pyro")],
	[98, robotClassKill("demoman")],
	[99, robotClassKill("heavy")],
	[100, rule("destroy_building")],
	[101, rule("destroy_building", "", MVM)],
	[102, robotNameKill("name;*Samurai")],
	[103, rule("collect_skull")],
	[104, rule("kill", HUMAN, "", "*hightower")],
	[105, rule("kill", ROBOT, MVM)],
	[106, rule("kill", ROBOT, MA)],
	[107, robotNameKill("name;*Deflector")],
	[108, rule("destroy_building_while", "", MVM)],
	[109, rule("kill", [HUMAN, "dist;250;m"])],
	[110, rule("kill", [HUMAN, "dist;500;m"])],
	[112, rule("heal_building")],
	[113, rule("heal", "sameteam!ENEMY")],
	[114, robotNameKill("name;*Demoknight")],
	[115, robotNameKill("medic!ENEMY,name;*Giant")],
	[117, rule("kill_sentry", HUMAN)],
	[118, rule("kill_sentry", ROBOT, MVM)],
	[119, rule("distance", "alive,cond;7!SELF")],
	[120, rule("collect_endgame_item_sword")],
	[121, rule("kill", ROBOT, "", "*mvm_on_titan")],
	[122, rule("collect_money", "", MA)],
	[123, robotDamage(MINIGUN)],
	[124, robotDamage(EXPLOSIVE)],
	[125, rule("distance", "alive,red!SELF", DEATHRUN)],
	[126, rule("distance", "alive,red!SELF", SLENDER)],
	[127, rule("outlive", `alive,${HUMAN}`)],
	[128, rule("kill", HUMAN, "", "*orange")],
	[129, rule("kill", HUMAN, "", "*2fort")],
	[130, rule("kill", HUMAN, "", "*turbine")],
	[131, rule("reanimate")],
	[135, rule("deflect", HUMAN)],
	[136, rule("destroy_building_while")],
	[137, rule("stun", HUMAN)],
	[138, bossDamage()],
	[139, rule("damage", [HUMAN, HURT])],
	[140, humanDamage(EXPLOSIVE)],
	[141, rule("kill", HUMAN)],
	[142, humanDamage(STICKY)],
	[143, humanDamage(ROCKET)],
	[144, humanDamage(FLAMETHROWER)],
	[145, humanDamage(weapons("smg", "charged_smg"))],
	[146, humanDamage(weapons("revolver"))],
	[147, humanDamage(SNIPER_RIFLE)],
	[148, humanDamage(weapons("scattergun"))],
	[149, humanDamage(MELEE)],
	...perClass(150, (c) => rule("kill", [HUMAN, `${c}!ENEMY`])),
	[161, rule("capture_point")],
	[162, rule("ignite", [HUMAN, "pyro!SELF,spy!ENEMY,cond;4!ENEMY"])],
	[164, rule("heal", "engineer!SELF,sameteam!ENEMY")],
	[165, rule("collect_money", "scout!SELF", COOP)],
	[166, rule("kill_airborne", HUMAN)],
	[167, rule("kill_airborne_while", HUMAN)],
	...perClass(168, (c) => rule("kill", [HUMAN, `${c}!SELF`])),
	...perClass(
		177,
		(c) => rule("headshot_damage", [HUMAN, HURT, `${c}!ENEMY`]),
		[
			"scout",
			"soldier",
			"pyro",
			"demoman",
			"heavy",
			"engineer",
			"sniper",
			"spy",
		]
	),
	[185, rule("ignite", HUMAN)],
	[186, rule("kill", [HUMAN, "spy!SELF,cond;4!SELF!NOT"])],
	...perClass(187, (c) => rule("damage", [HUMAN, HURT, `${c}!SELF`])),
	[196, rule("top_damage", "red!SELF", FREAK)],
	// Round and life totals: the hit that passes the total counts.
	[198, rule("damage", [PLAYER_BOSS, "oneround;2499"], BOSS)],
	[199, rule("daze_end", "alive,red!SELF", BOSS)],
	[201, rule("absorb_damage", HUMAN)],
	[202, rule("absorb_damage", ["red!SELF,blue!ENEMY", "onelife;599"], BOSS)],
	[203, rule("kill", "blue!SELF,red!ENEMY,stimer;1;10", BOSS)],
	[204, rule("distance", "alive,oneround;499")],
	[205, rule("distance", "alive,cond;15!SELF")],
	[207, bossDamage(MELEE)],
	[208, rule("play_time", "alive", FREAK)],
	[209, rule("play_time", "alive", DEATHRUN)],
	[210, rule("play_time", "alive", SLENDER)],
	[211, bossDamage("damagetype;30")],
	[213, bossDamage("damagetype;2")],
	[214, rule("play_time", "alive,onelife;6", FREAK)],
	[216, rule("damage", [HUMAN, HURT, "dist;250;m"])],
	[217, rule("damage", [HUMAN, HURT, "dist;250;m"], FREAK)],
	[218, rule("use_healthkit")],
	[219, rule("use_ammopack")],
	[220, rule("kill_bomb_carrier")],
	[221, rule("destroy_tank")],
	[222, rule("reanimate")],
	[223, rule("daze_end", "alive,red!SELF", BOSS)],
	[224, rule("win_round")],
	[225, rule("heal", "engineer!SELF,sameteam!ENEMY")],
	[226, rule("capture_flag")],
	...perClass(
		227,
		(c) => rule("collect_money", `${c}!SELF`, COOP),
		CLASS_ORDER.slice(1)
	),
	...perClass(236, (c) => bossDamage(`${c}!SELF`)),
	[245, rule("headshot_damage", PLAYER_BOSS, BOSS)],
	[246, bossDamage(EXPLOSIVE)],
	[249, rule("absorb_damage", [HUMAN, "cond;5!SELF"])],
	[250, rule("absorb_damage", [ROBOT, "cond;5!SELF"], COOP)],
	[251, rule("kill_airborne", ROBOT, COOP)],
	[252, rule("reset_bomb", "", MVM)],
	[253, rule("kill_airborne_while", ROBOT, COOP)],
	[255, rule("capture_block")],
	[257, rule("direct_projectile", HUMAN)],
	[262, rule("stomp", PLAYER_BOSS, BOSS)],
	[263, rule("stomp", PLAYER_BOSS, BOSS)],
	...perClass(267, (c) => rule("ff2_defeat_boss", `${c}!SELF`, FREAK)),
	...perClass(276, (c) => rule("win_round", `${c}!SELF`, FREAK)),
	...perClass(287, (c) => rule("play_time", `alive,${c}!SELF`, FREAK)),
	[298, rule("deflect", ROBOT, COOP)],
	[299, rule("deflect", "", "Dodgeball")],
	[300, rule("kill", [ROBOT, "dist;250;m"], MVM)],
	...perClass(301, (c) => rule("top_damage", `red!SELF,${c}!SELF`, FREAK)),
	[310, rule("collect_pirate")],
]);

/**
 * The rule of a quest without a law module, or null when the game has no event
 * for it today (battle calls, REMs, level ups, spent credits, modes that no
 * longer run …): that quest must not be handed out.
 */
export const legacyQuestRule = (legacyId: number): LegacyQuestRule | null =>
	RULES.get(legacyId) ?? null;
