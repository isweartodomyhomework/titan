# Slender Fortress (vendored source)

Slender Fortress Modified Versions by Mentrillum (Kenzzer, KitRifty), GPL-3.0 (`LICENSE`), for the
Slender Fortress mode of the Multi-Mod server (titantf/titan#43).

| Part | Version | Upstream | Files here |
|---|---|---|---|
| Slender Fortress | 1.8.0 Alpha 2.73d, tag `v1.8.0alpha2.73d` (commit 7bc3ade0), the newest release | https://github.com/Mentrillum/Slender-Fortress-Modified-Versions | `sf2.sp`, `sf2/`, `include/sf2.inc`, `include/sf2/` |
| CBaseNPC includes | 1.15.4.126 | https://github.com/TF2-DMB/CBaseNPC | `include/cbasenpc.inc`, `include/cbasenpc/` |
| CollisionHook include | 1.4.0.102 | https://github.com/voided/CollisionHook | `include/collisionhook.inc` |
| More Colors include | 1.9.1 (commit 5fd5e7a) | https://github.com/DoctorMcKay/sourcemod-plugins | `include/morecolors.inc` |

The SF2 files are the release's `addons/sourcemod/scripting`, unchanged except one line taken from
upstream master after the release (286b382, 29 Aug 2025): `sf2/npc.sp` creates the boss with
`new CBaseNPC()`, as the CBaseNPC 1.15 include expects.

Built by `game/scripts/compile-sf2.sh` (CI and `game/server/setup-addons.sh`), never from
`server/plugins/*.sp` like the other server plugins. The extension builds the includes belong to are
pinned by sha256 in `setup-addons.sh`; the extension, include and gamedata versions move together.

What it needs on the server, all required (the plugin does not load without them):

- extensions: TF2Items (`game/vendor/lock.json`), CBaseNPC and CollisionHook (`setup-addons.sh`),
  DHooks, SDKHooks, SDKTools and ClientPrefs (in SourceMod 1.12);
- plugins: `tf2attributes` (`TITAN_MODE=x1000`, `setup.sh`) and `nativevotes` (`TITAN_HUB_PLUGINS`);
- gamedata `sf2.txt`, `cbasenpc.txt`, `collisionhook.txt`, `tf2.items.txt`, `tf2.attributes.txt`.

SteamWorks and SteamTools are optional (the game description); the `store` includes are not used.
