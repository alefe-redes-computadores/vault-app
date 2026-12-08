"use client";

import type { ReactNode } from "react";
import { SlidersHorizontal } from "lucide-react";
import { BottomSheet } from "@/components/ui/BottomSheet";
import { Button } from "@/components/ui/Button";

interface FilterSheetProps {
  onClose: () => void;
  onClear: () => void;
  onApply: () => void;
  children: ReactNode;
}

export function FilterSheet({ children, onClose, onClear, onApply }: FilterSheetProps) {
  return (
    <BottomSheet isOpen onClose={onClose} title="Filtros"
      titleIcon={<SlidersHorizontal size={20} className="text-ice" aria-hidden="true" />}
      footer={<div className="flex gap-2">
        <Button variant="ghost" onClick={onClear}>Limpar</Button>
        <Button fullWidth onClick={onApply}>Aplicar filtros</Button>
      </div>}>
      {children}
    </BottomSheet>
  );
}
