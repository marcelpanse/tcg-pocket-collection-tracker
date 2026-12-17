// Prints what the add-set skill needs to know about expansions that are in the Pokémon Zone data but not in CardsDB yet
// (or about the given expansion ids): name, packs, rarity ranges, shiny ranges, mission-only cards, and a free pack color.
// Run: pnpm pz-set-info [ID ...]   (reads pz-game-data.json and pz-card-data.json, see the import-pokemon-zone skill)

import fs from 'node:fs'
import { expansions } from '../frontend/src/lib/CardsDB'

interface PzCard {
  cardId: string
  rarity: string
  name: string
  expansionCollectionNumbers: { expansionId: string; collectionNumber: number }[]
  pokemon: { hp: number; weaknessType: string } | null
  foundInPacks: string[]
  variants: PzCard[]
}

interface PzGameData {
  packs: { packId: string; name: string }[]
  expansions: { expansionId: string; name: string; packIds: string[]; displaySchedule?: { openAt: string } }[]
}

const gameData = JSON.parse(fs.readFileSync('pz-game-data.json', 'utf8')) as PzGameData
const pzCards = new Map<string, PzCard>()
const flatten = (card: PzCard) => {
  pzCards.set(card.cardId, card)
  card.variants.forEach(flatten)
}
;(JSON.parse(fs.readFileSync('pz-card-data.json', 'utf8')) as { cards: PzCard[] }).cards.forEach(flatten)

const known = new Set(expansions.map((e) => e.id.replace(/^P-/, 'PROMO-')))
const requested = process.argv.slice(2)
const targets = gameData.expansions.filter((e) => (requested.length ? requested.includes(e.expansionId) : !known.has(e.expansionId)))
if (targets.length === 0) {
  console.log('No new expansions in the Pokémon Zone data.')
}

// Pack colors: saturation 37.5%, value 75%, hue at least 12° away from every other pack
const hueOf = (hex: string) => {
  const [r, g, b] = [1, 3, 5].map((i) => Number.parseInt(hex.slice(i, i + 2), 16))
  const max = Math.max(r, g, b)
  const d = max - Math.min(r, g, b)
  if (d === 0) {
    return undefined
  }
  const h = max === r ? ((g - b) / d) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  return (h * 60 + 360) % 360
}
const toHex = (h: number) => {
  const [max, min] = [192, 120]
  const x = (n: number) => {
    const k = (n + h / 60) % 6
    return Math.round(max - (max - min) * Math.max(0, Math.min(k, 4 - k, 1)))
  }
  return `#${[x(5), x(3), x(1)].map((v) => v.toString(16).padStart(2, '0')).join('')}`
}
const usedHues = expansions.flatMap((e) => e.packs.map((p) => hueOf(p.color))).filter((h) => h !== undefined)
const freeColors = Array.from({ length: 360 }, (_, h) => h)
  .filter((h) => usedHues.every((u) => Math.min(Math.abs(h - u), 360 - Math.abs(h - u)) >= 12))
  .map(toHex)

let nextInternalId = Math.max(...expansions.filter((e) => !e.promo).map((e) => e.internalId)) + 1

for (const expansion of targets) {
  const cards = [...pzCards.values()].flatMap((card) =>
    card.expansionCollectionNumbers.filter((n) => n.expansionId === expansion.expansionId).map((n) => ({ ...card, nr: n.collectionNumber })),
  )
  cards.sort((a, b) => a.nr - b.nr)
  const ranges = new Map<string, number[]>()
  for (const card of cards) {
    ranges.set(card.rarity, [...(ranges.get(card.rarity) ?? []), card.nr])
  }

  console.log(`\n== ${expansion.expansionId}: ${expansion.name} (opens ${expansion.displaySchedule?.openAt ?? '?'})`)
  console.log(`Suggested internalId: ${known.has(expansion.expansionId) ? '(already in CardsDB)' : nextInternalId++}`)
  console.log(`Packs: ${expansion.packIds.map((id) => gameData.packs.find((p) => p.packId === id)?.name ?? id).join(' | ')}`)
  console.log(`Cards: ${cards.length}`)
  for (const [rarity, nrs] of ranges) {
    console.log(`  ${rarity.padEnd(4)} ${String(nrs.length).padStart(3)}  ${nrs[0]}-${nrs.at(-1)}`)
  }
  console.log(
    `Mission-only (in no pack): ${
      cards
        .filter((c) => c.foundInPacks.length === 0)
        .map((c) => `${c.nr} ${c.name}`)
        .join(', ') || 'none'
    }`,
  )
  console.log(
    `Possible babies (30 HP, no weakness): ${
      cards
        .filter((c) => c.pokemon?.hp === 30 && c.pokemon.weaknessType === 'UNSPECIFIED')
        .map((c) => `${c.nr} ${c.name}`)
        .join(', ') || 'none'
    }`,
  )
}

if (freeColors.length > 0) {
  console.log(`\nFree pack colors (pick one per pack, spread out): ${freeColors.join(' ')}`)
} else {
  // No hue is 12° away from every pack anymore: suggest the middle of the largest gap
  const sorted = usedHues.toSorted((a, b) => a - b)
  const gaps = sorted.map((h, i) => [h, (sorted[(i + 1) % sorted.length] - h + 360) % 360 || 360] as const)
  const [start, size] = gaps.reduce((best, gap) => (gap[1] > best[1] ? gap : best))
  console.log(`\nNo pack color is 12° away from every pack anymore. Largest gap: ${toHex((start + size / 2) % 360)} (${size.toFixed(0)}° wide)`)
}
