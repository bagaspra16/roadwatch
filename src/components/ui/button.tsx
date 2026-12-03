import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-colors disabled:pointer-events-none disabled:opacity-50 min-h-[44px] px-5 cursor-pointer",
  {
    variants: {
      variant: {
        default: "bg-[#111214] text-white hover:bg-[#27272a]",
        danger: "bg-[#e11d2e] text-white hover:bg-[#be1222]",
        outline:
          "border border-zinc-300 bg-white text-[#111214] hover:bg-zinc-100",
        ghost: "text-zinc-700 hover:bg-zinc-200/70 hover:text-[#111214]",
        secondary: "bg-zinc-200 text-[#111214] hover:bg-zinc-300",
      },
      size: {
        default: "min-h-[44px] px-5 py-2.5",
        sm: "min-h-[38px] px-3.5 py-1.5 text-xs",
        lg: "min-h-[50px] px-7 py-3 text-base",
      },
    },
    defaultVariants: {
      variant: "default",
      size: "default",
    },
  }
);

export interface ButtonProps
  extends React.ButtonHTMLAttributes<HTMLButtonElement>,
    VariantProps<typeof buttonVariants> {}

export const Button = React.forwardRef<HTMLButtonElement, ButtonProps>(
  ({ className, variant, size, type = "button", ...props }, ref) => (
    <button
      ref={ref}
      type={type}
      className={cn(buttonVariants({ variant, size }), className)}
      {...props}
    />
  )
);
Button.displayName = "Button";

export { buttonVariants };
