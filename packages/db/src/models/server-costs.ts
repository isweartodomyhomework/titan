// What the game servers really cost, and the exchange rates that turn every
// payment into one currency (titantf/titan#954).
//
// `server_cost_months`: one row per UTC month ("2026-12"), written by the
// server-cost-sync job from Azure Cost Management: the cost billed so far,
// the month-end forecast and the cost of each game-server machine. The Play
// page card and the Titan+ goal read the current month's row; older rows stay
// as the history of what each month cost.
//
// `fx_rates`: one row per UTC day, the reference rates of that day (units of
// a currency per 1 USD). A payment in another currency is counted at the
// rate of its own day, or the latest day before it.
import { type InferSchemaType, Schema } from "mongoose";

import { defineModel } from "../lib/model";

/** One game-server machine and what it cost this month. */
const serverCostMachineSchema = new Schema(
	{
		/** Cost so far this month, cents of the row's currency. */
		cents: { default: 0, min: 0, type: Number },
		/** Azure region of the machine ("southeastasia"). */
		location: { default: "", type: String },
		/** Azure name of the virtual machine. */
		name: { required: true, type: String },
		/** Public addresses of the machine: how it is matched to game servers. */
		publicIps: { default: [], type: [String] },
		/** Game servers (GameServer ids) whose address points at this machine. */
		serverIds: { default: [], type: [String] },
	},
	{ _id: false }
);

const serverCostMonthSchema = new Schema(
	{
		/** Cost billed so far this month, cents of `currency`. */
		actualCents: { default: 0, min: 0, type: Number },
		/** Currency Azure bills in, upper-case ISO 4217 ("USD"). */
		currency: { default: "USD", type: String },
		/** When the figures were read from Azure. */
		fetchedAt: { required: true, type: Date },
		/** Month-end forecast (billed so far plus the rest), cents of `currency`. */
		forecastCents: { default: 0, min: 0, type: Number },
		machines: { default: [], type: [serverCostMachineSchema] },
		/** UTC month, "YYYY-MM". */
		month: { required: true, type: String, unique: true },
		/** Cost of shared resources (network, storage) no machine owns. */
		sharedCents: { default: 0, min: 0, type: Number },
	},
	{ collection: "server_cost_months", timestamps: true }
);

export const ServerCostMonthModel = defineModel(
	"ServerCostMonth",
	serverCostMonthSchema
);
export type ServerCostMonth = InferSchemaType<typeof serverCostMonthSchema>;

const fxRateSchema = new Schema(
	{
		/** UTC day, "YYYY-MM-DD". */
		day: { required: true, type: String, unique: true },
		/** Units of each currency per 1 USD, upper-case codes ({ SGD: 1.29 }). */
		perUsd: { default: () => ({}), type: Map, of: Number },
		/** Where the rates come from ("ecb" via frankfurter.dev). */
		source: { default: "ecb", type: String },
	},
	{ collection: "fx_rates", timestamps: true }
);

export const FxRateModel = defineModel("FxRate", fxRateSchema);
export type FxRate = InferSchemaType<typeof fxRateSchema>;
