import assert from "node:assert/strict";
import test from "node:test";
import { acceptPrivacy, bumpKey, currentNotice, noticeKey, readNotice, requestReset } from "../src/local/app-data.ts";

function storage() {
  const values = new Map([
    [noticeKey, currentNotice],
    ["kopia-local.social.v1", "cards"],
    ["kopia.wallet.v2.123", "wallet"],
    ["campusplus.academic.v1.a", "account A"],
    ["campusplus.academic.v1.b", "account B"],
    ["campusnet.user.v1", "user"],
    ["unrelated.setting", "keep"],
  ]);
  return {
    values,
    async getItem(key) {
      return values.get(key) ?? null;
    },
    async setItem(key, value) {
      values.set(key, value);
    },
    async getAllKeys() {
      return [...values.keys()];
    },
    async removeItem(key) {
      values.delete(key);
    },
  };
}

test("ordinary launches and first runs leave saved data intact", async () => {
  const store = storage();
  assert.equal(await readNotice(store, assert.fail), true);
  store.values.delete(noticeKey);
  assert.equal(await readNotice(store, assert.fail), false);
  assert.equal(store.values.get("kopia-local.social.v1"), "cards");
});

test("reset invalidates the notice before reload and removes even late writes at startup", async () => {
  const store = storage();
  let reloads = 0;
  await requestReset(store, async () => {
    reloads++;
    assert.notEqual(store.values.get(noticeKey), currentNotice);
    store.values.set("kopia-local.starred-friends.v1", "queued");
  });
  assert.equal(reloads, 1);
  let clears = 0;
  assert.equal(
    await readNotice(store, async () => {
      clears++;
    }),
    false,
  );
  assert.equal(clears, 1);
  assert.deepEqual([...store.values], [["unrelated.setting", "keep"]]);
  assert.equal(await readNotice(store, assert.fail), false);
});

test("failed secure storage and partial cache deletion can both be retried", async () => {
  const store = storage();
  await requestReset(store, async () => {});
  await assert.rejects(
    readNotice(store, async () => {
      throw Error("locked");
    }),
    /locked/,
  );
  const remove = store.removeItem;
  store.removeItem = async (key) => {
    if (key === "campusplus.academic.v1.b") throw Error("busy");
    await remove(key);
  };
  await assert.rejects(
    readNotice(store, async () => {}),
    /busy/,
  );
  assert.equal(store.values.has("kopia-local.social.v1"), false);
  store.removeItem = remove;
  assert.equal(await readNotice(store, async () => {}), false);
  assert.deepEqual([...store.values], [["unrelated.setting", "keep"]]);
});

test("no restart or deletion if the request cannot be stored", async () => {
  const store = storage();
  store.setItem = async () => {
    throw Error("storage full");
  };
  await assert.rejects(requestReset(store, assert.fail), /storage full/);
  assert.equal(await readNotice(store, assert.fail), true);
});

test("the new notice replaces old consent without touching the collection", async () => {
  const store = storage();
  store.values.set(noticeKey, "accepted");
  assert.equal(await readNotice(store, assert.fail), false);
  await acceptPrivacy(store, false);
  assert.equal(await readNotice(store, assert.fail), true);
  assert.equal(store.values.get(bumpKey), "off");
  assert.equal(store.values.get("kopia-local.social.v1"), "cards");
  await acceptPrivacy(store, true);
  assert.equal(store.values.get(bumpKey), "on");
});

test("a failed privacy preference write cannot authorize a launch", async () => {
  const store = storage();
  store.values.delete(noticeKey);
  store.setItem = async () => {
    throw Error("full");
  };
  await assert.rejects(acceptPrivacy(store, true), /full/);
  assert.equal(await readNotice(store, assert.fail), false);
});

test("failed revocation keeps credentials available and never queues a silent reset", async () => {
  const store = storage();
  await assert.rejects(
    requestReset(store, assert.fail, async () => {
      throw Error("offline");
    }),
    /offline/,
  );
  assert.equal(await readNotice(store, assert.fail), true);
  let revoked = false;
  await requestReset(
    store,
    async () => assert.equal(revoked, true),
    async () => {
      revoked = true;
    },
  );
  assert.equal(await readNotice(store, async () => {}), false);
});
