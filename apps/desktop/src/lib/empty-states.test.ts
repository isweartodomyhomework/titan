/// <reference types="bun" />
import { expect, test } from "bun:test";

import { NO_PACKS } from "./empty-states";

const SENTENCE = /^No content packs yet\. .+\.$/u;

test("the empty list text is a sentence", () => {
	expect(NO_PACKS).toMatch(SENTENCE);
});
