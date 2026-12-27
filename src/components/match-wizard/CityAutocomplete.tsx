import { useEffect, useId, useRef, useState } from "react";
import { Search, Loader2, MapPin } from "lucide-react";
import { Input } from "@/components/ui/input";
import { supabase } from "@/integrations/supabase/client";
import { useQuery } from "@tanstack/react-query";
import { withAuthDeadline } from "@/lib/authDeadline";
import { useDebounce } from "@/hooks/useDebounce";

interface Suggestion {
  placeId: string;
  label: string;
  primary: string;
  secondary: string;
}

export interface VerifiedCity {
  placeId: string;
  name: string;
  city: string;
  state: string;
  country: string;
  /** Present for distance-based features; null for older geocoder responses. */
  latitude?: number | null;
  longitude?: number | null;
}

interface CityAutocompleteProps {
  onSelect: (city: VerifiedCity) => void;
  onResolvingChange?: (pending: boolean) => void;
}

/** A typed search is never a location until the places service verifies it. */
export function CityAutocomplete({ onSelect, onResolvingChange }: CityAutocompleteProps) {
  const listId = useId();
  const input = useRef<HTMLInputElement>(null);
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState(false);
  const [active, setActive] = useState(-1);
  const [resolving, setResolving] = useState(false);
  const [failedPick, setFailedPick] = useState<Suggestion | null>(null);
  const pending = useRef<Suggestion | null>(null);
  const term = query.trim();
  const debounced = useDebounce(term, 250);
  // Use one billing session for a search and the corresponding details lookup.
  const [sessionToken, setSessionToken] = useState(() => crypto.randomUUID());
  const searching = open && term.length >= 2 && !resolving && !failedPick;
  const search = useQuery({
    queryKey: ["city-search", sessionToken, debounced],
    enabled: searching && debounced === term,
    refetchOnWindowFocus: false,
    staleTime: 30_000,
    gcTime: 0,
    retry: false,
    queryFn: async () => {
      const { data, error } = await withAuthDeadline(signal =>
        supabase.functions.invoke<{ suggestions: Suggestion[] }>("geocode-city-search", {
          body: { action: "search", query: debounced, sessionToken }, signal,
        }));
      if (error || !Array.isArray(data?.suggestions)) throw error ?? new Error("City search unavailable");
      return data.suggestions;
    },
  });
  const waiting = searching && (term !== debounced || search.isFetching);
  const options = searching && !waiting && !search.isError ? search.data ?? [] : [];
  const failed = failedPick || (searching && !waiting && search.isError);

  useEffect(() => () => {
    if (pending.current) onResolvingChange?.(false);
    pending.current = null;
  }, [onResolvingChange]);

  useEffect(() => {
    if (active >= 0) document.getElementById(listId + "-" + active)?.scrollIntoView({ block: "nearest" });
  }, [active, listId]);

  function close() {
    setOpen(false);
    setActive(-1);
  }

  async function pick(city: Suggestion) {
    if (pending.current) return;
    pending.current = city;
    setResolving(true);
    onResolvingChange?.(true);
    setFailedPick(null);
    setActive(-1);
    try {
      const { data, error } = await withAuthDeadline(signal =>
        supabase.functions.invoke<VerifiedCity>("geocode-city-search", {
          body: { action: "details", placeId: city.placeId, sessionToken }, signal,
        }));
      if (pending.current !== city) return;
      if (error || !data?.placeId || !data.name) throw error ?? new Error("City verification failed");
      close();
      setQuery("");
      setSessionToken(crypto.randomUUID());
      onSelect(data);
    } catch {
      if (pending.current === city) setFailedPick(city);
    } finally {
      if (pending.current === city) {
        pending.current = null;
        setResolving(false);
        onResolvingChange?.(false);
      }
    }
  }

  return (
    <div onBlur={event => {
      if (!event.currentTarget.contains(event.relatedTarget)) close();
    }}>
      <div className="relative">
        <Search aria-hidden className="pointer-events-none absolute left-3 top-1/2 size-4 -translate-y-1/2 text-muted-foreground" />
        <Input
          ref={input}
          role="combobox"
          aria-autocomplete="list"
          autoComplete="off"
          aria-controls={options.length ? listId : undefined}
          aria-expanded={options.length > 0}
          aria-activedescendant={options[active] ? listId + "-" + active : undefined}
          aria-busy={waiting || resolving}
          value={query}
          onChange={event => {
            setQuery(event.target.value);
            setOpen(true);
            setActive(-1);
            setFailedPick(null);
          }}
          onFocus={() => setOpen(true)}
          onKeyDown={event => {
            if (event.nativeEvent.isComposing) return;
            if (event.key === "Escape" && open) {
              event.preventDefault();
              event.stopPropagation();
              close();
            } else if (event.key === "ArrowDown" || event.key === "ArrowUp") {
              event.preventDefault();
              setOpen(true);
              if (options.length) {
                const down = event.key === "ArrowDown";
                setActive(active < 0 ? (down ? 0 : options.length - 1) :
                  (active + (down ? 1 : -1) + options.length) % options.length);
              }
            } else if (event.key === "Enter" && open) {
              event.preventDefault();
              if (options[active]) void pick(options[active]);
            }
          }}
          aria-label="Search for a city or town"
          placeholder="Search city or town…"
          className="min-h-11 pl-9 pr-9 text-base"
          readOnly={resolving}
        />
        {(waiting || resolving) && (
          <Loader2 aria-hidden className="absolute right-3 top-1/2 size-4 -translate-y-1/2 motion-safe:animate-spin text-muted-foreground" />
        )}
      </div>
      {failed ? (
        <div role="alert" className="mt-2 flex items-center gap-2 rounded-xl bg-muted/60 px-3 text-sm">
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {failedPick ? `Couldn’t verify ${failedPick.primary || failedPick.label}.` : "City search is unavailable."}
          </span>
          <button type="button" className="min-h-11 px-1 font-semibold underline underline-offset-4"
            onMouseDown={event => event.preventDefault()}
            onClick={() => {
              input.current?.focus();
              if (failedPick) void pick(failedPick);
              else void search.refetch();
            }}>Retry</button>
        </div>
      ) : resolving || (searching && !waiting && !options.length) ? (
        <p role="status" className="mt-2 text-sm text-muted-foreground">
          {resolving ? "Verifying city…" : "No matches. Try another city or town."}
        </p>
      ) : null}
      {options.length > 0 && (
        <div id={listId} role="listbox" aria-label="Matching cities"
          className="pulse-panel-in mt-1 max-h-60 divide-y divide-border/50 overflow-y-auto rounded-xl border bg-popover text-popover-foreground">
          {options.map((city, index) => (
            <button
              key={city.placeId}
              type="button"
              id={listId + "-" + index}
              role="option"
              tabIndex={-1}
              aria-selected={index === active}
              onMouseDown={event => event.preventDefault()}
              onClick={() => void pick(city)}
              className="flex min-h-12 w-full items-center gap-2 px-3 py-2 text-left hover:bg-muted active:bg-primary/15 aria-selected:bg-primary/15"
            >
              <MapPin aria-hidden className="size-4 shrink-0 text-muted-foreground" />
              <span className="min-w-0 [overflow-wrap:anywhere]">
                <span className="block text-sm font-medium">{city.primary || city.label}</span>
                {city.secondary && <span className="block text-xs text-muted-foreground">{city.secondary}</span>}
              </span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}
