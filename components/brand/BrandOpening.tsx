/**
 * Abertura ONE R06: geometria do master oficial (brand/r06). A barra da assinatura é o indicador
 * de carregamento enquanto a prontidão real não chega — nunca há espera artificial.
 */
export function BrandOpening({ size = 148, loading = true, className = '' }: { size?: number; loading?: boolean; className?: string }) {
  return (
    <svg className={`r06-opening ${className}`} data-loading={loading} width={size} height={size} viewBox="14 10 92 100" role="img" aria-label="ONE VAULT">
      <g transform="translate(6 0) scale(.9)">
        <path className="r06-draw" pathLength={1} d="M60 19 L94 34 V60 Q94 86 60 102 Q26 86 26 60 V34Z" stroke="currentColor" strokeWidth="5" strokeLinejoin="round" fill="none" />
        <path className="r06-name" d="M38 41 L60 83 L82 41 H69 L60 61 L51 41Z" fill="currentColor" />
      </g>
      <rect x="39" y="103" width="42" height="3.5" rx="1.75" fill="#9180FF" className="r06-track" />
      <rect x="39" y="103" width="42" height="3.5" rx="1.75" fill="#9180FF" className="r06-bar" />
    </svg>
  );
}
