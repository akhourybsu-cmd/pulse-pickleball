import type { ReactNode } from "react";
import { Context, setCurrentUser } from "./simulation-client";

export function QaAuth({
  user,
  children,
}: {
  user: string;
  children: ReactNode;
}) {
  setCurrentUser(user);
  return <Context.Provider value={user}>{children}</Context.Provider>;
}
