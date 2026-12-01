import { createContext, useContext, type ReactNode } from "react";
type Row = Record<string, unknown>;
let currentUser = "";
const Context = createContext("");
export function QaAuth({
  user,
  children,
}: {
  user: string;
  children: ReactNode;
}) {
  currentUser = user;
  return <Context.Provider value={user}>{children}</Context.Provider>;
}
export const useAuthState = () => {
  const id = useContext(Context);
  return { user: id ? { id } : null, profile: null, loading: false, isAuthenticated: !!id };
};
export const isSkillAssessmentEnabled = () => false;
const send = async (action: Row, signal?: AbortSignal) => {
  const response = await fetch("/__league-sim", {
    method: "POST",
    signal,
    headers: { "Content-Type": "application/json" },
    // Local HTTP asset transport stands in for the HTTPS storage CDN. Database
    // validation and storage policies still run with canonical persisted URLs.
    body: JSON.stringify({ ...action, user: currentUser }).replaceAll(location.origin + '/__league-assets/', 'https://league-assets.test/storage/v1/object/public/league-branding/'),
  });
  return JSON.parse((await response.text()).replaceAll('https://league-assets.test/storage/v1/object/public/league-branding/', location.origin + '/__league-assets/'));
};
export const supabase = {
  storage: {
    from: (bucket: string) => ({
      upload: async (path: string, blob: Blob) => {
        const bytes = new Uint8Array(await blob.arrayBuffer());
        let binary = '';
        for (const byte of bytes) binary += String.fromCharCode(byte);
        return send({ kind: 'storage', bucket, path, mime: blob.type, base64: btoa(binary) });
      },
      getPublicUrl: (path: string) => ({ data: { publicUrl: location.origin + '/__league-assets/' + path } }),
    }),
  },
  auth: {
    getUser: async () => ({ data: { user: { id: currentUser } }, error: null }),
    getSession: async () => ({
      data: { session: { user: { id: currentUser } } },
    }),
    onAuthStateChange: () => ({ data: { subscription: { unsubscribe() {} } } }),
  },
  rpc: (name: string, args: Row = {}) => {
    let signal: AbortSignal | undefined;
    let bounds: [number, number] | undefined;
    const query = {
      abortSignal(value: AbortSignal) { signal = value; return query; },
      order() { return query; },
      range(from: number, to: number) { bounds = [from, to]; return query; },
      then(resolve: (result: Row) => unknown, reject: (error: unknown) => unknown) {
        return send({ kind: "rpc", name, args }, signal).then((result) => {
          if (bounds && Array.isArray(result.data)) {
            result.data = result.data.slice(bounds[0], bounds[1] + 1);
          }
          return result;
        }).then(resolve, reject);
      },
    };
    return query;
  },
  functions: {
    invoke: (name: string, { body }: Row) =>
      send({ kind: "function", name, args: body }),
  },
  from: (table: string) => {
    const steps: unknown[] = [];
    let throwErrors = false;
    const query: Row = {};
    for (const method of [
      "select",
      "eq",
      "neq",
      "is",
      "in",
      "not",
      "order",
      "limit",
      "range",
      "or",
      "ilike",
      "single",
      "maybeSingle",
      "insert",
      "update",
      "upsert",
      "delete",
    ])
      query[method] = (...args: unknown[]) => {
        steps.push([method, args]);
        return query;
      };
    query.abortSignal = () => query;
    query.throwOnError = () => {
      throwErrors = true;
      return query;
    };
    query.then = (
      resolve: (value: unknown) => unknown,
      reject: (error: unknown) => unknown
    ) =>
      send({ kind: "query", table, steps })
        .then((result) => {
          if (throwErrors && result.error)
            throw new Error(result.error.message);
          return result;
        })
        .then(resolve, reject);
    return query;
  },
  channel: () => {
    const channel = { on: () => channel, subscribe: () => channel };
    return channel;
  },
  removeChannel: async () => {},
};
