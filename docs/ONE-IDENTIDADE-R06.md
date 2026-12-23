# Identidade visual ONE R06 (Signature Edition) — ONE VAULT

Determinação do proprietário (23/12/2026). Os masters são autoridade visual obrigatória: não redesenhar nem reinterpretar. Manual e mandato em `brand/r06/`.

- Assinatura `#9180FF` (símbolo claro `#6550D0`), marfim `#F5F3ED`, raio 27/120. Sem moldura branca.
- Maskable, adaptativo Android e Apple touch: marfim integral com a arte na área segura. Notificação e ícone monocromático: escudo branco. Favicon: escudo sem a barra.
- Variantes: `node scripts/generate-brand-r06.cjs` (saídas versionadas); Android: `scripts/apply-android-brand-r06.cjs`; proteção: `scripts/test-brand-r06.cjs`.

## Substituído

Ícones, favicon, matriz transparente, splash, ícone de notificação e a geração por `@capacitor/assets` no `build-android.yml`. Cache do service worker `v25-6` → `v25-7`; cor de notificação `#2FE3C9` → `#9180FF`.

## Preservado

`appId`, assinatura, sessão, IndexedDB, sincronização e dados. Nome exibido do app continua "Vault" (renomear para "ONE VAULT" aguarda decisão do proprietário).

## Pendente

Confirmação visual do proprietário antes de publicar. APK não compilado; launcher, notificação real, splash e atualização in-place exigem homologação física. Os workflows de laboratório antigos (`guardian-*`) ainda usam a geração anterior.

## Abertura animada

`BrandOpening` usa a geometria do master: entrada curta e, enquanto o app carrega de verdade, a barra da assinatura indica o carregamento. Sem espera artificial; respeita movimento reduzido. Usada na abertura, no carregamento e no login onde houver.
