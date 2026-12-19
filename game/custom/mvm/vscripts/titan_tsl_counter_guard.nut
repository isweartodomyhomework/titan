// titantf/titan#905: koth_trainsawlaser's kill counter (tsl_counter.nut, packed in the map) on the
// MvM server. Run by map-cfg/koth_trainsawlaser.cfg on every load of the map.
//
// The counter's logic_script registers a death handler with __CollectGameEventCallbacks each time it
// spawns and removes it only on scorestats_accumulated_update, the end of a normal round. In Attack on
// Teufort every wave or mission restart respawns the entity and that event never fires, so the old
// handlers stay. Their entity is gone, `self.GetName()` fails, and every death printed
// "AN ERROR HAS OCCURRED [Accessed null instance]" once per old handler.
//
// The guard keeps only the newest counter handler: when a counter registers, the older ones leave the
// event lists and the root table (where the map's own cleanup would have deleted them). Nothing of
// the map runs here, and every other script's handlers are left alone.

if (!("TitanTslGuard" in getroottable()))
{
	::TitanTslGuard <-
	{
		collect = ::__CollectGameEventCallbacks

		// A scope of tsl_counter.nut: both of its event handlers, compiled from that file.
		function IsCounter(scope)
		{
			if (typeof scope != "table" || !("OnGameEvent_player_death" in scope)
				|| !("OnGameEvent_scorestats_accumulated_update" in scope))
				return false
			local fn = scope.OnGameEvent_player_death
			if (typeof fn != "function")
				return false
			local src = fn.getinfos().src
			return typeof src == "string" && src.find("tsl_counter") != null
		}

		// The counter handlers that get player_death now, oldest first.
		function Counters()
		{
			local found = []
			if (!("GameEventCallbacks" in getroottable()) || !("player_death" in ::GameEventCallbacks))
				return found
			foreach (scope in ::GameEventCallbacks.player_death)
				if (scope != null && IsCounter(scope))
					found.append(scope)
			return found
		}

		function Retire(old)
		{
			foreach (event, list in ::GameEventCallbacks)
				for (local i = list.len() - 1; i >= 0; i--)
					if (list[i] == old)
						list.remove(i)
			local keys = []
			foreach (key, value in getroottable())
				if (value == old)
					keys.append(key)
			foreach (key in keys)
				delete getroottable()[key]
		}
	}

	::__CollectGameEventCallbacks <- function(scope)
	{
		if (::TitanTslGuard.IsCounter(scope))
			foreach (old in ::TitanTslGuard.Counters())
				if (old != scope)
					::TitanTslGuard.Retire(old)
		::TitanTslGuard.collect(scope)
	}
}

// The counter of this map load registered before the map config ran: keep the newest one only.
local counters = ::TitanTslGuard.Counters()
for (local i = 0; i < counters.len() - 1; i++)
	::TitanTslGuard.Retire(counters[i])
printl("titan_tsl_counter_guard: on, " + counters.len() + " kill counter handler(s) at load")
