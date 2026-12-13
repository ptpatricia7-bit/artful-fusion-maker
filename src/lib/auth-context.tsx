import type { User } from "@supabase/supabase-js";
import { useQueryClient } from "@tanstack/react-query";
import { useRouter } from "@tanstack/react-router";
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ReactNode } from "react";
import { supabase } from "@/integrations/supabase/client";

type AuthContextValue = {
  user: User | null;
  loading: boolean;
};

const AuthContext = createContext<AuthContextValue>({ user: null, loading: true });

async function ensureProfile(user: User) {
  const { data } = await supabase.from("profiles").select("id").eq("id", user.id).maybeSingle();
  if (data) return;

  const displayName =
    typeof user.user_metadata?.['display_name'] === "string" ? user.user_metadata['display_name'] : "";
  await supabase.from("profiles").insert({ id: user.id, display_name: displayName });
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [user, setUser] = useState<User | null>(null);
  const [loading, setLoading] = useState(true);
  const router = useRouter();
  const queryClient = useQueryClient();
  const claimedForUser = useRef<string | null>(null);

  const claimPurchase = (user: User) => {
    if (claimedForUser.current === user.id) return;
    claimedForUser.current = user.id;
    void import("@/lib/cakto-claim.functions")
      .then(({ reivindicarCompraCakto }) => reivindicarCompraCakto())
      .then(() => queryClient.invalidateQueries())
      .catch(() => undefined);
  };

  useEffect(() => {
    let active = true;

    void supabase.auth.getUser().then(({ data }) => {
      if (!active) return;
      setUser(data.user ?? null);
      setLoading(false);
      if (data.user) { void ensureProfile(data.user); claimPurchase(data.user); }
    });

    const { data } = supabase.auth.onAuthStateChange((event, session) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      setUser(session?.user ?? null);
      void router.invalidate();
      if (event !== "SIGNED_OUT") {
        void queryClient.invalidateQueries();
        if (session?.user) window.setTimeout(() => { void ensureProfile(session.user); claimPurchase(session.user); }, 0);
      }
    });

    return () => {
      active = false;
      data.subscription.unsubscribe();
    };
  }, [queryClient, router]);

  const value = useMemo(() => ({ user, loading }), [user, loading]);
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth() {
  return useContext(AuthContext);
}