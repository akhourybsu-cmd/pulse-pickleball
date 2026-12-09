import { useEffect, useRef, useState } from "react";
import { ChevronDown, MapPin, Search, X } from "lucide-react";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import type { CommunityArea } from "@/lib/community/discovery";
export function CommunitySearchControls({
  search,
  onSearch,
  area,
  onArea,
  savedArea,
}: {
  search: string;
  onSearch: (value: string) => void;
  area: CommunityArea;
  onArea: (value: CommunityArea | null) => void;
  savedArea?: CommunityArea;
}) {
  const [city, setCity] = useState(area.city),
    [state, setState] = useState(area.state);
  const areaPanel = useRef<HTMLDetailsElement>(null);
  useEffect(() => {
    setCity(area.city);
    setState(area.state);
  }, [area.city, area.state]);
  const chooseArea = (value: CommunityArea | null) => {
    onArea(value);
    if (areaPanel.current) areaPanel.current.open = false;
  };
  return (
    <section aria-label="Find communities" className="mb-4 space-y-2.5">
      <label className="block text-sm font-semibold" htmlFor="community-search">
        Search communities
      </label>
      <div role="search" className="relative">
        <Search
          className="pointer-events-none absolute left-3.5 top-3.5 h-5 w-5 text-muted-foreground"
          aria-hidden
        />
        <Input
          id="community-search"
          type="search"
          autoComplete="off"
          placeholder="Search by name, venue, or town"
          maxLength={100}
          value={search}
          onChange={(e) => onSearch(e.target.value)}
          className="h-12 rounded-xl bg-card pl-11 pr-12 text-base [&::-webkit-search-cancel-button]:appearance-none"
        />
        {search && (
          <Button
            size="icon"
            variant="ghost"
            aria-label="Clear community search"
            className="absolute right-1 top-1 h-10 w-10"
            onClick={() => onSearch("")}
          >
            <X className="h-4 w-4" />
          </Button>
        )}
      </div>
      <details ref={areaPanel} className="group rounded-xl border border-border/75 bg-card">
        <summary className="flex min-h-11 cursor-pointer list-none items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
          <MapPin
            className="h-4 w-4 shrink-0 text-muted-foreground"
            aria-hidden
          />
          <span className="min-w-0 flex-1 truncate">
            {area.state ? [area.city, area.state].filter(Boolean).join(", ") + " first" : "Choose an area"}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 text-muted-foreground motion-safe:transition-transform group-open:rotate-180" aria-hidden />
        </summary>
        <form
          className="space-y-3 border-t border-border/70 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            chooseArea({ city: city.trim(), state: state.trim() });
          }}
        >
          <p className="text-xs leading-5 text-muted-foreground">
            Communities in this town and state appear first, followed by other
            areas. This does not change your profile.
          </p>
          <div className="grid gap-3 sm:grid-cols-2">
            <label className="space-y-1 text-xs">
              City / town
              <Input
                value={city}
                onChange={(e) => setCity(e.target.value)}
                maxLength={80}
                placeholder="Attleboro"
              />
            </label>
            <label className="space-y-1 text-xs">
              State / region
              <Input
                value={state}
                onChange={(e) => setState(e.target.value)}
                maxLength={80}
                placeholder="MA or Massachusetts"
              />
            </label>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button type="submit" size="sm" disabled={!state.trim()}>
              Use this area
            </Button>
            {savedArea?.state && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => chooseArea(null)}
              >
                Use profile area
              </Button>
            )}
            <Button
              type="button"
              variant="ghost"
              size="sm"
              onClick={() => chooseArea({ city: "", state: "" })}
            >
              Browse everywhere
            </Button>
          </div>
        </form>
      </details>
    </section>
  );
}
