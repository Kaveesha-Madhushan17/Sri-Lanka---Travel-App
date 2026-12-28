"use client";
// Global Live Currency Switcher Context (USD / LKR / EUR / GBP).
// Fetches cached live rates from GET /api/v1/toolkit/rates once on mount,
// persists the traveller's preferred display currency in localStorage, and exposes
// `convertFromUsd()`, `convertFromLkr()`, and `formatPrice()` helpers across the whole app.

import { createContext, useCallback, useContext, useEffect, useMemo, useState } from "react";

import { getExchangeRates, type SupportedCurrency } from "@/lib/api/client";

const STORAGE_KEY = "tour-sri-currency";

const DEFAULT_RATES: Record<SupportedCurrency, number> = {
  USD: 1.0,
  LKR: 300.0,
  EUR: 0.92,
  GBP: 0.79,
};

export const CURRENCY_META: Record<
  SupportedCurrency,
  { code: SupportedCurrency; symbol: string; label: string; flag: string }
> = {
  USD: { code: "USD", symbol: "$", label: "US Dollar", flag: "🇺🇸" },
  LKR: { code: "LKR", symbol: "Rs ", label: "Sri Lankan Rupee", flag: "🇱🇰" },
  EUR: { code: "EUR", symbol: "€", label: "Euro", flag: "🇪🇺" },
  GBP: { code: "GBP", symbol: "£", label: "British Pound", flag: "🇬🇧" },
};

export const CURRENCY_LIST: SupportedCurrency[] = ["USD", "LKR", "EUR", "GBP"];

type CurrencyContextValue = {
  currency: SupportedCurrency;
  setCurrency: (next: SupportedCurrency) => void;
  rates: Record<SupportedCurrency, number>;
  source: "live_api" | "fallback";
  fetchedAt: string | null;
  loading: boolean;
  convert: (amount: number, from: SupportedCurrency, to?: SupportedCurrency) => number;
  formatAmount: (amount: number, from: SupportedCurrency, to?: SupportedCurrency) => string;
};

const CurrencyContext = createContext<CurrencyContextValue | null>(null);

export function CurrencyProvider({ children }: { children: React.ReactNode }) {
  const [currency, setCurrencyState] = useState<SupportedCurrency>("USD");
  const [rates, setRates] = useState<Record<SupportedCurrency, number>>(DEFAULT_RATES);
  const [source, setSource] = useState<"live_api" | "fallback">("fallback");
  const [fetchedAt, setFetchedAt] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    try {
      const saved = localStorage.getItem(STORAGE_KEY) as SupportedCurrency | null;
      if (saved && saved in DEFAULT_RATES) {
        setCurrencyState(saved);
      }
    } catch {
      // ignore storage errors
    }

    getExchangeRates()
      .then((res) => {
        setRates({
          USD: res.rates.USD ?? 1.0,
          LKR: res.rates.LKR ?? 300.0,
          EUR: res.rates.EUR ?? 0.92,
          GBP: res.rates.GBP ?? 0.79,
        });
        setSource(res.source);
        setFetchedAt(res.fetched_at);
      })
      .catch(() => {
        // keep safe baseline rates
      })
      .finally(() => setLoading(false));
  }, []);

  const setCurrency = useCallback((next: SupportedCurrency) => {
    setCurrencyState(next);
    try {
      localStorage.setItem(STORAGE_KEY, next);
    } catch {
      // ignore
    }
  }, []);

  const convert = useCallback(
    (amount: number, from: SupportedCurrency, to: SupportedCurrency = currency) => {
      if (!Number.isFinite(amount)) return 0;
      const fromRate = rates[from] || 1;
      const toRate = rates[to] || 1;
      const amountInUsd = amount / fromRate;
      return amountInUsd * toRate;
    },
    [rates, currency],
  );

  const formatAmount = useCallback(
    (amount: number, from: SupportedCurrency, to: SupportedCurrency = currency) => {
      const converted = convert(amount, from, to);
      const meta = CURRENCY_META[to];
      if (to === "LKR") {
        return `LKR ${Math.round(converted).toLocaleString()}`;
      }
      const rounded = converted >= 100 ? Math.round(converted) : Math.round(converted * 100) / 100;
      return `${meta.symbol}${rounded.toLocaleString(undefined, {
        minimumFractionDigits: converted >= 100 || Number.isInteger(rounded) ? 0 : 2,
        maximumFractionDigits: 2,
      })}`;
    },
    [convert, currency],
  );

  const value = useMemo<CurrencyContextValue>(
    () => ({
      currency,
      setCurrency,
      rates,
      source,
      fetchedAt,
      loading,
      convert,
      formatAmount,
    }),
    [currency, setCurrency, rates, source, fetchedAt, loading, convert, formatAmount],
  );

  return <CurrencyContext.Provider value={value}>{children}</CurrencyContext.Provider>;
}

export function useCurrency(): CurrencyContextValue {
  const ctx = useContext(CurrencyContext);
  if (!ctx) {
    throw new Error("useCurrency must be used within a CurrencyProvider");
  }
  return ctx;
}
