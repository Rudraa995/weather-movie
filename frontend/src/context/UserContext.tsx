"use client";

import { createContext, useContext, useEffect, useState } from "react";
import { getOrCreateUserId } from "@/lib/user";

type UserContextValue = {
  userId: string | null;
  loading: boolean;
};

const UserContext = createContext<UserContextValue>({ userId: null, loading: true });

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [userId, setUserId] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    setUserId(getOrCreateUserId());
    setLoading(false);
  }, []);

  return (
    <UserContext.Provider value={{ userId, loading }}>
      {children}
    </UserContext.Provider>
  );
}

export function useUser() {
  return useContext(UserContext);
}
