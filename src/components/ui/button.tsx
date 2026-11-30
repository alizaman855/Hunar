import * as React from "react"
import { cva, type VariantProps } from "class-variance-authority"
import { cn } from "cn"
import { Slot } from "radix-ui"

const buttonVariants = cva(
  "group/button inline-flex shrink-0 items-center justify-center rounded-md border border-transparent text-sm font-medium whitespace-nowrap transition-colors outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background disabled:pointer-events-none disabled:opacity-50 aria-invalid:border-destructive [&_svg]:pointer-events-none [&_svg]:shrink-0 [&_svg:not([class*='size-'])]:size-4 [&_svg]:stroke-[1.5]",
  {
    variants: {
      variant: {
        // Primary: gold fill, dark text.
        default: "bg-primary text-primary-foreground hover:bg-primary/90",
        // Secondary: surface + hairline border.
        outline:
          "border-border bg-surface text-foreground hover:bg-raised aria-expanded:bg-raised [&_svg]:text-muted-foreground",
        secondary:
          "border-border bg-surface text-foreground hover:bg-raised aria-expanded:bg-raised [&_svg]:text-muted-foreground",
        // Ghost: text only.
        ghost: "text-foreground hover:bg-raised aria-expanded:bg-raised [&_svg]:text-muted-foreground",
        // Danger: solid #A14A3B.
        destructive: "bg-danger text-danger-foreground hover:bg-danger/90",
        link: "h-auto! px-0! text-gold underline-offset-4 hover:underline",
      },
      size: {
        // 36px on desktop, 44px touch targets on mobile.
        default: "h-11 gap-2 px-4 md:h-9 has-data-[icon=inline-end]:pr-3 has-data-[icon=inline-start]:pl-3",
        xs: "h-8 gap-1 px-2 text-xs md:h-7 [&_svg:not([class*='size-'])]:size-3.5",
        sm: "h-10 gap-1.5 px-3 text-[13px] md:h-8 has-data-[icon=inline-end]:pr-2 has-data-[icon=inline-start]:pl-2",
        lg: "h-11 gap-2 px-5 md:h-10",
        icon: "size-11 md:size-9",
        "icon-xs": "size-8 md:size-7 [&_svg:not([class*='size-'])]:size-3.5",
        "icon-sm": "size-10 md:size-8",
        "icon-lg": "size-11 md:size-10",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
)

function Button({
  className,
  variant = "default",
  size = "default",
  asChild = false,
  ...props
}: React.ComponentProps<"button"> &
  VariantProps<typeof buttonVariants> & {
    asChild?: boolean
  }) {
  const Comp = asChild ? Slot.Root : "button"

  return (
    <Comp
      data-slot="button"
      data-variant={variant}
      data-size={size}
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}

export { Button, buttonVariants }
