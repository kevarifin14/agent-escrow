export type AgentRole = "buyer" | "seller" | "judge";
export type EventType = "thinking" | "action" | "message" | "tx" | "status";

export interface EscrowEvent {
  agent: AgentRole;
  type: EventType;
  content: string;
  txHash?: string;
  timestamp: number;
}

export interface WalletInfo {
  name: string;
  address: string;
  chain: string;
}

export interface BalanceInfo {
  token: string;
  amount: string;
  symbol: string;
}
