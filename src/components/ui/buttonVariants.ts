import { cva } from "class-variance-authority";

export const buttonVariants = cva(
  "pulse-button inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-xl text-sm font-semibold ring-offset-background transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 disabled:pointer-events-none disabled:opacity-50 [&_svg]:pointer-events-none [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        default: "bg-primary text-primary-foreground hover:brightness-105",
        destructive: "bg-destructive text-destructive-foreground hover:bg-destructive/90",
        outline: "border border-input/80 bg-transparent hover:bg-muted hover:text-foreground",
        secondary: "bg-secondary text-secondary-foreground hover:brightness-110",
        ghost: "hover:bg-foreground/[.06] hover:text-foreground",
        link: "text-primary underline-offset-4 hover:underline",
        subtle: "bg-muted/10 border-[1.5px] border-border/60 text-foreground hover:bg-muted/15 hover:border-border/80 active:bg-muted/20 transition-colors",
      },
      size: {
        default: "h-11 px-4 py-2",
        sm: "h-9 rounded-[.625rem] px-3",
        lg: "h-12 rounded-2xl px-6",
        icon: "h-11 w-11",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  },
);
