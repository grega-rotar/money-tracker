export interface Account {
  id: string;
  name: string;
  currency: string;
  openingBalance: number;
  balance: number;
  bankConnectionId: string | null;
}
