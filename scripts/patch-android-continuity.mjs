import fs from "node:fs";

const manifestPath = "android/app/src/main/AndroidManifest.xml";
if (!fs.existsSync(manifestPath)) {
  throw new Error(`AndroidManifest.xml não encontrado em ${manifestPath}`);
}

const REQUIRED_CONFIG_TOKENS = [
  "orientation",
  "keyboardHidden",
  "keyboard",
  "screenSize",
  "smallestScreenSize",
  "locale",
  "layoutDirection",
  "fontScale",
  "screenLayout",
  "density",
  "uiMode",
  "navigation",
];

let xml = fs.readFileSync(manifestPath, "utf8");
const activityMatch = xml.match(/<activity\b[^>]*>/);
if (!activityMatch) {
  throw new Error("Tag <activity> não encontrada no AndroidManifest.xml");
}

let activityTag = activityMatch[0];

if (/android:configChanges="([^"]*)"/.test(activityTag)) {
  activityTag = activityTag.replace(/android:configChanges="([^"]*)"/, (_m, existing) => {
    const tokens = new Set(
      String(existing)
        .split("|")
        .map((t) => t.trim())
        .filter(Boolean)
    );
    for (const token of REQUIRED_CONFIG_TOKENS) tokens.add(token);
    return `android:configChanges="${Array.from(tokens).join("|")}"`;
  });
} else {
  activityTag = activityTag.replace(
    />$/,
    ` android:configChanges="${REQUIRED_CONFIG_TOKENS.join("|")}">`
  );
}

if (/android:alwaysRetainTaskState="[^"]*"/.test(activityTag)) {
  activityTag = activityTag.replace(
    /android:alwaysRetainTaskState="[^"]*"/,
    'android:alwaysRetainTaskState="true"'
  );
} else {
  activityTag = activityTag.replace(/>$/, ' android:alwaysRetainTaskState="true">');
}

xml = xml.replace(activityMatch[0], activityTag);
fs.writeFileSync(manifestPath, xml, "utf8");
console.log("Continuity AndroidManifest patch aplicado:", manifestPath);
