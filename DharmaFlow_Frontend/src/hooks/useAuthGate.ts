// src/hooks/useAuthGate.ts
import { useNavigate, useLocation } from "react-router-dom";

const INTENT_KEY = "df_auth_intent";

export function useAuthGate() {
  const navigate = useNavigate();
  const location = useLocation();

  // Save where the user wanted to go (works across /signup -> /login hops too)
  const rememberIntent = (targetPath: string) => {
    const intent = {
      to: targetPath,
      from: location.pathname,
      ts: Date.now(),
    };
    sessionStorage.setItem(INTENT_KEY, JSON.stringify(intent));
  };

  const gate = (onAuthedPath: string) => {
    const token = localStorage.getItem("authToken");
    if (!token) {
      // remember and send to signup by default
      rememberIntent(onAuthedPath);
      navigate("/signup", { replace: false, state: { from: location, to: onAuthedPath } });
      return;
    }
    navigate(onAuthedPath);
  };

  const isAuthed = !!localStorage.getItem("authToken");
  return { isAuthed, gate, rememberIntent };
}

/**
 * Read & clear the saved intent. Use this in Login/Signup after successful auth.
 * Falls back to null if nothing was saved.
 */
export function consumeAuthIntent(): string | null {
  try {
    const raw = sessionStorage.getItem(INTENT_KEY);
    if (!raw) return null;
    const { to } = JSON.parse(raw) as { to?: string };
    sessionStorage.removeItem(INTENT_KEY);
    return to || null;
  } catch {
    sessionStorage.removeItem(INTENT_KEY);
    return null;
  }
}
