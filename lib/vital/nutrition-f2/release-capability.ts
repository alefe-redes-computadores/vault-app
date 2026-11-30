import type {CatalogAuthority} from './catalog-authority';
/** The review tree deliberately has no activation token or environment override.
 * Change only in a certified cumulative release after DB, migration, Android and Guardian gates. */
import type {INTEGRATED_MEAL_REVIEW,EXACT_PAIR_REVIEW,EXACT_PAIR_ARCHIVE} from './remote-meal';
import type {PLAN_TARGET_REVIEW} from '../supabase-transport';
export type VitalF2Release={baseline:string;protocol:'vault-vital-f2-meal-v1';enabled:true;integratedMealReview:typeof INTEGRATED_MEAL_REVIEW;recipes?:true;recipeProtocol?:'vault-vital-f2-recipe-v1';exactPairReview?:typeof EXACT_PAIR_REVIEW;exactPairArchive?:typeof EXACT_PAIR_ARCHIVE;nutritionImport?:true;catalogAuthority?:CatalogAuthority}&({planTargets?:never;planTargetProtocol?:never}|{planTargets:true;planTargetProtocol:typeof PLAN_TARGET_REVIEW});
export function certifiedVitalF2Release():VitalF2Release|null{return null;}
