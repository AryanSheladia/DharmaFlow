// src/hooks/useAuth.tsx
import React, {
  createContext,
  useContext,
  useEffect,
  useState,
  ReactNode,
} from "react";
import { authAPI, getAuthToken } from "@/utils/api";

type Role = "user" | "mentor";

type User = {
  id: string;
  name: string;
  email: string;
  role?: Role;
};

type AuthContextValue = {
  user: User | null;
  isLoading: boolean;
  setUserFromAuth: (user: User | null, token?: string) => void;
  logout: () => void;
};

const AuthContext = createContext<AuthContextValue | undefined>(undefined);

export const AuthProvider = ({ children }: { children: ReactNode }) => {
  const [user, setUser] = useState<User | null>(null);
  const [isLoading, setIsLoading] = useState(true);

  useEffect(() => {
    const init = async () => {
      const token = getAuthToken();
      if (!token) {
        setIsLoading(false);
        return;
      }
      try {
        const res = await authAPI.getCurrentUser();
        setUser(res.data);
      } catch {
        localStorage.removeItem("authToken");
        localStorage.removeItem("user");
        setUser(null);
      } finally {
        setIsLoading(false);
      }
    };
    init();
  }, []);

  const setUserFromAuth = (u: User | null, token?: string) => {
    if (token) localStorage.setItem("authToken", token);
    if (u) localStorage.setItem("user", JSON.stringify(u));
    else localStorage.removeItem("user");
    setUser(u);
  };

  // 👇 force full refresh after logout so old protected screens don’t linger
  const logout = () => {
    localStorage.removeItem("authToken");
    localStorage.removeItem("user");
    setUser(null);
    // go to home
    window.location.href = "/";
  };

  return (
    <AuthContext.Provider
      value={{ user, isLoading, setUserFromAuth, logout }}
    >
      {children}
    </AuthContext.Provider>
  );
};

export const useAuth = () => {
  const ctx = useContext(AuthContext);
  if (!ctx) throw new Error("useAuth must be used inside <AuthProvider>");
  return ctx;
};
