"use client";

import { createContext, useCallback, useContext, useMemo, useSyncExternalStore } from "react";
import { PrivyProvider, useAddFunds, usePrivy } from "@privy-io/react-auth";
import { useExportWallet, useSignAndSendTransaction, useSignMessage, useWallets } from "@privy-io/react-auth/solana";
import { createSolanaRpc, createSolanaRpcSubscriptions, getBase58Decoder } from "@solana/kit";
import { privyChain, publicConfig, publicWsUrl } from "@/lib/config";
import { isExpiredBlockhash, PaymentWindowClosedError } from "@/lib/client/tx-errors";
import { cardTopUpOptions, type CardMethod, type TopUpCurrency } from "@/lib/card-topup";

/**
 * One wallet surface for the whole app. Screens never import Privy directly,
 * so the approve sheet, send and cash-out flows all sign the same way.
 *
 * Splash never sees a key: signing happens inside Privy's embedded wallet,
 * and "export key" opens Privy's own modal.
 */
export type SignInMethod = "google" | "apple" | "email" | "passkey";

export interface SplashWallet {
  /** False when NEXT_PUBLIC_PRIVY_APP_ID is not set in this deployment. */
  configured: boolean;
  ready: boolean;
  authenticated: boolean;
  address: string | null;
  userId: string | null;
  signInMethods: string[];
  /** Opens sign-in. Given a SignInMethod, the sheet shows only that one (Welcome's buttons); click events are ignored. */
  login: (method?: unknown) => void;
  logout: () => Promise<void>;
  /** Sign and send a compiled transaction (wire bytes). Returns the base58 signature. */
  signAndSend: (wireTransaction: Uint8Array, opts?: { sponsor?: boolean }) => Promise<string>;
  signMessage: (message: Uint8Array) => Promise<Uint8Array>;
  exportKey: () => Promise<void>;
  /**
   * Buy USDC with a debit card, Apple Pay or Google Pay through Privy's fiat
   * onramp, straight to this wallet. The card provider handles the card and the
   * ID check. Resolves when the provider has the payment; rejects if closed.
   */
  addFundsWithCard: (opts: { method: CardMethod; currency: TopUpCurrency; amount: number }) => Promise<"submitted" | "confirmed">;
}

/** What a user sees when sign-in isn't configured; the setting's name goes to the console in development only. */
export const SIGN_IN_UNAVAILABLE = "Sign-in isn't available right now. Try again in a few minutes.";
function signInUnavailable(): Error {
  if (process.env.NODE_ENV !== "production") console.error("Sign-in isn't set up here: NEXT_PUBLIC_PRIVY_APP_ID is empty.");
  return new Error(SIGN_IN_UNAVAILABLE);
}

const notConfigured: SplashWallet = {
  configured: false,
  ready: true,
  authenticated: false,
  address: null,
  userId: null,
  signInMethods: [],
  login: () => {},
  logout: async () => {},
  signAndSend: async () => {
    throw signInUnavailable();
  },
  signMessage: async () => {
    throw signInUnavailable();
  },
  exportKey: async () => {},
  addFundsWithCard: async () => {
    throw signInUnavailable();
  },
};

const WalletContext = createContext<SplashWallet>(notConfigured);

/**
 * Watch-only test wallet for end-to-end tests (tests/e2e). Playwright sets
 * `window.__SPLASH_WATCH_WALLET__` to a public address before the page loads.
 * It is honoured only on devnet when Privy isn't configured, and it can't
 * sign anything: it shows the signed-in screens for an address, like a block
 * explorer would, and every signature request fails with "no money moved".
 */
export const WATCH_WALLET_GLOBAL = "__SPLASH_WATCH_WALLET__";
const BASE58_ADDRESS = /^[1-9A-HJ-NP-Za-km-z]{32,44}$/;
const noSubscribe = () => () => {};

function readWatchWallet(): string | null {
  if (publicConfig.privyAppId || publicConfig.cluster !== "devnet") return null;
  const v = (window as unknown as Record<string, unknown>)[WATCH_WALLET_GLOBAL];
  return typeof v === "string" && BASE58_ADDRESS.test(v) ? v : null;
}

const WATCH_ONLY_ERROR = "This is a watch-only test wallet. It can't sign, so no money moved.";

function watchOnlyWallet(address: string): SplashWallet {
  return {
    configured: true,
    ready: true,
    authenticated: true,
    address,
    userId: `watch:${address}`,
    signInMethods: [],
    login: () => {},
    logout: async () => {},
    signAndSend: async () => {
      throw new Error(WATCH_ONLY_ERROR);
    },
    signMessage: async () => {
      throw new Error(WATCH_ONLY_ERROR);
    },
    exportKey: async () => {},
    addFundsWithCard: async () => {
      throw new Error(WATCH_ONLY_ERROR);
    },
  };
}

