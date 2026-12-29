"use client";
import type { ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AlertCircle, ChevronRight, FileText, FlaskConical, FolderLock, Landmark, Package, Stethoscope, Syringe } from "lucide-react";
import { useHapticFeedback } from "@/lib/haptics";
import type { AlertaVisaoGeral } from "@/lib/health-insights";
import type { AlertLevel } from "@/lib/health-utils";

export type DashboardAlertKind =
  | AlertaVisaoGeral["tipo"]
  | "documento";

export type DashboardAlert = {
  id: string;

  title: string;

  subtitle: string;

  level: AlertLevel;

  kind: DashboardAlertKind;

  href: string;

  daysUntil:
    | number
    | null;

  icon:
    ReactNode;

  color: string;
};

export function getAlertIcon(
  kind: DashboardAlertKind
): ReactNode {
  switch (kind) {
    case "consulta":
      return (
        <Stethoscope size={17} />
      );

    case "exame":
      return (
        <FlaskConical size={17} />
      );

    case "cirurgia":
      return (
        <Syringe size={17} />
      );

    case "receita":
      return (
        <FileText size={17} />
      );

    case "estoque":
      return (
        <Package size={17} />
      );

    case "sus":
      return (
        <Landmark size={17} />
      );

    case "documento":
      return (
        <FolderLock size={17} />
      );

    default:
      return (
        <AlertCircle size={17} />
      );
  }
}

function getAlertKindLabel(
  kind: DashboardAlertKind
): string {
  switch (kind) {
    case "consulta":
      return "Consulta";

    case "exame":
      return "Exame";

    case "cirurgia":
      return "Cirurgia";

    case "receita":
      return "Receita";

    case "estoque":
      return "Estoque";

    case "sus":
      return "SUS";

    case "documento":
      return "Documento";

    default:
      return "Saúde";
  }
}

function getAlertBadgeLabel(
  alert: DashboardAlert
): string {
  if (
    alert.kind === "estoque" &&
    alert.daysUntil !== null &&
    alert.daysUntil >= 0
  ) {
    if (
      alert.daysUntil === 0
    ) {
      return "Sem estoque";
    }

    return `~${alert.daysUntil} ${
      alert.daysUntil === 1
        ? "dia"
        : "dias"
    }`;
  }

  if (
    alert.daysUntil !== null
  ) {
    if (
      alert.daysUntil < 0
    ) {
      const overdue =
        Math.abs(
          alert.daysUntil
        );

      return `${overdue} ${
        overdue === 1
          ? "dia"
          : "dias"
      } atrás`;
    }

    if (
      alert.daysUntil === 0
    ) {
      return "Hoje";
    }

    return `${alert.daysUntil} ${
      alert.daysUntil === 1
        ? "dia"
        : "dias"
    }`;
  }

  switch (alert.level) {
    case "urgente":
      return "Urgente";

    case "atencao":
      return "Atenção";

    default:
      return "Informação";
  }
}

export function AlertRow({
  alert,
}: {
  alert: DashboardAlert;
}) {
  const router = useRouter();

  const {
    trigger,
  } = useHapticFeedback();

  return (
    <button
      onClick={() => {
        trigger("vibrate");

        router.push(
          alert.href
        );
      }}
      aria-label={`${getAlertKindLabel(alert.kind)}. ${alert.title}. ${alert.subtitle}. ${getAlertBadgeLabel(alert)}. Abrir detalhes`}
      className="flex min-h-14 w-full min-w-0 items-center justify-between gap-3 rounded-[22px] border border-surface-border/70 bg-surface p-4 text-left shadow-sm transition-[background-color,transform,border-color] active:scale-[0.985] focus-visible:outline focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-ice motion-reduce:transform-none motion-reduce:transition-none"
    >
      <div className="flex min-w-0 flex-1 items-center gap-3">
        <div
          className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl"
          style={{
            backgroundColor:
              `${alert.color}18`,

            color:
              alert.color,
          }}
        >
          {alert.icon}
        </div>

        <div className="min-w-0 flex-1">
          <div className="mb-1 flex items-center gap-1.5">
            <span className="rounded-full border border-surface-border/60 bg-surface-raised px-2 py-0.5 text-[11px] font-medium leading-tight text-ink-muted">
              {getAlertKindLabel(
                alert.kind
              )}
            </span>
          </div>

          <p className="line-clamp-1 text-sm font-semibold leading-snug text-ink-primary">
            {alert.title}
          </p>

          <p className="mt-1 line-clamp-2 text-xs leading-relaxed text-ink-muted">
            {alert.subtitle}
          </p>
        </div>
      </div>

      <div className="flex shrink-0 flex-col items-end gap-2">
        <span
          className="whitespace-nowrap rounded-full px-2.5 py-1 text-[11px] font-semibold leading-tight"
          style={{
            backgroundColor:
              `${alert.color}18`,

            color:
              alert.color,
          }}
        >
          {getAlertBadgeLabel(
            alert
          )}
        </span>

        <ChevronRight
          size={15}
          className="text-ink-faint"
        />
      </div>
    </button>
  );
}

/** VT05–VT09: single authoritative alert surface. Renders one card directly,
 * or a contextual horizontal snap collection when multiple equivalent alerts exist. */
export function AlertCollection({
  alerts,
  ariaLabel = "Alertas em destaque",
}: {
  alerts: readonly DashboardAlert[];
  ariaLabel?: string;
}) {
  if (!alerts.length) return null;
  if (alerts.length === 1) return <AlertRow alert={alerts[0]} />;
  return (
    <div
      role="region"
      aria-label={ariaLabel}
      className="-mx-1 flex snap-x snap-mandatory gap-2.5 overflow-x-auto overscroll-x-contain px-1 pb-1"
    >
      {alerts.map((alert) => (
        <div key={alert.id} className="w-[88%] max-w-[360px] shrink-0 snap-start">
          <AlertRow alert={alert} />
        </div>
      ))}
    </div>
  );
}
