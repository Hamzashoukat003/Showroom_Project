import { cva, type VariantProps } from "class-variance-authority";
import { Slot } from "radix-ui";
import { cn } from "@/lib/utils";

export const buttonVariants = cva(
  "inline-flex shrink-0 items-center justify-center gap-2 rounded-md font-semibold whitespace-nowrap transition-colors duration-150 disabled:pointer-events-none disabled:opacity-50 [&_svg]:size-4 [&_svg]:shrink-0",
  {
    variants: {
      variant: {
        gold: "bg-gold text-ink hover:bg-[#e2b970] active:bg-[#c99a4d]",
        ink: "bg-ink text-ivory hover:bg-ink-3",
        outline: "border border-slate/50 bg-transparent text-ink hover:border-ink hover:bg-ink/5",
        "outline-dark": "border border-ivory/35 text-ivory hover:border-ivory hover:bg-ivory/10",
        ghost: "text-ink hover:bg-ink/8",
        danger: "bg-danger text-white hover:bg-[#8d3024]",
      },
      size: { sm: "h-9 px-3 text-sm", md: "h-11 px-5 text-sm", lg: "h-13 px-7 text-base", icon: "size-11" },
    },
    defaultVariants: { variant: "ink", size: "md" },
  },
);

type Props = React.ComponentProps<"button"> & VariantProps<typeof buttonVariants> & { asChild?: boolean };

export function Button({ className, variant, size, asChild, type, ...props }: Props) {
  const Comp = asChild ? Slot.Root : "button";
  return <Comp type={asChild ? undefined : (type ?? "button")} className={cn(buttonVariants({ variant, size }), className)} {...props} />;
}
