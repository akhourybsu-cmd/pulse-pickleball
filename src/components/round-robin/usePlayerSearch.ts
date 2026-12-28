import { useQuery } from "@tanstack/react-query";
import { useDebounce } from "@/hooks/useDebounce";
import { supabase } from "@/integrations/supabase/client";

const LIMIT = 30;

/** Switch keys on the first keystroke so the previous name can't be picked
 * during the debounce. Only issue a read once typing has settled. */
export function usePlayerSearch(input: string, excluded?: ReadonlySet<string>, gender?: "male" | "female") {
  const name = input.trim();
  const settled = useDebounce(name, 250);
  const canSearch = name.length >= 2;
  const limit = LIMIT + (excluded?.size ?? 0);
  const lookup = useQuery({
    queryKey: ["picker-search", name, gender, limit],
    enabled: canSearch && name === settled,
    staleTime: 30_000,
    gcTime: 30_000,
    retry: false,
    queryFn: async ({ signal }) => {
      // Quote the entire PostgREST value, including commas in "Last, First".
      const pattern = `"%${name.replace(/["\\]/g, "\\$&")}%"`;
      let query = supabase.from("profiles_public")
        .select("id, full_name, display_name, avatar_url, current_rating, gender")
        .or(`full_name.ilike.${pattern},display_name.ilike.${pattern}`)
        .limit(limit);
      if (gender) query = query.eq("gender", gender);
      const { data, error } = await query.abortSignal(signal);
      if (error) throw error;
      return (data ?? []).filter(row => row.id && (row.full_name || row.display_name));
    },
  });
  const loading = canSearch && (name !== settled || lookup.isFetching);
  const failed = canSearch && !loading && (lookup.isError || lookup.isPaused);
  const players = canSearch && !loading && !failed
    ? (lookup.data ?? []).filter(p => !excluded?.has(p.id)).slice(0, LIMIT)
    : [];
  const message = !canSearch ? "Type at least 2 characters to search."
    : loading ? "Searching…" : failed ? "Couldn’t load players. Check your connection."
    : "No matching players available.";
  return { players, message, failed, retry: lookup.refetch };
}
