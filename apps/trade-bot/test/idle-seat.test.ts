// Idle seat (#1332): off the game server while there is work, back once it
// has been quiet for IDLE_RESUME_MS.
import { describe, expect, test } from "bun:test";

import { IdleSeat, idleServerGame } from "../src/idle-seat";
import { captureLogger } from "./fixtures";

function makeSeat() {
	let now = 1_000_000;
	let busy = false;
	const calls: [boolean, string][] = [];
	const seat = new IdleSeat({
		busy: () => busy,
		log: captureLogger().logger,
		now: () => now,
		playing: { setAway: (away, reason) => calls.push([away, reason]) },
		resumeMs: 60_000,
		server: "test server",
	});
	return {
		calls,
		seat,
		setBusy: (value: boolean) => {
			busy = value;
		},
		tick: (ms: number) => {
			now += ms;
		},
	};
}

describe("idle seat", () => {
	test("the server address becomes the steam-user game entry", () => {
		expect(idleServerGame(440, "10.0.0.1:27015")).toEqual({
			game_id: 440,
			game_ip_address: 167_772_161,
			game_port: 27_015,
		});
	});

	test("work takes the game off once; quiet brings it back", () => {
		const { calls, seat, tick } = makeSeat();
		seat.check();
		expect(calls).toEqual([]); // nothing to do: stays on the server
		seat.work("offer");
		seat.work("chat");
		expect(calls).toEqual([[true, "offer"]]);
		tick(59_000);
		seat.check();
		expect(calls).toHaveLength(1);
		tick(1000);
		seat.check();
		expect(calls).toEqual([
			[true, "offer"],
			[false, "idle"],
		]);
	});

	test("an offer still being processed keeps the bot away", () => {
		const { calls, seat, setBusy, tick } = makeSeat();
		setBusy(true);
		seat.check();
		tick(120_000);
		seat.check();
		expect(calls).toEqual([[true, "offer"]]);
		setBusy(false);
		tick(30_000);
		seat.check();
		expect(calls).toHaveLength(1);
		tick(30_000);
		seat.check();
		expect(calls.at(-1)).toEqual([false, "idle"]);
	});
});
