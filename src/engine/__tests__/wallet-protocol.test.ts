import { transactions } from "../../wallet/transactions";
import test from "node:test";
import assert from "node:assert/strict";
import { isWalletSession, serverOrigin } from "../../wallet/types";
import {
  redirectUri,
  parseConfig,
  parseLayout,
  parseReceipt,
  parseValidation,
  parseWallet,
  walletTransport,
  WalletAuthorizationExpiredError,
} from "../../wallet/protocol";
test("mobile wallet uses the registered root callback without a path", () => {
  assert.equal(redirectUri, "constructors://");
});

const session = {
  serverUrl: "https://wallet.example.org",
  connectionId: "11111111-2222-4333-8444-555555555555",
  sessionToken: "x".repeat(43),
  user: { id: "me", email: "me@example.org", fullName: "Card User" },
};

test("only explicit HTTPS origins and newly bound sessions are usable", () => {
  assert.equal(serverOrigin(" HTTPS://Wallet.example.org:443/ "), session.serverUrl);
  for (const address of [
    "",
    "http://example.org",
    "https://foo@example.org",
    "https://example.org?x=1",
    "https://example.org/#",
    "https://example.org/api",
    "https://example.org/../",
    "https://x\\@example.org",
  ])
    assert.throws(() => serverOrigin(address));
  assert.equal(isWalletSession(session), true);
  assert.equal(isWalletSession({ ...session, serverUrl: undefined }), false);
  assert.equal(isWalletSession({ ...session, connectionId: undefined }), false);
});
test("no cookies, redirects or cross-server wallet credentials", async () => {
  let count = 0;
  const request = walletTransport(async (input, init) => {
    count++;
    assert.equal(String(input), session.serverUrl + "/v1/wallet/wallet");
    assert.equal(init?.credentials, "omit");
    assert.equal(init?.redirect, "error");
    assert.equal(new Headers(init?.headers).get("authorization"), "Bearer " + session.sessionToken);
    return Response.json({ sessionToken: session.sessionToken, data: { accounts: [] } });
  });
  await assert.rejects(request("https://other.example.org", "wallet", { session }), /changed/);
  assert.equal(count, 0);
  assert.deepEqual(parseWallet((await request(session.serverUrl, "wallet", { session })).data).accounts, []);
  assert.equal(count, 1);
});
test("expired sessions, redirects and ambiguous payments fail closed", async () => {
  const expired = walletTransport(async () => new Response(null, { status: 401 }));
  await assert.rejects(expired(session.serverUrl, "wallet", { session }), WalletAuthorizationExpiredError);
  const redirect = walletTransport(async () => Response.redirect("https://wrong.example.org"));
  await assert.rejects(redirect(session.serverUrl, "wallet", { session }));
  let calls = 0;
  const pay = walletTransport(async () => {
    calls++;
    throw Error("offline");
  });
  await assert.rejects(pay(session.serverUrl, "pay", { session, body: { qrPayload: "test" } }), /Do not retry/);
  assert.equal(calls, 1);
});
test("reject unsafe login pages, remote card images, invalid balances and unconfirmed receipts", () => {
  const config = {
    version: 1,
    clientId: "wallet",
    scopes: ["openid"],
    authorizationEndpoint: "https://login.example.org/authorize",
  };
  assert.deepEqual(parseConfig(config).scopes, ["openid"]);
  assert.throws(() => parseConfig({ ...config, authorizationEndpoint: "http://login.example.org" }));
  assert.throws(() =>
    parseLayout({ front: { uri: "https://example.org/card.png", height: 123, width: 123, updatedAt: 1 } }),
  );
  assert.throws(() => parseWallet({ accounts: [{ balance: "invalid" }] }));
  assert.throws(() => parseReceipt({ outcome: "pending" }));
  assert.throws(() => parseValidation({ status: "expired", valid: true, checkedAt: 1 }));
});

test("confirmed QR operations are unique and do not invent a charge or alter the printer ledger", () => {
  const account = {
    id: "a",
    remoteAccountId: 1,
    affiliationName: "Campus",
    balance: 10,
    currency: "EUR",
    hidesBalance: false,
    activities: [{ id: "ledger", paymentId: "posted", title: "Cafe", amount: -2, date: 50 }],
  };
  const item = {
    paymentId: "qr",
    outcome: "completed" as const,
    merchant: "Campus terminal",
    currency: "EUR",
    paidAt: 100,
  };
  const snapshot = parseWallet({
    accounts: [account],
    terminalPayments: [
      item,
      item,
      { ...item, paymentId: "posted" },
      { ...item, paymentId: "paid", outcome: "paid", amount: 3, paidAt: 99 },
    ],
  });
  const rows = transactions(account, snapshot.terminalPayments);
  assert.deepEqual(
    rows.map((row) => [row.id, row.amount]),
    [
      ["terminal:qr", undefined],
      ["terminal:paid", -3],
      ["ledger", -2],
    ],
  );
  assert.equal(account.activities.length, 1);
  assert.equal(account.balance, 10);
  assert.equal(transactions(account).length, 1);
  for (const outcome of ["processing", "rejected", "authorized", "failed", "aborted", "expired"]) {
    assert.throws(() => parseWallet({ accounts: [account], terminalPayments: [{ ...item, outcome }] }));
  }
});

test("clearing a linked wallet needs the server's 204 confirmation", async () => {
  const request = walletTransport(async () => Response.json({ data: null, sessionToken: session.sessionToken }));
  await assert.rejects(request(session.serverUrl, "session", { session, remove: true }), /Unconfirmed/);
});
