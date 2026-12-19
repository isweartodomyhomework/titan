# Map pools and the plugin switch on the game servers

How `titan-server` follows what staff set in the admin panel for one server
(titantf/titan#690). The website side is `GET /maps/pool`, `GET /plugins/wanted`
and `POST /plugins/report` in `/api/game/v1`.

## Map pool (`titan-server/mappool.sp`, `titan-server/mapvotes.sp`)

- Read 20 s after a map starts and every 5 minutes. `pool: null` means the server
  uses its own files again.
- The pool's maps, in order, become the map cycle file (`mapcyclefile`, below
  `cfg/`). The missions that are off go to `data/titan_missions_off.txt` for
  `titan-mvm`.
- Ultimate Mapchooser (Multi-Mod): each pool entry with a `group` goes into that
  vote group of every UMC map list named by `sm_umc_am/endvote/nominate/rtv/vc_cyclefile`.
  A group the server already had keeps its options (`maps_invote`,
  `default_min_players`) and each map its own keys (`display`); a new group is
  voted on (`maps_invote 1`). Entries without a group stay in the map cycle only.
- Every file written here starts with `// titan map pool <id> version <revision>`.
  The server's own file is kept next to it as `<file>.own`, byte for byte, and is
  put back when the pool is taken away.
- A map name, mission or group the server cannot use changes nothing. Group names
  may not hold `"`, `{`, `}`, `\` or `/` (KeyValues reads `/` as a path), nor
  start or end with a space; the website should refuse them too.
- Log lines: `Map pool: N maps written to ...`, `Map pool: N maps in vote groups
  written to ...`, `Map pool: ... is the server's own map list again`.

## Plugin report and switch (`titan-server/plugins.sp`, `titan-server/pluginreport.sp`)

- 15 s after a map starts, the server reads `GET /plugins/wanted` and then posts
  `{plugins, revision}`: every plugin SourceMod has (`running` or `failed` with its
  error), each file SourceMod could not load (from the `Errors:` part of
  `sm plugins list`), and each file it switched off (`disabled`, with the name and
  version it had). At most 150 entries; a file name the website does not take is
  left out and logged.
- The off list is read again every 5 minutes. Changes happen at the map end, never
  during a round: an off file moves from `plugins/` to `plugins/disabled/` (also
  off after a restart), and a file this server moved comes back when it is no
  longer off. SourceMod unloads and loads them at the map change; the next map
  start checks that it did.
- Never switched: the core plugins (`titan-api`, `titan-server`, `titan-admin`,
  `admin-flatfile`, `basecommands`, `basebans`, `stac`) and files that already are
  under `disabled/`. A file is never overwritten.
- What this server moved is kept in `data/titan_plugins_moved.txt`.
- The report needs `TitanAPI_Post` (titan-api): one call with a JSON body, no
  outbox and no retry; offline, the callback gets `httpStatus` 0.
- Log lines: `Plugins: reported N plugins (switch revision R)`,
  `Plugins: <file> is off`, `Plugins: <file> is on again`.

## Server templates

A server template is a map pool, a plugin pack (plugin files on or off),
settings and mode packs, kept as one under Servers > Templates
(`/admin/servers/templates`, staff API `/api/servers/admin/templates`). Admins
make, edit, assign and restore templates; moderators can look. Every change is
in the staff audit log, and every save is a version that can be taken back.

- A server is on one template at most. Assigning it to a template moves it off
  the one it was on.
- An edit, a restore or a new server list reaches the servers at their next map
  change, never during a round. The revision goes up by one with every save.
- The template's pool wins over the pool staff gave the server itself; a
  template without a pool leaves the server on its own pool or rotation file.
  On the Map pools page such a server shows "From template <name>", and its
  pool cannot be chosen there.
- A plugin the template has off is off on every server of it: it is added to
  the server's `off` list in `GET /plugins/wanted`, and the Plugins page shows
  it as off by the template, with no switch. Core plugins and names below
  `disabled/` are never off. "Fill from a server's last plugin report" puts
  every file the server reported in the template as on.
- Settings and mode packs: the template's settings come right after those for
  all servers, and its mode packs replace the server's own packs.
- A pool or a mode pack a template uses cannot be deleted, and a template with
  servers cannot be deleted.
- The list shows each server as `Running rN` (its last plugin report names this
  template and revision), `rN at next map change` or `No report yet`.

What the game API gives (`TemplateRef = {id, name, revision}`):

- `GET /maps/pool` and `GET /plugins/wanted` add `template: TemplateRef | null`.
  The `revision` of `/plugins/wanted` changes whenever its `off` list does, a
  template edit included.
- `POST /plugins/report` takes an optional `template: {id, revision} | null`:
  what the server applied at this map start.
- `GET /configs/current?map=<map name>` (ETag and 304, a rate limit per server):
  `{template, settings: [{name, value}], plugins: [{name, on}]}`. `plugins` holds
  only what a mode pack or a map line decides; what holds for the whole server
  is in `/plugins/wanted`. With no template and nothing set the answer is
  `{template: null, settings: [], plugins: []}`.

On the game server (`titan-server/template.sp`):

- Reads `template` from `/maps/pool` and `/plugins/wanted`.
- Calls `GET /configs/current?map=<map>` after the map configs ran and applies
  the settings and the per-map plugins. All of it is undone at the map end;
  `sv_cheats` and `rcon*` are never applied.
- Sends `template: {id, revision}`, or `null`, in `POST /plugins/report`.
- A template change shows one chat line and applies at the next map change.
- Log lines: `Template: <name> rN ...`,
  `Plugins: reported N plugins (switch revision R, template <id> rN)`.
