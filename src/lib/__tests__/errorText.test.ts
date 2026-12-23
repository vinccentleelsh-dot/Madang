import { test } from "node:test";
import assert from "node:assert/strict";
import { errorText } from "../errorText";

test("원인까지 따라가고 쿼리 값과 DB 주소는 지움", () => {
  const cause = Object.assign(new Error("column \"x\" does not exist"), { code: "42703" });
  const e = new Error('Failed query: select "x" from "t" where "id" = $1\nparams: secret-user-id', { cause });
  const t = errorText(e);
  assert.match(t, /Failed query: select "x"/);
  assert.match(t, /42703: column "x" does not exist/);
  assert.doesNotMatch(t, /secret-user-id/);
  assert.equal(errorText(new Error("at postgres://u:p@h/db")), "Error: at [url]");
  assert.equal(errorText(null), "");
  assert.equal(errorText("boom"), "boom");
});
