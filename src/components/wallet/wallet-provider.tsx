"use client";

import { createContext, useCallback, useContext, useMemo } from "react";
import { PrivyProvider, usePrivy } from "@privy-io/react-auth";
import { useExportWallet, useSignAndSendTransaction, useSignMessage, useWallets } from "@privy-io/react-auth/solana";
import { createSolanaRpc, createSolanaRpcSubscriptions, getBase58Decoder } from "@solana/kit";
import { privyChain, publicConfig, publicWsUrl } from "@/lib/config";

/**
 * One wallet surface for the whole app. Screens never import Privy directly,
 * so the approve sheet, send and cash-out flows all sign the same way.
 *
 * Splash never sees a key: signing happens inside Privy's embedded wallet,
 * and "export key" opens Privy's own modal.
 */
export interface SplashWallet {
  /** False when NEXT_PUBLIC_PRIVY_APP_ID is not set in this deployment. */
  configured: boolean;
  ready: boolean;
  authenticated: boolean;
  address: string | null;
  userId: string | null;
  signInMethods: string[];
  login: () => void;
  logout: () => Promise<void>;
  /** Sign and send a compiled transaction (wire bytes). Returns the base58 signature. */
  signAndSend: (wireTransaction: Uint8Array, opts?: { sponsor?: boolean }) => Promise<string>;
  signMessage: (message: Uint8Array) => Promise<Uint8Array>;
  exportKey: () => Promise<void>;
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
    throw new Error("Sign-in isn't set up here: NEXT_PUBLIC_PRIVY_APP_ID is empty.");
  },
  signMessage: async () => {
    throw new Error("Sign-in isn't set up here: NEXT_PUBLIC_PRIVY_APP_ID is empty.");
  },
  exportKey: async () => {},
};

const WalletContext = createContext<SplashWallet>(notConfigured);

export function useSplashWallet(): SplashWallet {
  return useContext(WalletContext);
}

function PrivyBridge({ children }: { children: React.ReactNode }) {
  const { ready, authenticated, user, login, logout } = usePrivy();
  const { wallets } = useWallets();
  const { signAndSendTransaction } = useSignAndSendTransaction();
  const { signMessage: privySignMessage } = useSignMessage();
  const { exportWallet } = useExportWallet();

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
      const { signature } = await signAndSendTransaction({
        transaction: wire,
        wallet,
        chain: privyChain,
        options: { sponsor: opts?.sponsor ?? true },
      });
      return getBase58Decoder().decode(signature);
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

  const value = useMemo<SplashWallet>(
    () => ({
      configured: true,
      ready,
      authenticated,
      address,
      userId: user?.id ?? null,
      signInMethods,
      login,
      logout,
      signAndSend,
      signMessage,
      exportKey: async () => {
        if (address) await exportWallet({ address });
      },
    }),
    [ready, authenticated, address, user, signInMethods, login, logout, signAndSend, signMessage, exportWallet],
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

  if (!publicConfig.privyAppId) {
    return <WalletContext.Provider value={notConfigured}>{children}</WalletContext.Provider>;
  }

  return (
    <PrivyProvider
      appId={publicConfig.privyAppId}
      clientId={publicConfig.privyClientId || undefined}
      config={{
        loginMethods: ["google", "apple", "email", "passkey"],
        appearance: { walletChainType: "solana-only", theme: "light", accentColor: "#0d6370" },
        embeddedWallets: { solana: { createOnLogin: "users-without-wallets" } },
        // eslint-disable-next-line @typescript-eslint/no-explicit-any
        solana: rpcs ? ({ rpcs } as any) : undefined,
      }}
    >
      <PrivyBridge>{children}</PrivyBridge>
    </PrivyProvider>
  );
}
