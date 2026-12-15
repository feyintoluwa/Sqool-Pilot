import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import { base44 } from "@/api/base44Client";
import { useAuth } from "@/lib/AuthContext";

// Holds the resolved authorization context for this session.
//
// It is resolved once per sign-in from the server, kept in memory only (never
// in storage), discarded on logout and refreshed when the account's grants
// change. No component is allowed to derive a role by itself.

const AuthorizationContext = createContext(null);

const IDLE = { status: "anonymous", context: null, error: null };

export function AuthorizationProvider({ children }) {
  const { isAuthenticated, isLoadingAuth, isLoadingPublicSettings, user } = useAuth();
  const [state, setState] = useState({ status: "loading", context: null, error: null });
  const requestRef = useRef(0);

  const load = useCallback(async ({ force = false } = {}) => {
    const requestId = requestRef.current + 1;
    requestRef.current = requestId;
    setState((prev) => ({ ...prev, status: prev.context ? "refreshing" : "loading", error: null }));
    try {
      const response = await base44.functions.invoke("resolveAuthorization", { force });
      if (requestRef.current !== requestId) return;
      const context = response?.data?.context || response?.context || null;
      setState({ status: "ready", context, error: null });
    } catch (error) {
      if (requestRef.current !== requestId) return;
      setState({
        status: "error",
        context: null,
        error: error?.response?.data?.error || error?.message || "Could not verify your access.",
      });
    }
  }, []);

  // The server-set identity fields changing (new role, new school) means the
  // context must be re-derived — never carried over from the previous state.
  const signatureRef = useRef("");

  useEffect(() => {
    if (isLoadingAuth || isLoadingPublicSettings) return;
    if (!isAuthenticated) {
      requestRef.current += 1;
      signatureRef.current = "";
      setState(IDLE);
      return;
    }
    const signature = `${user?.id || ""}|${user?.app_role || ""}|${user?.school_id || ""}`;
    const changed = signatureRef.current !== "" && signatureRef.current !== signature;
    signatureRef.current = signature;
    load({ force: changed });
  }, [isAuthenticated, isLoadingAuth, isLoadingPublicSettings, load, user?.id, user?.app_role, user?.school_id]);

  // Permission or position changes refresh the context instead of being guessed.
  useEffect(() => {
    if (!isAuthenticated || !user?.id) return undefined;
    const email = (user.email || "").toLowerCase();
    let timer = null;
    const schedule = () => {
      clearTimeout(timer);
      // Re-derive from the grant records: never assume the old dashboard still applies.
      timer = setTimeout(() => load({ force: true }), 500);
    };
    const matchesMe = (record) =>
      record?.user_id === user.id || (email && (record?.email || "").toLowerCase() === email);

    let unsubscribeAdmin = null;
    let unsubscribeTeacher = null;
    try {
      unsubscribeAdmin = base44.entities.SchoolAdmin.subscribe((event) => {
        if (matchesMe(event.data)) schedule();
      });
    } catch {
      unsubscribeAdmin = null;
    }
    try {
      unsubscribeTeacher = base44.entities.Teacher.subscribe((event) => {
        if (matchesMe(event.data)) schedule();
      });
    } catch {
      unsubscribeTeacher = null;
    }

    return () => {
      clearTimeout(timer);
      try {
        unsubscribeAdmin?.();
      } catch {
        /* noop */
      }
      try {
        unsubscribeTeacher?.();
      } catch {
        /* noop */
      }
    };
  }, [isAuthenticated, user?.id, user?.email, load]);

  return (
    <AuthorizationContext.Provider value={{ ...state, refresh: () => load({ force: true }) }}>
      {children}
    </AuthorizationContext.Provider>
  );
}

export function useAuthorization() {
  const value = useContext(AuthorizationContext);
  if (!value) throw new Error("useAuthorization must be used inside AuthorizationProvider");
  return value;
}

export function useAuthorizationContext() {
  return useAuthorization().context;
}

export default AuthorizationContext;