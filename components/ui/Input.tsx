"use client";

import { forwardRef, InputHTMLAttributes, ReactNode, useId } from "react";
import { motion } from "framer-motion";

interface InputProps extends InputHTMLAttributes<HTMLInputElement> {
  label?: string;
  error?: string;
  icon?: ReactNode;
  /** Opt-in control inside the input geometry; leaves all other H01 inputs unchanged. */
  trailingAction?: ReactNode;
  containerClassName?: string;
}

/** A dynamic caller must never create a native calendar or clock by bypassing
 * the static design guard. Reject the invalid component contract rather than
 * silently changing its semantics or allowing an incomplete form to submit. */
function assertVaultInputType(type: InputProps["type"]): void {
  if (typeof type === "string" && ["date", "time", "datetime-local"].includes(type.toLowerCase()))
    throw new Error("Este campo precisa do seletor de data ou horário do VAULT.");
}

export const Input = forwardRef<HTMLInputElement, InputProps>(
  ({ label, error, icon, trailingAction, containerClassName = "", className = "", ...props }, ref) => {
    const generatedId = useId();
    assertVaultInputType(props.type);
    const inputId = props.id || generatedId;
    const errorId = `${inputId}-error`;
    return (
      <div className={`space-y-1.5 ${containerClassName}`}>
        {label && (
          <label htmlFor={inputId} className="block text-sm font-medium text-ink-primary">
            {label}
          </label>
        )}
        <div className="relative">
          {icon && (
            <span className="absolute left-3 top-1/2 -translate-y-1/2 text-ink-muted">
              {icon}
            </span>
          )}
          <input
            {...props}
            ref={ref}
            id={inputId}
            aria-invalid={error ? true : props["aria-invalid"] ?? false}
            aria-describedby={error ? [...new Set([...(props["aria-describedby"] || "").split(/\s+/).filter(Boolean), errorId])].join(" ") : props["aria-describedby"]}
            className={`
              w-full rounded-xl bg-surface-raised border border-surface-border/50
              px-4 py-3 text-ink-primary placeholder:text-ink-muted/50
              focus:outline-none focus:border-ice/50 focus:ring-2 focus:ring-ice/20
              min-h-11 transition-colors duration-150
              ${icon ? "pl-10" : ""}
              ${trailingAction ? "pr-14" : ""}
              ${error ? "border-coral/50 focus:border-coral/50 focus:ring-coral/20" : ""}
              ${className}
            `}
          />
          {trailingAction && <div className="absolute right-0 top-1/2 -translate-y-1/2">{trailingAction}</div>}
        </div>
        {error && (
          <motion.p
            id={errorId}
            role="alert"
            initial={{ opacity: 0, y: -5 }}
            animate={{ opacity: 1, y: 0 }}
            className="text-xs text-coral"
          >
            {error}
          </motion.p>
        )}
      </div>
    );
  }
);

Input.displayName = "Input";
