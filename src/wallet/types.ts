export type WalletUser = {
  id: string;
  fullName: string;
  email: string;
};

export type WalletSession = {
  serverUrl: string;
  connectionId: string;
  sessionToken: string;
  user: WalletUser;
};

export type WalletAccount = {
  id: string;
  remoteAccountId: number;
  affiliationName: string;
  personName?: string;
  personType?: string;
  balance: number;
  currency: string;
  status?: string;
  hidesBalance: boolean;
  activities: WalletActivity[];
};

export type WalletActivity = {
  paymentId?: string;
  id: string;
  title: string;
  amount: number;
  date: number;
  category?: string;
};

export type CampusCard = {
  id: string;
  number: string;
  matriculationNumber?: string;
  status?: string;
  type?: string;
  affiliation: string;
  personName?: string;
  validUntil?: string;
  libraryId?: string;
};

export type TerminalPayment = Pick<
  PaymentReceipt,
  "paymentId" | "merchant" | "paidAt" | "currency" | "amount" | "outcome"
>;

export type WalletSnapshot = {
  terminalPayments?: TerminalPayment[];
  cards?: CampusCard[];
  accounts: WalletAccount[];
  selectedAccountId?: string;
};

export type PaymentReceipt = {
  paymentId: string;
  reference: string;
  merchant: string;
  amount?: number;
  currency: string;
  detailAvailable: boolean;
  outcome: "paid" | "completed";
  paidAt: number;
};

export function isWalletSession(value: unknown): value is WalletSession {
  if (typeof value !== "object" || value === null) return false;
  const session = value as Partial<WalletSession>;
  return (
    typeof session.sessionToken === "string" &&
    /^[A-Za-z0-9_-]{32,256}$/.test(session.sessionToken) &&
    typeof session.connectionId === "string" &&
    /^[a-f0-9-]{36}$/i.test(session.connectionId) &&
    typeof session.serverUrl === "string" &&
    validOrigin(session.serverUrl) &&
    typeof session.user === "object" &&
    session.user !== null &&
    typeof session.user.id === "string" &&
    typeof session.user.fullName === "string" &&
    typeof session.user.email === "string"
  );
}

export type CampusCardImage = {
  uri: string;
  width: number;
  height: number;
  updatedAt: number;
};
export type CampusCardLayout = {
  front?: CampusCardImage;
  back?: CampusCardImage;
  logo?: CampusCardImage;
};

export type CardValidation = {
  valid: boolean;
  status: "active" | "expired" | "notYetValid" | "needsActivation" | "inactive";
  checkedAt: number;
  validUntil?: string;
};

export function httpsUrl(value: string) {
  if (!/^https:\/\/[^/?#@\s\\]+(?:\/[^?#\s\\]*)?$/i.test(value))
    throw new Error("Enter an HTTPS address without credentials, query or fragment.");
  const url = new URL(value);
  if (!url.hostname || url.username || url.password) throw new Error("Invalid server address.");
  return url;
}
export function serverOrigin(value: string) {
  const clean = value.trim();
  const url = httpsUrl(clean);
  if (
    clean
      .replace(/^https:\/\//i, "")
      .replace(/\/$/, "")
      .includes("/") ||
    url.pathname !== "/"
  )
    throw new Error("Use only the server origin, e.g. https://wallet.example.org");
  return url.origin;
}
function validOrigin(value: string) {
  try {
    return serverOrigin(value) === value;
  } catch {
    return false;
  }
}

export type WalletFriend = {
  id: string;
  fullName: string;
  emailHint: string;
  email?: string;
  connected?: boolean;
};

export type BalanceShareMode = "once" | "day" | "week" | "month";

export type BalanceShareGrant = {
  id: string;
  ownerId: string;
  ownerName: string;
  recipientId: string;
  recipientName: string;
  mode: BalanceShareMode;
  status: "active" | "processing" | "uncertain" | "consumed" | "revoked" | "expired";
  usedCount: number;
  createdAt: string;
  expiresAt: string;
};
