import { useEffect, useRef, useState } from "react";
import { ChevronDown, MapPin } from "lucide-react";
import { SearchField } from "@/components/ui/search-field";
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
    <section aria-label="Find communities" className="mb-4 grid min-w-0 gap-2.5 md:grid-cols-[minmax(0,1fr)_minmax(16rem,34%)] md:items-start md:gap-x-3">
      <label className="block text-sm font-semibold md:col-span-2" htmlFor="community-search">
        Search communities
      </label>
      <SearchField
        id="community-search"
        autoComplete="off"
        placeholder="Name, venue, or town"
        maxLength={100}
        value={search}
        onValueChange={onSearch}
        className="h-11 rounded-xl border-border/70 bg-card text-base shadow-none lg:text-sm"
      />
      <details ref={areaPanel} className="group min-w-0 rounded-xl border border-border/75 bg-card">
        <summary className="flex min-h-[42px] cursor-pointer list-none items-center gap-2.5 rounded-xl px-3 py-1.5 text-sm font-medium focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary [&::-webkit-details-marker]:hidden">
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
          className="pulse-panel-in space-y-3 border-t border-border/70 p-3"
          onSubmit={(e) => {
            e.preventDefault();
            chooseArea({ city: city.trim(), state: state.trim() });
          }}
        >
          <p className="text-xs leading-5 text-muted-foreground">
            Communities in this town and state appear first, followed by other
            areas. This does not change your profile.
          </p>
          <div className="grid gap-3 sm:grid-cols-2 md:grid-cols-1 xl:grid-cols-2">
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
          <div className="play-controls flex flex-wrap gap-2 [&>button]:min-h-11 [&>button]:rounded-xl">
            <Button type="submit" className="play-action" size="sm" disabled={!state.trim()}>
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