function NoPrivy({ children }: { children: React.ReactNode }) {
  // Server render and hydration see no wallet; the client then reads the global.
  const watch = useSyncExternalStore(noSubscribe, readWatchWallet, () => null);
  const value = useMemo(() => (watch ? watchOnlyWallet(watch) : notConfigured), [watch]);
  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function useSplashWallet(): SplashWallet {
  return useContext(WalletContext);
}

function PrivyBridge({ children }: { children: React.ReactNode }) {
  const { ready, authenticated, user, login, logout } = usePrivy();
  const { wallets } = useWallets();
  const { signAndSendTransaction } = useSignAndSendTransaction();
  const { signMessage: privySignMessage } = useSignMessage();
  const { exportWallet } = useExportWallet();
  const { addFunds } = useAddFunds();

  // The embedded wallet, never an injected one, is the account that pays.
  const wallet = wallets.find((w) => w.standardWallet?.name === "Privy") ?? wallets[0] ?? null;
  const address = wallet?.address ?? null;

  const signInMethods = useMemo(
    () =>
      (user?.linkedAccounts ?? [])
        .map((a) => a.type)
        .filter((t) => ["email", "google_oauth", "apple_oauth", "passkey"].includes(t)),
    [user],
  );

  const signAndSend = useCallback(
    async (wire: Uint8Array, opts?: { sponsor?: boolean }) => {
      if (!wallet) throw new Error("No wallet yet. Sign in first.");
      try {
        const { signature } = await signAndSendTransaction({
          transaction: wire,
          wallet,
          chain: privyChain,
          options: { sponsor: opts?.sponsor ?? publicConfig.feesSponsored },
        });
        return getBase58Decoder().decode(signature);
      } catch (e) {
        // A transaction carries a blockhash good for about a minute, and the
        // minute is spent reading the approve sheet. Past it the network
        // refuses the transaction outright, and the wallet reports that as
        // "Something went wrong" - which reads, to someone paying for a
        // coffee, as though their money might be somewhere. It is not:
        // nothing was ever accepted. Translating it here means every flow
        // that already shows e.message says so, without any of them needing
        // to know what a blockhash is.
        if (isExpiredBlockhash(e)) throw new PaymentWindowClosedError(e);
        throw e;
      }
    },
    [wallet, signAndSendTransaction],
  );

  const signMessage = useCallback(
    async (message: Uint8Array) => {
      if (!wallet) throw new Error("No wallet yet. Sign in first.");
      const { signature } = await privySignMessage({ message, wallet });
      return signature;
    },
    [wallet, privySignMessage],
  );

  const addFundsWithCard = useCallback(
    async (opts: { method: CardMethod; currency: TopUpCurrency; amount: number }) => {
      if (!publicConfig.cardTopUp) throw new Error("Adding money by card isn't available yet.");
      if (!address) throw new Error("No wallet yet. Sign in first.");
      // Destination is always this person's own embedded wallet (cardTopUpOptions checks it).
      const result = await addFunds(cardTopUpOptions({ address, ...opts }));
      if (result.method !== "fiat") throw new Error("Unexpected funding method.");
      return result.status;
    },
    [address, addFunds],
  );

  const value = useMemo<SplashWallet>(
    () => ({
      configured: true,
      ready,
      authenticated,
      address,
      userId: user?.id ?? null,
      signInMethods,
      // onClick passes an event: only a method string narrows the sheet.
      login: (method?: unknown) =>
        typeof method === "string" ? login({ loginMethods: [method as SignInMethod] }) : login(),
      logout,
      signAndSend,
      signMessage,
      exportKey: async () => {
        if (address) await exportWallet({ address });
      },
      addFundsWithCard,
    }),
    [ready, authenticated, address, user, signInMethods, login, logout, signAndSend, signMessage, exportWallet, addFundsWithCard],
  );

  return <WalletContext.Provider value={value}>{children}</WalletContext.Provider>;
}

export function WalletProvider({ children }: { children: React.ReactNode }) {
  const rpcs = useMemo(() => {
    if (typeof window === "undefined") return undefined;
    // The browser never sees the Helius key: reads go through /api/rpc.
    return {
      [privyChain]: {
        rpc: createSolanaRpc(`${window.location.origin}/api/rpc`),
        rpcSubscriptions: createSolanaRpcSubscriptions(publicWsUrl),
      },
    };
  }, []);

  if (!publicConfig.privyAppId) return <NoPrivy>{children}</NoPrivy>;

  return (
    <PrivyProvider
      appId={publicConfig.privyAppId}
      clientId={publicConfig.privyClientId || undefined}
      config={{
        loginMethods: publicConfig.privyApple ? ["google", "apple", "email", "passkey"] : ["google", "email", "passkey"],
        appearance: { walletChainType: "solana-only", theme: "light", accentColor: "#2463EB" },
        embeddedWallets: { solana: { createOnLogin: "users-without-wallets" } },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        solana: rpcs ? ({ rpcs } as any) : undefined,
      }}
    >
      <PrivyBridge>{children}</PrivyBridge>
    </PrivyProvider>
  );
}
