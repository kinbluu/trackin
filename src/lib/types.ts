export type Direction = "in" | "out";

export type Tx = {
  id: string;
  date: string;
  time?: string;
  amount: number;
  direction: Direction;
  merchant: string;
  category: string;
  internal: boolean;
  transferOverride?: boolean;
  source: string;
  raw?: string;
  pairId?: string;
  createdAt: number;
  updatedAt: number;
};

export type Budgets = Record<string, number>;

export type Settings = {
  countInternal: boolean;
  sourceKeywords: Record<string, string>;
  ownAccounts: string[];
  gmailQuery: string;
};

export type State = {
  tx: Tx[];
  budgets: Budgets;
  settings: Settings;
};

export type Draft = Omit<Tx, "id" | "createdAt" | "updatedAt">;
