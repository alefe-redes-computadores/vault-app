"use client";
import { Capacitor, registerPlugin } from "@capacitor/core";
import type { HealthMetric } from "@/lib/health-profile/types";
import type { ConnectRecord, ConnectStatus } from "./types";
interface NativeHealthConnect {
  status(): Promise<ConnectStatus>;
  bindDeviceScope(options:{scopeToken:string;confirmed:true}):Promise<{bound:true}>;
  verifyDeviceScope(options:{scopeToken:string}):Promise<{bound:true}>;
  requestPermissions(options: { types: HealthMetric[] }): Promise<ConnectStatus>;
  read(options: { types: HealthMetric[]; days: number; scopeToken:string }): Promise<{ records: ConnectRecord[]; granted: HealthMetric[] }>;
  openSettings(): Promise<void>;
  nutritionStatus():Promise<{available:boolean;granted:boolean}>;
  requestNutritionPermission():Promise<{available:boolean;granted:boolean}>;
  readNutritionPage(options:{start:string;end:string;cursor:string|null;scopeToken:string}):Promise<import("@/lib/vital/nutrition-f2/health-connect-native").NativeNutritionPage>;
}
const native = registerPlugin<NativeHealthConnect>("VaultHealthConnect");
export function connectAvailable() { return Capacitor.getPlatform() === "android" && Capacitor.isPluginAvailable("VaultHealthConnect"); }
export async function connectStatus(): Promise<ConnectStatus> {
  if (Capacitor.getPlatform() !== "android") return { availability: "web", granted: [] };
  if (!connectAvailable()) return { availability: "apk_update", granted: [] };
  return native.status();
}
export const healthConnectBridge = native;
