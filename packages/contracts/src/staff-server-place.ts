/**
 * Who a game server is on the staff lists (Builds, Plugins, Map pools,
 * Configs, Hosts; titantf/titan#951): the same registry row as the public
 * server list, so a server reads the same everywhere.
 */
export interface StaffServerPlace {
	/** `host:port` players connect to (the alias when that is a host). */
	address: string;
	/** Registry country code (`HK`, `US`, `DE`, ...); "" when nobody set one. */
	countryId: string;
	/** Flag picture code when it differs from the country; "" = the country's. */
	flagId: string;
	/** Display name ("titan.tf HK 2 | MvM"); the address when it has none. */
	name: string;
	/** Browser region (`HK`, `US`, `EU`, ...), from the country unless picked. */
	region: string;
}
