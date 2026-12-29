"use client";

import {
  Building2,
  CalendarCheck,
  FileText,
  FlaskConical,
  HeartPulse,
  MapPin,
  Pill,
  Scissors,
  Stethoscope,
  Store,
  UserRound,
} from "lucide-react";
import { MedicationFormatIcon } from "@/components/saude/MedicationFormatIcon";
import { getVaultTreatmentIcon } from "@/lib/health-profile/treatment-icon";
import { getDomainPalette } from "@/lib/ui/semantic-palette";
import type { CanonicalEntityIdentity } from "@/lib/ui/entity-identity";

const CONTAINER_SIZES = {
  sm: "size-8 rounded-lg",
  md: "size-10 rounded-xl",
  lg: "size-12 rounded-2xl",
} as const;

const ICON_SIZES = {
  sm: 15,
  md: 18,
  lg: 22,
} as const;

export function VaultEntityAvatar({
  entity,
  size = "md",
  className = "",
}: {
  entity: CanonicalEntityIdentity;
  size?: "sm" | "md" | "lg";
  className?: string;
}) {
  const palette = getDomainPalette(entity.semanticDomain);
  const boxClass = `${CONTAINER_SIZES[size]} shrink-0 flex items-center justify-center border ${palette.badge} ${className}`;
  const iconSize = ICON_SIZES[size];

  if (entity.avatar.type === "medication") {
    if (entity.avatar.formato || entity.avatar.cores?.length) {
      return (
        <span className={`${CONTAINER_SIZES[size]} shrink-0 flex items-center justify-center border border-surface-border/60 bg-surface ${className}`}>
          <MedicationFormatIcon
            formato={entity.avatar.formato ?? undefined}
            cores={entity.avatar.cores ?? undefined}
            size={iconSize + 4}
          />
        </span>
      );
    }
    return (
      <span className={boxClass}>
        <Pill size={iconSize} aria-hidden="true" />
      </span>
    );
  }

  if (entity.avatar.type === "treatment") {
    const TreatmentIcon = getVaultTreatmentIcon(entity.avatar.icone);
    return (
      <span
        className={`${CONTAINER_SIZES[size]} shrink-0 flex items-center justify-center border border-surface-border/60 bg-surface ${className}`}
        style={entity.avatar.cor ? { color: entity.avatar.cor } : undefined}
      >
        <TreatmentIcon size={iconSize} aria-hidden="true" />
      </span>
    );
  }

  if (entity.avatar.type === "person") {
    return (
      <span
        className={`${CONTAINER_SIZES[size]} shrink-0 flex items-center justify-center border border-emerald-400/30 bg-emerald-500/12 font-bold text-emerald-200 ${className}`}
        style={entity.avatar.cor ? { borderColor: `${entity.avatar.cor}55`, color: entity.avatar.cor } : undefined}
      >
        {entity.avatar.initials ? (
          <span className={size === "sm" ? "text-[11px]" : "text-xs"}>{entity.avatar.initials}</span>
        ) : (
          <UserRound size={iconSize} aria-hidden="true" />
        )}
      </span>
    );
  }

  if (entity.avatar.type === "doctor") {
    return (
      <span className={boxClass}>
        <Stethoscope size={iconSize} aria-hidden="true" />
      </span>
    );
  }

  if (entity.avatar.type === "pharmacy") {
    return (
      <span className={boxClass}>
        <Store size={iconSize} aria-hidden="true" />
      </span>
    );
  }

  if (entity.avatar.type === "exam") {
    return (
      <span className={boxClass}>
        <FlaskConical size={iconSize} aria-hidden="true" />
      </span>
    );
  }

  if (entity.avatar.type === "consulta") {
    return (
      <span className={boxClass}>
        <CalendarCheck size={iconSize} aria-hidden="true" />
      </span>
    );
  }

  if (entity.avatar.type === "surgery") {
    return (
      <span className={boxClass}>
        <Scissors size={iconSize} aria-hidden="true" />
      </span>
    );
  }

  if (entity.avatar.type === "location") {
    return (
      <span className={boxClass}>
        {entity.kind === "hospital" ? (
          <Building2 size={iconSize} aria-hidden="true" />
        ) : (
          <MapPin size={iconSize} aria-hidden="true" />
        )}
      </span>
    );
  }

  if (entity.avatar.type === "document") {
    return (
      <span className={boxClass}>
        <FileText size={iconSize} aria-hidden="true" />
      </span>
    );
  }

  return (
    <span className={boxClass}>
      <HeartPulse size={iconSize} aria-hidden="true" />
    </span>
  );
}
