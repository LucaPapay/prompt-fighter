import assert from "node:assert/strict";
import { test } from "node:test";
import { isMine, sectors } from "../../shared/wheel.ts";
import { spinWheel } from "./wheel.ts";

test("90% of draws give a challenge and each mine is equally likely to affect either player", () => {
  // Enumerate all equally likely draws instead of sampling random spins.
  const draws = Array.from({ length: 40 }, (_, ticket) => spinWheel(0, (limit) => {
    const pick = ticket % limit;
    ticket = Math.floor(ticket / limit);
    return pick;
  }));
  assert.equal(draws.filter((wheel) => !wheel.target).length, 36);
  for (const rule of sectors) {
    const results = draws.filter((wheel) => wheel.rule === rule);
    if (isMine(rule)) assert.deepEqual(results.map((wheel) => wheel.target).sort(), ["A", "B"]);
    else assert.equal(results.length, 9);
  }
});
