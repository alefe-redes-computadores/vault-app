// VAULT M3 — catálogo é evidência de referência hidratada, nunca prescrição ou aquisição.
// Sem chamadas ao provider, persistência, ações clínicas ou inferência de estoque.
import type { MedicationReference } from "@/lib/medication-intelligence/types";
import type { CatalogPresentationSuggestion } from "@/lib/medications/form-presentation";
import {
  extractCatalogPresentationDosage,
  getCatalogFormatLabel,
  inferVaultFormatFromOfficialPresentation,
} from "@/lib/medications/catalog-presentation";

export function projectMedicationCatalogChoices(
  catalogReference: MedicationReference | null,
  normalizeCatalogKey: (value: string) => string,
) {
  const catalogPresentations = catalogReference?.presentations ?? [];

  const catalogForms =
    Array.from(
      new Set(
        [
          ...(
            catalogReference
              ?.pharmaceuticalForms ??
            []
          ),

          ...catalogPresentations
            .map(
              (
                presentation
              ) =>
                presentation
                  .pharmaceuticalForm
            )
            .filter(
              (
                value
              ): value is string =>
                Boolean(
                  value
                )
            ),

          ...catalogPresentations.map(
            (
              presentation
            ) =>
              presentation.label
          ),
        ]
      )
    );

  const catalogPresentationSuggestions =
    Array.from(
      new Map<
        string,
        CatalogPresentationSuggestion
      >(
        catalogPresentations
          .map(
            (
              presentation
            ):
              CatalogPresentationSuggestion | null => {
              const declaredIngredients = catalogReference?.activeIngredients ?? [];
              const strengths = presentation.label.match(/\b\d+(?:[.,]\d+)?\s*(?:mg|mcg|µg|ug|g|ui|%)(?![a-z])/gi) ?? [];
              // In a combination the first concentration is not the composition.
              // Preserve the complete source wording; never assign strengths to ingredients by position.
              const dosage = declaredIngredients.length > 1 || strengths.length > 1
                ? presentation.label.trim()
                : extractCatalogPresentationDosage(presentation.label);

              if (
                !dosage
              ) {
                return null;
              }

              const inferredFormat =
                inferVaultFormatFromOfficialPresentation(
                  [
                    presentation.label,
                    presentation.pharmaceuticalForm ??
                      "",
                  ].join(
                    " "
                  )
                );

              const formatLabel =
                getCatalogFormatLabel(
                  inferredFormat
                );

              const key =
                [
                  normalizeCatalogKey(
                    dosage
                  ),
                  inferredFormat ??
                    "unknown",
                  presentation.productId ?? "",
                  presentation.label,
                  presentation.packageDescription ?? "",
                ].join(
                  "|"
                );

              return {
                key,
                dosage,
                format:
                  inferredFormat,
                formatLabel,
                officialLabel:
                  presentation.label,
                packageDescription:
                  presentation.packageDescription ??
                  null,
              };
            }
          )
          .filter(
            (
              item
            ): item is CatalogPresentationSuggestion =>
              item !==
              null
          )
          .map(
            (
              item
            ) => [
              item.key,
              item,
            ]
          )
      ).values()
    )
      .sort(
        (
          a,
          b
        ) =>
          a.dosage.localeCompare(
            b.dosage,
            "pt-BR",
            {
              numeric:
                true,
            }
          )
      )
      .slice(
        0,
        10
      );

  return { catalogForms, catalogPresentationSuggestions };
}

/** Unique, verified product strength for an EMPTY draft. Never use a first match,
 * infer component concentrations, or turn a package count into a dose. */
export function uniqueCatalogDraftStrengthV26(reference:MedicationReference,normalizeKey:(value:string)=>string):string|null {
  const identity=reference.regulatoryIdentity;
  if(identity?.referenceType!=='product'||identity.productId!==reference.id||!reference.sources.some(s=>s.authority==='anvisa'||s.authority==='ministerio_saude'))return null;
  const rows=reference.presentations??[];
  if(!rows.length||rows.some(p=>p.productId!==undefined&&p.productId!==identity.productId))return null;
  const values=rows.map(p=>{
    const strengths=p.label.match(/\\b\\d+(?:[.,]\\d+)?\\s*(?:mg|mcg|µg|ug|g|ui|%)(?![a-z])/gi)??[];
    // Combination concentrations are retained as source evidence for selection, not guessed.
    if((reference.activeIngredients?.length??0)>1||strengths.length>1)return null;
    return extractCatalogPresentationDosage(p.label);
  });
  if(values.some(v=>!v))return null;
  return new Set(values.map(v=>normalizeKey(v!))).size===1?values[0]:null;
}
