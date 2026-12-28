import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { usePlayerSearch } from "./usePlayerSearch";
import { Check, ChevronsUpDown } from "lucide-react";
import { cn } from "@/lib/utils";
import { RoundRobinButton as Button } from "@/components/round-robin/RoundRobinButton";
import {
  Command,
  CommandEmpty,
  CommandGroup,
  CommandInput,
  CommandItem,
  CommandList,
} from "@/components/ui/command";
import {
  Popover,
  PopoverContent,
  PopoverTrigger,
} from "@/components/ui/popover";
import { supabase } from "@/integrations/supabase/client";

interface PlayerSelectorProps {
  value: string;
  onValueChange: (value: string) => void;
  placeholder?: string;
  excludePlayerIds?: string[];
}

export function PlayerSelector({
  value,
  onValueChange,
  placeholder = "Search player...",
  excludePlayerIds = [],
}: PlayerSelectorProps) {
  const [open, setOpen] = useState(false);
  const [searchQuery, setSearchQuery] = useState("");
  const { players, message, failed, retry } = usePlayerSearch(open ? searchQuery : "", new Set(excludePlayerIds));
  const { data: selectedPlayer, isLoading } = useQuery({
    queryKey: ["round-robin-selected-player", value],
    enabled: !!value,
    queryFn: async ({ signal }) => {
      const { data, error } = await supabase.from("profiles_public")
        .select("id, full_name, display_name, current_rating")
        .eq("id", value).abortSignal(signal).maybeSingle();
      if (error) throw error;
      return data;
    },
  });

  return (
    <Popover open={open} onOpenChange={next => { setOpen(next); if (!next) setSearchQuery(""); }}>
      <PopoverTrigger asChild>
        <Button
          variant="outline"
          role="combobox"
          aria-expanded={open}
          className="w-full justify-between"
        >
          {selectedPlayer ? (
            <span className="min-w-0 truncate">
              {selectedPlayer.display_name || selectedPlayer.full_name} ({(selectedPlayer.current_rating ?? 3.00).toFixed(2)})
            </span>
          ) : (
            <span className="min-w-0 truncate text-muted-foreground">{isLoading ? "Loading player…" : value ? "Player unavailable" : placeholder}</span>
          )}
          <ChevronsUpDown className="ml-2 h-4 w-4 shrink-0 opacity-50" />
        </Button>
      </PopoverTrigger>
      <PopoverContent className="w-[var(--radix-popover-trigger-width)] max-w-[calc(100vw-24px)] p-0" align="start">
        <Command shouldFilter={false}>
          <CommandInput
            placeholder={placeholder}
            aria-label="Search players by name"
            value={searchQuery}
            onValueChange={setSearchQuery}
          />
          <CommandList>
            <CommandEmpty>
              <span role="status">{message}</span>
              {failed && <Button type="button" variant="outline" onClick={() => void retry()}>Try again</Button>}
            </CommandEmpty>
            <CommandGroup>
              {players.map((player) => (
                <CommandItem
                  key={player.id}
                  value={player.id}
                  onSelect={() => {
                    onValueChange(player.id);
                    setOpen(false);
                    setSearchQuery("");
                  }}
                >
                  <Check
                    className={cn(
                      "mr-2 h-4 w-4",
                      value === player.id ? "opacity-100" : "opacity-0"
                    )}
                  />
                  {player.display_name || player.full_name} ({(player.current_rating ?? 3.00).toFixed(2)})
                </CommandItem>
              ))}
            </CommandGroup>
          </CommandList>
        </Command>
      </PopoverContent>
    </Popover>
  );
}
