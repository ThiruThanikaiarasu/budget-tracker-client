import { create } from 'zustand';
import toast from 'react-hot-toast';
import api from '../api/axios';
import useBudgetStore from './budgetStore';
import useFriendStore from './friendStore';
import useAccountStore from './accountStore';

/** One priced line of an itemised bill (sub-category item). */
export interface TransactionItem {
  itemId?: string;
  name: string;
  quantity?: number;
  unit?: string;
  /** Unit within the item's unit group; baseQuantity = quantity × its factor. */
  unitId?: string;
  baseQuantity?: number;
  amount: number;
  /** Category of this line when it differs from the transaction's; absent = same. */
  categoryId?: string;
  /** Who shares this item when split by item: 'user' and/or friend ids. */
  sharedWith?: string[];
}

/** Delivery fee / tax (positive) or discount (negative) on an itemised bill. */
export interface TransactionCharge {
  label: string;
  amount: number;
  /** Category it belongs to when it differs from the transaction's. */
  categoryId?: string;
  /** Applies to the whole bill (delivery, tax, coupon), spread across categories. */
  bill?: boolean;
}

/** A tag group: one name in one calendar month ("YYYY-MM"). */
export interface TagRef {
  _id: string;
  name: string;
  month: string;
}

export interface TagChoice {
  /** Join this existing group. */
  tagId?: string;
  /** Or find/create the group with this name (in `month`, default the entry's month). */
  name?: string;
  month?: string;
}

export interface Transaction {
  _id: string;
  userId: string;
  type: 'income' | 'expense' | 'transfer';
  amount: number;
  /** User's own share of `amount` when split with friends; absent for non-split. */
  personalShare?: number;
  categoryId?: { _id: string; name: string; icon: string };
  accountId?: { _id: string; name: string };
  /** `type` tells a credit-card bill payment (to a credit_card account) from other transfers. */
  toAccountId?: { _id: string; name: string; type?: string };
  /** Populated when a friend paid on behalf of the user. */
  paidByFriendId?: { _id: string; name: string };
  /** Populated when a friend sent this income directly (no tracked debt). */
  receivedFromFriendId?: { _id: string; name: string };
  /** Balance-reconciliation entry ("Clean up · new journey"); excluded from totals. */
  isAdjustment?: boolean;
  /** Itemised breakdown; when present amount = sum(items) + sum(charges). */
  items?: TransactionItem[];
  charges?: TransactionCharge[];
  /** Where it was bought: Swiggy, Amazon, a hotel's name… */
  merchant?: string;
  /** Set on entries a recurring schedule added: "item:<id>" or "category:<id>". */
  recurringKey?: string;
  /** "Passed on": the friend it was forwarded to, and who it came from (free text). */
  passedToFriendId?: { _id: string; name: string };
  passedFrom?: string;
  /** Set on a fund transfer with a friend: who it went to (sent) or came from (received). */
  transferFriend?: { _id: string; name: string; direction: 'sent' | 'received'; repayment?: boolean } | null;
  /** Tag group this entry belongs to (e.g. Rent · 2026-11); see the Tags page. */
  tagId?: TagRef;
  note?: string;
  date: string;
  createdAt: string;
  updatedAt: string;
  /** Present when the transaction was split with friends. */
  split?: {
    paidBy: 'user' | string;
    splits: { friendId: { _id: string; name: string } | string; amount: number }[];
  } | null;
}

interface Pagination {
  page: number;
  limit: number;
  total: number;
  pages: number;
}

export interface TransactionFilters {
  dateFrom?: string;
  dateTo?: string;
  type?: string;
  categoryId?: string;
  accountId?: string;
  search?: string;
  page?: number;
  append?: boolean;
}

interface CreateTransactionData {
  type: 'income' | 'expense';
  amount: number;
  categoryId?: string;
  accountId?: string;
  toAccountId?: string;
  note?: string;
  date: string;
  paidByFriendId?: string;
  receivedFromFriendId?: string;
  splits?: { friendId: string; amount: number }[];
  items?: TransactionItem[];
  charges?: TransactionCharge[];
}

export interface TransactionsSummary {
  totalIncome: number;
  /** Spending only: entries in "Counts as savings" categories are in totalSaved instead. */
  totalExpense: number;
  totalSaved?: number;
  /** Income minus spending minus savings: the cash that's left. */
  net: number;
}

interface TransactionState {
  transactions: Transaction[];
  pagination: Pagination;
  isLoading: boolean;
  isLoadingMore: boolean;
  summary: TransactionsSummary | null;
  fetchTransactions: (filters?: TransactionFilters) => Promise<void>;
  fetchTransactionsSummary: (
    filters?: Pick<TransactionFilters, 'dateFrom' | 'dateTo' | 'type' | 'categoryId' | 'accountId' | 'search'>
  ) => Promise<void>;
  createTransaction: (data: CreateTransactionData) => Promise<void>;
  updateTransaction: (id: string, data: CreateTransactionData) => Promise<void>;
  deleteTransaction: (id: string) => Promise<void>;
  /** Put a transaction in a tag group, or clear it (no choice). Returns the group. */
  setTag: (id: string, choice: TagChoice) => Promise<TagRef | null>;
  cleanupAccounts: (balances: { accountId: string; newBalance: number }[]) => Promise<number>;
}

