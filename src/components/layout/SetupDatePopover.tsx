import { buttonVariants } from "@/components/ui/buttonVariants";
import { Calendar } from "@/components/ui/calendar";
import { PopoverContent } from "@/components/ui/popover";
import { cn } from "@/lib/utils";

interface SetupDatePopoverProps {
  label: string;
  selected?: Date;
  onSelect: (date: Date | undefined) => void;
  fromDate?: Date;
  toDate?: Date;
}

/** Keep all seven weekdays and the month controls reachable at larger font sizes. */
export function SetupDatePopover({ label, selected, onSelect, fromDate, toDate }: SetupDatePopoverProps) {
  return (
    <PopoverContent aria-label={label} className="w-[328px] scroll-pt-[74px] p-0">
      <Calendar
        mode="single"
        defaultMonth={selected}
        selected={selected}
        onSelect={onSelect}
        fromDate={fromDate}
        toDate={toDate}
        disabled={fromDate ? { before: fromDate } : toDate ? { after: toDate } : undefined}
        initialFocus
        className="pointer-events-auto p-0 px-2 pb-2 [&_thead]:sticky [&_thead]:top-[44px] [&_thead]:z-10 [&_thead]:bg-popover [&_td_button]:size-full"
        classNames={{
          month: "min-w-0 flex-1",
          caption: "sticky top-0 z-10 flex h-[44px] items-center justify-center bg-popover px-[44px] text-center",
          caption_label: "text-sm font-semibold",
          nav_button: cn(buttonVariants({ variant: "ghost", size: "icon" }), "size-[44px]"),
          nav_button_previous: "absolute left-0",
          nav_button_next: "absolute right-0",
          table: "w-full table-fixed border-collapse",
          head_cell: "min-w-0 flex-1 py-1 text-xs font-medium text-muted-foreground",
          row: "flex w-full",
          cell: "relative h-10 min-w-0 flex-1 p-0 text-center text-sm focus-within:z-[1] max-[359px]:h-[40px]",
        }}
      />
    </PopoverContent>
  );
}
