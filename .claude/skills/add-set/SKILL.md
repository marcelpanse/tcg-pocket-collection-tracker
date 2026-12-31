---
name: add-set
description: Add a new TCG Pocket expansion set to the project, with its cards, images and logo imported from Pokémon Zone. Use when asked to add a new set, expansion, or pack.
---

# Add New Set

Card data, card images and set logos all come from Pokémon Zone's game data (`pnpm import-pokemon-zone`).
The set itself (id, internalId, packs, colors, pack structure, translations) has to be declared by hand first:
the importer skips expansions that are not in `CardsDB.ts` (it logs `Skipped expansions missing from CardsDB`).

## Step 1 — Download the Pokémon Zone data

Follow steps 1–6 of the `import-pokemon-zone` skill (download `pz-game-data.json` and `pz-card-data.json`
through the browser). Do **not** run the import yet.

## Step 2 — Gather the set details

```bash
pnpm pz-set-info        # every expansion in the Pokémon Zone data that is not in CardsDB yet
pnpm pz-set-info C2     # or a specific one
```

It prints the expansion id and name, release date, packs, card count, rarity ranges, mission-only cards,
possible babies, the next free `internalId` and free pack colors. From that, derive:

| Field | Source |
| --- | --- |
| Set ID | Pokémon Zone `expansionId` (e.g. `C2`). Promos are `PROMO-X` there and `P-X` here. |
| Display name | Pokémon Zone name, e.g. `Legend of the Silver Ocean` |
| `name` (i18n key) | display name lowercased, spaces removed: `legendofthesilverocean` |
| `internalId` | suggested by the script: highest non-promo `internalId` + 1. Promos use 192+. |
| Packs | one per Pokémon Zone pack. Single pack: `<name>pack`. Several packs named like `Dual Fusion: Pikachu`: `pikachupack`, the importer derives that name from the part after `: `, so it must match. |
| Pack colors | from the script's free colors, one per pack, spread out |
| `containsShinies` | the set has `S` / `SSR` rarities |
| `containSixthCardBabies` | the script's "possible babies" are a hint; confirm with the user if unsure |
| `sixthCardShinies` | `'standard'` for 5-card sets with shinies (since B1 they only come as a bonus sixth card); otherwise leave it out |
| `containsLinkedCards` | `false` unless the user says otherwise (deluxe packs) |
| `cardsPerPack` | 5 for regular packs |
| `tradeable` / `openable` | `true` unless the user says otherwise |

Show the user a short summary of these values and only ask about the ones you could not derive or that look
unusual. Then perform all of the following steps.

## Step 3 — `frontend/src/types/index.ts`

Add the new set ID to the front of the `expansionIds` array (newest first):
```ts
export const expansionIds = ['<NEW_ID>', 'C1', ...] as const
```

## Step 4 — `frontend/src/lib/CardsDB.ts`

Add the expansion entry after the last regular set, before the promo sets comment
(`// Pack colors should have saturation ...`):
```ts
{
  name: '<nameLowercase>',
  id: '<ID>',
  internalId: <internalId>,
  packs: [{ name: '<packname>', color: '<color>' }],
  tradeable: true,
  openable: true,
  packStructure: {
    containsShinies: <true|false>,
    containSixthCardBabies: <true|false>,
    sixthCardShinies: 'standard', // leave out if the set has no sixth-card shinies
    containsLinkedCards: <true|false>,
    cardsPerPack: 5,
  },
},
```
All `packStructure` fields except `sixthCardShinies` are required by the `PackStructure` type.

## Step 5 — Locale files (all 6 locales)

`frontend/public/locales/{en-US,es-ES,it-IT,pt-BR,de-DE,fr-FR}/common/sets.json`: add after the previous set's key:
```json
"<nameLowercase>": "<Display Name>",
```

`frontend/public/locales/{en-US,es-ES,it-IT,pt-BR,de-DE,fr-FR}/common/packs.json`: add after the previous set's
pack (en-US: before `"everypack"`):
```json
"<packname>": "<Pack Display Name>",
```

Non-English locales get the English name as placeholder; tell the user the translations are still open.
The series group in the expansion filter is derived from the ID (`C2` → Series C), nothing to add for that.

## Step 6 — Run the import

```bash
pnpm import-pokemon-zone
```
Use a generous timeout. It writes `cards.json`, downloads the card images and the set logo
(`frontend/public/images/sets/en-US/<ID>.webp`), updates `mission-only-cards.json`, scan hashes, image locales
and `scripts/sql/output/bulk-insert.sql`.

Check the output:
- `New card <ID>-…` lines for the new set, and no `Skipped expansions` for it.
- No `Cards missing from Pokémon Zone data` and no `Failed to download` warnings.
- `Mission-only cards` lists the new set's mission rewards, if any.

## Step 7 — Verify

```bash
pnpm verify-cards main   # no existing card disappeared or changed internal_id
pnpm build
```

## Step 8 — Report and remind

Summarize the new set (card count, rarities, mission-only cards) and the `git status`. Remind the user:
- **Apply `scripts/sql/output/bulk-insert.sql`** in the Supabase SQL editor after merging (`TRUNCATE` +
  `INSERT` on `cards_list`). Until then `get-trading-partners` ignores the new set in trade matching.
- **Missions:** run the `scrape-missions` skill for `frontend/assets/themed-collections/<ID>-missions.json`
  (optional, the app works without it).
- **Translations** of the set and pack names, if the placeholders were used.

## Important notes

- `internalId` must **never change** after a set is released — the DB encoding depends on it.
- **Rarity is part of `internal_id`** (low 6 bits — see `scripts/encoder.ts`), so correcting a card's
  rarity *after* release changes its id and orphans user data in `card_amounts` and `decks.cards`.
  That needs a remapping migration plus a localStorage cache-key bump, not just a reimport — see
  `scripts/sql/migrations/2026-08-b4a-rarity-remap.sql`. The importer never changes existing ids on its own:
  it matches cards by their in-game id and keeps the `internal_id` already in `cards.json`.
- Cards without a rarity symbol (like the SP1 Mews) have negative numbers in the game; the importer numbers
  them after the last regular card and stores them as rarity `P`.