const useTransactionStore = create<TransactionState>((set) => ({
  transactions: [],
  pagination: { page: 1, limit: 20, total: 0, pages: 0 },
  isLoading: false,
  isLoadingMore: false,
  summary: null,

  fetchTransactions: async (filters) => {
    const append = filters?.append ?? false;
    set(append ? { isLoadingMore: true } : { isLoading: true });
    try {
      const params = new URLSearchParams();
      if (filters?.dateFrom) params.set('dateFrom', filters.dateFrom);
      if (filters?.dateTo) params.set('dateTo', filters.dateTo);
      if (filters?.type) params.set('type', filters.type);
      if (filters?.categoryId) params.set('categoryId', filters.categoryId);
      if (filters?.accountId) params.set('accountId', filters.accountId);
      if (filters?.search) params.set('search', filters.search);
      if (filters?.page) params.set('page', String(filters.page));

      const { data } = await api.get(`/transactions?${params.toString()}`);

      if (append) {
        set((state) => ({
          transactions: [...state.transactions, ...data.transactions],
          pagination: data.pagination,
          isLoadingMore: false,
        }));
      } else {
        set({
          transactions: data.transactions,
          pagination: data.pagination,
          isLoading: false,
        });
      }
    } catch (error: any) {
      set({ isLoading: false, isLoadingMore: false });
      toast.error(error.response?.data?.message || 'Failed to fetch transactions');
    }
  },

  // Income/expense totals for the current filter, computed server-side across
  // every matching transaction — not just whatever pages infinite scroll has
  // loaded into `transactions` so far. Fetch this once per filter/date-range
  // change, never as part of the paginated "load more" flow.
  fetchTransactionsSummary: async (filters) => {
    try {
      const params = new URLSearchParams();
      if (filters?.dateFrom) params.set('dateFrom', filters.dateFrom);
      if (filters?.dateTo) params.set('dateTo', filters.dateTo);
      if (filters?.type) params.set('type', filters.type);
      if (filters?.categoryId) params.set('categoryId', filters.categoryId);
      if (filters?.accountId) params.set('accountId', filters.accountId);
      if (filters?.search) params.set('search', filters.search);

      const { data } = await api.get(`/transactions/summary?${params.toString()}`);
      set({ summary: data.summary });
    } catch {
      // silently fail — header summary is non-critical
    }
  },

  createTransaction: async (txData) => {
    try {
      const { data } = await api.post('/transactions', txData);
      set((state) => ({
        transactions: [data.transaction, ...state.transactions],
        pagination: { ...state.pagination, total: state.pagination.total + 1 },
      }));
      toast.success('Transaction created');
      useBudgetStore.getState().refreshActive();
      useFriendStore.getState().fetchFriends();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to create transaction');
      throw error;
    }
  },

  updateTransaction: async (id, txData) => {
    try {
      const { data } = await api.put(`/transactions/${id}`, txData);
      set((state) => ({
        transactions: state.transactions.map((t) =>
          t._id === id ? data.transaction : t
        ),
      }));
      toast.success('Transaction updated');
      useBudgetStore.getState().refreshActive();
      useFriendStore.getState().fetchFriends();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to update transaction');
      throw error;
    }
  },

  setTag: async (id, choice) => {
    try {
      const { data } = await api.patch(`/transactions/${id}/tag`, choice);
      set((state) => ({
        transactions: state.transactions.map((t) =>
          t._id === id ? { ...t, tagId: data.tag ?? undefined } : t
        ),
      }));
      return (data.tag as TagRef | null) ?? null;
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to save tag');
      throw error;
    }
  },

  deleteTransaction: async (id) => {
    try {
      await api.delete(`/transactions/${id}`);
      set((state) => ({
        transactions: state.transactions.filter((t) => t._id !== id),
        pagination: { ...state.pagination, total: state.pagination.total - 1 },
      }));
      toast.success('Transaction deleted');
      useBudgetStore.getState().refreshActive();
      useFriendStore.getState().fetchFriends();
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Failed to delete transaction');
    }
  },

  cleanupAccounts: async (balances) => {
    try {
      const { data } = await api.post('/transactions/cleanup', { balances });
      // Balances, history and budgets all shifted — refetch the affected stores.
      await useAccountStore.getState().fetchAccounts();
      await useTransactionStore.getState().fetchTransactions();
      useBudgetStore.getState().refreshActive();
      toast.success(
        data.count > 0
          ? `Cleaned up ${data.count} account${data.count > 1 ? 's' : ''}`
          : 'All balances already up to date'
      );
      return data.count as number;
    } catch (error: any) {
      toast.error(error.response?.data?.message || 'Clean up failed');
      throw error;
    }
  },
}));

export default useTransactionStore;
