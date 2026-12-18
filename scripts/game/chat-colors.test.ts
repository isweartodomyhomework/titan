// Chat colour reset (#747): source pins that keep every chat line on
// Titan_TidyChatLine. The TF2 client draws the hex digits of a colour code
// that ends a line, so a mention at the end of a message read "is AFKFFFFFF".
// The behaviour itself is the live test suite `chatcolors`
// (game/tests/titan-livetest/chatcolors.sp). `bun run game:test`.
import { describe, expect, test } from "bun:test";
import { readFileSync } from "node:fs";
import { join } from "node:path";

const ROOT = join(import.meta.dir, "..", "..");
const SCRIPTING = join(ROOT, "game/tf/addons/sourcemod/scripting");
const read = (path: string) =>
	readFileSync(path, "utf8").replaceAll("\r\n", "\n");

const body = (source: string, signature: string) => {
	const start = source.indexOf(signature);
	expect(start).toBeGreaterThan(-1);
	const end = source.indexOf("\n}\n", start);
	return source.slice(start, end);
};

describe("chat lines end in text, not a colour code", () => {
	const common = read(join(SCRIPTING, "include/titan/common/chat.inc"));
	const stocks = read(join(SCRIPTING, "titan-chat/stocks.sp"));

	test("titan-chat sends every SayText2 line through Titan_TidyChatLine", () => {
		const send = body(stocks, "stock void Chat_SendRaw(");
		expect(send).toContain("Titan_TidyChatLine(line);");
		expect(send).toContain("bf.WriteString(line);");
		expect(body(stocks, "stock void Chat_Reply(")).toContain(
			"Titan_PrintLine(client,"
		);
	});

	test("the shared print helpers go through Titan_PrintLine", () => {
		for (const helper of [
			"stock void Titan_PrintToChat(",
			"stock void Titan_PrintToChatAll(",
			"stock void Titan_PrintPlain(",
			"stock void Titan_PrintPlainAll(",
			"stock void Titan_PrintRemote(",
		]) {
			const code = body(common, helper).slice(helper.length);
			expect(code).toContain("Titan_PrintLine(");
			expect(code).not.toContain("PrintToChat(client");
			expect(code).not.toContain("PrintToChatAll(");
		}
		expect(body(common, "stock void Titan_PrintLine(")).toContain(
			"Titan_TidyChatLine(line);"
		);
	});

	test("a SayText2 line holds 252 bytes", () => {
		expect(common).toContain("#define TITAN_CHAT_LINE_BYTES 253");
	});

	test("a mention resumes the sender's chat paint, else white", () => {
		const mentions = read(join(SCRIPTING, "titan-chat/mentions.sp"));
		const apply = body(mentions, "void Mentions_Apply(");
		expect(apply).toContain(
			'Format(replacement, sizeof(replacement), "%s\\x07%s", replacement, g_Cache[client].chatDye);'
		);
		expect(apply).toContain(
			'Format(replacement, sizeof(replacement), "%s%s", replacement, C_WHITE);'
		);
	});

	test("a !command line shows the styled name", () => {
		// SourceMod still runs a public trigger when the say listener blocks the
		// line (checked on the live server), so titan-chat shows it itself.
		const listener = body(
			read(join(SCRIPTING, "titan-chat/say.sp")),
			"public Action Listener_Say("
		);
		const trigger = listener.slice(listener.indexOf("if (IsChatTrigger())"));
		expect(trigger.indexOf("Say_Broadcast(client, message,")).toBeLessThan(
			trigger.indexOf("bool spoiler")
		);
		expect(trigger).toContain("if (message[0] == '/')");
	});

	test("contract, mission and battle pass notices use the styled name", () => {
		const shared = read(join(SCRIPTING, "titan-quests-law/shared.sp"));
		expect(body(shared, "stock void QL_FormatName(")).toContain(
			"TitanChat_StyledName(client, out, maxlen,"
		);
		expect(body(shared, "stock void QL_PrintItemMessageAll(")).toContain(
			"Titan_PrintLine(client,"
		);
		for (const file of [
			"titan-quests/notices.sp",
			"titan-missions/notices.sp",
			"titan-battlepass/notices.sp",
		]) {
			expect(read(join(SCRIPTING, file))).toContain(
				"char name[TITAN_CHAT_NAME_BYTES];"
			);
		}
	});

	test("the live test suite chatcolors is registered", () => {
		const driver = read(join(ROOT, "game/tests/titan-livetest.sp"));
		expect(driver).toContain('#include "titan-livetest/chatcolors.sp"');
		expect(driver).toContain('"sm_titantest_chatcolors", Command_ChatColors');
		expect(read(join(ROOT, "scripts/game/live/suites.ts"))).toContain(
			'pluginSuite(ctx, "chatcolors", "sm_titantest_chatcolors"'
		);
	});
});
