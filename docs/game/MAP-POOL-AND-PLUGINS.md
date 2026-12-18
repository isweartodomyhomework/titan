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
