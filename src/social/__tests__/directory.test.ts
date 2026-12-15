import assert from "node:assert/strict";
import test from "node:test";
import { findFriends, indexFriends, printNumber } from "../directory";
const directory = indexFriends([
  { id: "demo:2", name: "Anna Drew", major: "Computer Science" },
  { id: "a", name: "Inés Lara", year: "2027", college: "Krupp", instagram: "ines_l" },
  { id: "b", name: "Amelia Reid", major: "Computer Science" },
  { id: "c", name: "Amelia Reid", major: "Physics" },
]);
const saved = new Set(["a", "c"]);
test("directory keeps distinct namesakes and puts actual friends before demo profiles", () => {
  assert.deepEqual(
    findFriends(directory, "", false, saved).map((c) => c.id),
    ["b", "c", "a", "demo:2"],
  );
});
test("search supports multiple fields, handles, accented names and favourites", () => {
  for (const term of ["Ines", "  27  KRUPP  ", "@ines_L"])
    assert.equal(findFriends(directory, term, false, saved)[0]?.id, "a");
  assert.deepEqual(
    findFriends(directory, "amel", true, saved).map((c) => c.id),
    ["c"],
  );
  assert.equal(findFriends(directory, "science", false, saved).length, 2);
  assert.equal(findFriends(directory, "science", true, saved).length, 0);
  assert.deepEqual(findFriends([], "", false, saved), []);
});

test("print numbers belong to a profile independently of the visible position", () => {
  assert.equal(printNumber("demo:47"), "048");
  assert.equal(printNumber("demo:0"), "001");
  const [chose] = findFriends(directory, "science", false, saved);
  assert.equal(printNumber(chose!.id), printNumber("b"));
  assert.notEqual(printNumber("b"), printNumber("c"));
});
