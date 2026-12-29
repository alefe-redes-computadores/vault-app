"use client";

import { forwardRef, useRef, useId, useState } from "react";
import {useModalGuard} from "@/hooks/useModalGuard";
import DatePicker from "react-datepicker";
import "react-datepicker/dist/react-datepicker.css";
import "./vault-calendar.css";
import { Calendar as CalendarIcon, X as ClearIcon } from "lucide-react";
import { ptBR } from "date-fns/locale";
import { format, parse, isValid } from "date-fns";

interface CustomDatePickerProps {
  label?: string;
  minDate?: string;
  maxDate?: string;
  disabled?: boolean;
  value?: string;
  onChange: (date: string) => void;
  placeholder?: string;
  required?: boolean;
  clearable?: boolean;
  error?: string;
  className?: string;
}

const CustomInput = forwardRef<
  HTMLInputElement,
  { value?: string; onClick?: () => void; placeholder?: string; disabled?: boolean; id?:string; ariaLabel?:string; vaultRequired?:boolean; vaultErrorId?:string; onVaultClear?:()=>void }
>(({ value, onClick, placeholder, disabled, id, ariaLabel, vaultRequired, vaultErrorId, onVaultClear }, ref) => (
  <div className="relative">
    <input
      ref={ref}
      id={id}
      aria-label={ariaLabel}
      aria-required={vaultRequired || undefined}
      aria-invalid={vaultErrorId ? true : undefined}
      aria-describedby={vaultErrorId}
      disabled={disabled}
      type="text"
      value={value || ""}
      onClick={onClick}
      readOnly
      placeholder={placeholder || "Selecione uma data"}
      className={`w-full cursor-pointer rounded-2xl border border-surface-border/50 bg-surface-raised px-4 py-3 ${onVaultClear&&value?"pr-14":"pr-10"} text-ink-primary placeholder:text-ink-muted focus:border-emerald-400/50 focus:outline-none transition-colors`}
    />
    {onVaultClear && value && !disabled ? (
      <button type="button" aria-label={`Limpar ${ariaLabel || "data"}`} className="absolute right-1 top-1/2 grid min-h-11 min-w-11 -translate-y-1/2 place-items-center rounded-xl text-ink-muted focus-visible:outline focus-visible:outline-2 focus-visible:outline-ice" onClick={event=>{event.stopPropagation();event.currentTarget.parentElement?.querySelector("input")?.focus();onVaultClear();}}>
        <ClearIcon size={17} aria-hidden="true" />
      </button>
    ) : (
      <CalendarIcon
        size={17}
        className="pointer-events-none absolute right-3 top-1/2 -translate-y-1/2 text-ink-muted"
      />
    )}
  </div>
));
CustomInput.displayName = "CustomInput";

export function CustomDatePicker({
  label,
  value,
  onChange,
  placeholder,
  required,
  clearable=false,
  error,
  className,
  minDate, maxDate, disabled,
}: CustomDatePickerProps) {
  const inputId=useId();
  const errorId=error ? inputId+"-error" : undefined;
  const [calendarOpen, setCalendarOpen] = useState(false);
  const calendarRoot=useRef<HTMLDivElement>(null);
  useModalGuard({open:calendarOpen,dialogRef:calendarRoot,layerRef:calendarRoot,onClose:()=>setCalendarOpen(false),
    initialFocus:()=>calendarRoot.current?.querySelector<HTMLInputElement>("input")?.focus({preventScroll:true})});
  const parsedDate = value ? parse(value, "yyyy-MM-dd", new Date()) : null;
  const selectedDate = parsedDate && isValid(parsedDate) ? parsedDate : null;

  const handleChange = (date: Date | null) => {
    if (date) {
      const formatted = format(date, "yyyy-MM-dd");
      onChange(formatted);
      setCalendarOpen(false);
    } else {
      onChange("");
      setCalendarOpen(false);
    }
  };

  return (
    <div ref={calendarRoot} className={className} style={calendarOpen?{position:"relative"}:undefined}>
      {label && (
        <label htmlFor={inputId} className="mb-1.5 block text-sm font-medium text-ink-primary">
          {label} {required && <span className="text-coral">*</span>}
        </label>
      )}

      <DatePicker
        id={inputId}
        open={calendarOpen}
        onInputClick={() => setCalendarOpen(true)}
        onClickOutside={() => setCalendarOpen(false)}
        onCalendarClose={() => setCalendarOpen(false)}
        shouldCloseOnSelect
        disabled={disabled}
        minDate={minDate ? parse(minDate, "yyyy-MM-dd", new Date()) : undefined}
        maxDate={maxDate ? parse(maxDate, "yyyy-MM-dd", new Date()) : undefined}
        selected={selectedDate}
        onChange={handleChange}
        locale={ptBR}
        dateFormat="dd/MM/yyyy"
        placeholderText={placeholder || "Selecione a data"}
        customInput={<CustomInput ariaLabel={label||"Data"} vaultRequired={required} vaultErrorId={errorId} onVaultClear={clearable?()=>handleChange(null):undefined} />}
        popperClassName="vault-calendar-popper"
        calendarClassName={`
          vault-calendar !rounded-2xl !border !border-surface-border/50 !bg-surface !shadow-vault
          [&_.react-datepicker__triangle]:!hidden
          [&_.react-datepicker__header]:!border-surface-border/50
          [&_.react-datepicker__header]:!bg-surface-raised
          [&_.react-datepicker__current-month]:!text-ink-primary
          [&_.react-datepicker__day-name]:!text-ink-muted
          [&_.react-datepicker__day]:!text-ink-primary
          [&_.react-datepicker__day]:!rounded-lg
          [&_.react-datepicker__day]:!hover:bg-emerald-400/15
          [&_.react-datepicker__day--selected]:!bg-emerald-400
          [&_.react-datepicker__day--selected]:!text-void
          [&_.react-datepicker__day--keyboard-selected]:!bg-emerald-400/25
          [&_.react-datepicker__day--keyboard-selected]:!text-ink-primary
          [&_.react-datepicker__day--today]:!font-bold
          [&_.react-datepicker__day--today]:!text-emerald-400
          [&_.react-datepicker__day--outside-month]:!text-ink-muted/45
          [&_.react-datepicker__navigation-icon::before]:!border-ink-muted
          [&_.react-datepicker__year-dropdown]:!border-surface-border/50
          [&_.react-datepicker__year-dropdown]:!bg-surface
          [&_.react-datepicker__year-option]:!text-ink-primary
          [&_.react-datepicker__year-option]:!hover:bg-surface-raised
          [&_.react-datepicker__month-dropdown]:!border-surface-border/50
          [&_.react-datepicker__month-dropdown]:!bg-surface
          [&_.react-datepicker__month-option]:!text-ink-primary
          [&_.react-datepicker__month-option]:!hover:bg-surface-raised
        `}
        popperPlacement="bottom-start"
        showYearDropdown
        scrollableYearDropdown
        yearDropdownItemNumber={100}
      />

      {error && <p id={errorId} role="alert" className="mt-1 text-xs text-coral">{error}</p>}
    </div>
  );
}
