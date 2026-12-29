// components/ui/AvatarMedico.tsx
"use client";

import { Stethoscope } from "lucide-react";

interface AvatarMedicoProps {
  nome: string;
  tamanho?: number;
}

const SIZE_CLASSES: Record<number, string> = {
  10: "h-10 w-10",
  11: "h-11 w-11",
  12: "h-12 w-12",
  14: "h-14 w-14",
  16: "h-16 w-16",
};

export function AvatarMedico({ nome, tamanho = 14 }: AvatarMedicoProps) {
  const initial = nome.trim().charAt(0).toUpperCase() || "M";
  const sizeClass = SIZE_CLASSES[tamanho] ?? "h-14 w-14";
  const textSize = tamanho >= 14 ? "text-2xl" : "text-lg";

  return (
    <div className="relative shrink-0">
      <div className={`flex ${sizeClass} items-center justify-center rounded-full border-2 border-sky-400/25 bg-sky-400/10 ${textSize} font-bold text-sky-300`}>
        {initial}
      </div>
      <div className="absolute -bottom-0.5 -right-0.5 flex h-5 w-5 items-center justify-center rounded-full border border-surface-border/50 bg-void">
        <Stethoscope size={12} className="text-sky-300" />
      </div>
    </div>
  );
}
