import * as React from "react";
import { cva, type VariantProps } from "class-variance-authority";
import { cn } from "@/lib/utils";

const buttonVariants = cva(
  "inline-flex items-center justify-center gap-2 whitespace-nowrap rounded-full text-sm font-medium transition-all duration-300 disabled:pointer-events-none disabled:opacity-45 min-h-[44px] px-5 cursor-pointer backdrop-blur-xl",
  {
    variants: {
      variant: {
        default:
          "border border-white/15 bg-white/10 text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.14),0_18px_40px_-24px_rgba(0,0,0,0.9)] hover:bg-white/20 hover:border-white/25",
        danger:
          "border border-[#ff7a7e]/30 bg-gradient-to-br from-[#ff5a5f] to-[#b31220] text-white shadow-[0_18px_45px_-16px_rgba(225,29,46,0.75)] hover:brightness-110",
        outline:
          "border border-white/20 bg-white/[0.04] text-white hover:bg-white/10 hover:border-white/30",
        ghost: "text-slate-300 hover:bg-white/10 hover:text-white",
        secondary:
          "border border-white/15 bg-white/15 text-white hover:bg-white/25",
        emerald:
          "border border-emerald-300/30 bg-emerald-300/15 text-emerald-50 shadow-[0_18px_45px_-20px_rgba(52,211,153,0.45)] hover:bg-emerald-300/25",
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
