import { Heart, Siren } from 'lucide-react'
import { Fragment, useEffect, useState } from 'react'
import { useTranslation } from 'react-i18next'
import { useNavigate } from 'react-router'
import { DropdownFilter } from '@/components/Filters'
import Footer from '@/components/Footer.tsx'
import DeckbuildingFilter from '@/components/filters/DeckbuildingFilter'
import RarityFilter from '@/components/filters/RarityFilter'
import { RadialChart } from '@/components/RadialChart'
import { Spinner } from '@/components/Spinner'
import { Alert, AlertDescription } from '@/components/ui/alert'
import { AlertTitle } from '@/components/ui/alert.tsx'
import { Progress } from '@/components/ui/progress'
import { expansions } from '@/lib/CardsDB.ts'
import { getFilteredCards } from '@/lib/filters'
import { pullRate } from '@/lib/stats'
import { GradientCard } from '@/pages/overview/components/GradientCard.tsx'
import { useCollection } from '@/services/collection/useCollection'
import type { Card, CollectionRow, Expansion, Rarity } from '@/types'

const numberOptions = ['uncollected', 1, 2, 3, 4, 5] as const
type NumberOption = (typeof numberOptions)[number]

function getUniqueCount(cards: Card[]) {
  return new Set(cards.map((c) => c.internal_id)).size
}

function Overview() {
  const { data: ownedCards = new Map<number, CollectionRow>(), isLoading } = useCollection()
  const navigate = useNavigate()

  const { t } = useTranslation(['pages/overview', 'filters', 'common/sets', 'expansion-overview'])

  const [collectionCount, setCollectionCount] = useState('')
  const [usersCount, setUsersCount] = useState('')

  const ownedCardsCount = () => {
    // Count from the card database (same logic as CollectionCards.totalOwned) so orphaned
    // collection rows — card_ids no longer present in allCards — don't inflate the total.
    let total = 0
    const countedIds = new Set<number>()
    for (const card of getFilteredCards({}, ownedCards)) {
      if (card.collected && !countedIds.has(card.internal_id)) {
        total += card.amount_owned ?? 0
        countedIds.add(card.internal_id)
      }
    }
    return total
  }

  const [filters, setFilters] = useState<{ rarity: Rarity[]; number: NumberOption; deckbuildingMode: boolean }>(() => {
    const savedFilters = localStorage.getItem('overview-filters')
    return savedFilters ? JSON.parse(savedFilters) : { rarity: [], number: 1, deckbuildingMode: false }
  })

  useEffect(() => {
    fetch('https://vcwloujmsjuacqpwthee.supabase.co/storage/v1/object/public/stats/stats.json')
      .then((response) => response.json())
      .then((data) => {
        setCollectionCount(data.collectionCount)
        setUsersCount(data.usersCount)
      })
  }, [])

  useEffect(() => localStorage.setItem('overview-filters', JSON.stringify(filters)), [filters])

  const availableCards = getFilteredCards(filters, ownedCards)
  // The dropdown yields strings (also persisted that way in localStorage), so normalize to a number here.
  const wantedNumber = filters.number === 'uncollected' ? 'uncollected' : Number(filters.number)
  const isCollected = (card: Card) => {
    if (wantedNumber !== 'uncollected') {
      return (card.amount_owned ?? 0) >= wantedNumber
    }
    // Cards marked as collected count even with 0 copies left, e.g. after trading away the only copy.
    const ids = filters.deckbuildingMode ? card.alternate_versions : [card.internal_id]
    return (card.amount_owned ?? 0) > 0 || ids.some((id) => ownedCards.get(id)?.collected)
  }
  const collectedCards = availableCards.filter(isCollected)
  const wantedCards = availableCards.filter((card) => !isCollected(card))

  const getHighestProbabilityPack = () => {
    let newHighestProbabilityPack: { packName: string; percentage: number; fill: string; expansion: Expansion } | undefined
    // 1-card special packs (SP1) open weekly from their own hourglasses, not regular stamina, so they never compete for
    // "best pack to open" (their near-100% new-card chance would always win). They still show in the table below.
    const filteredExpansions = expansions.filter((expansion) => expansion.openable && expansion.packStructure?.cardsPerPack !== 1)
    for (const expansion of filteredExpansions) {
      const pullRates = expansion.packs
        .filter((p) => p.name !== 'everypack')
        .map((pack) => ({
          packName: pack.name,
          percentage: pullRate(wantedCards, expansion, pack, filters.deckbuildingMode),
          fill: pack.color,
          expansion,
        }))
      const highestProbabilityPackCandidate = pullRates.sort((a, b) => b.percentage - a.percentage)[0]
      if (highestProbabilityPackCandidate.percentage > (newHighestProbabilityPack?.percentage ?? -1)) {
        newHighestProbabilityPack = highestProbabilityPackCandidate
      }
    }
    return newHighestProbabilityPack
  }
  const highestProbabilityPack = getHighestProbabilityPack()

  if (isLoading) {
    return <Spinner size="lg" overlay />
  }

  return (
    <main>
      <article className="mx-auto max-w-7xl px-4">
        {ownedCards.size === 0 && (
          <Alert className="mb-8 border-1 border-neutral-700 shadow-none">
            <Siren className="h-4 w-4" />
            <AlertTitle>{t('dontHaveCards.title')}</AlertTitle>
            <AlertDescription>{t('dontHaveCards.description')}</AlertDescription>
          </Alert>
        )}

        <div className="mb-4 flex items-center gap-2 flex-wrap">
          <RarityFilter
            rarityFilter={filters.rarity}
            setRarityFilter={(rarity) => setFilters((prev) => ({ ...prev, rarity }))}
            deckbuildingMode={filters.deckbuildingMode}
          />
          <DropdownFilter
            label={t('f-number.numberCards', { ns: 'filters' })}
            options={numberOptions}
            value={filters.number}
            show={(x) => (x === 'uncollected' ? t('f-number.uncollected', { ns: 'filters' }) : x)}
            onChange={(number) => setFilters((prev) => ({ ...prev, number }))}
          />
          <div className="grow" />
          <DeckbuildingFilter
            deckbuildingMode={filters.deckbuildingMode}
            setDeckbuildingMode={(deckbuildingMode) => setFilters((prev) => ({ ...prev, deckbuildingMode }))}
          />
        </div>

        <section className="grid grid-cols-8 gap-4 sm:gap-4">
          <div className="col-span-8 md:col-span-2 flex flex-col items-center justify-center rounded-lg border-1 border-neutral-700 bg-neutral-800 border-solid p-3 sm:p-6 md:p-8">
            <h2 className="font-bold mb-4 text-center text-base sm:text-lg md:text-3xl">{t('uniqueCards')}</h2>
            <RadialChart
              value={availableCards.length === 0 ? 0 : getUniqueCount(collectedCards) / getUniqueCount(availableCards)}
              label={String(getUniqueCount(collectedCards))}
              sublabel={`/ ${getUniqueCount(availableCards)}`}
              color="#92C5FD"
              strokeWidth={24}
            />
            <h2 className="mt-6 text-balance text-center text-sm sm:text-md md:text-md">
              {wantedNumber === 'uncollected'
                ? t('numberOfCopies-collected')
                : wantedNumber === 1
                  ? t('numberOfCopies-single')
                  : t('numberOfCopies-plural', { numberFilter: wantedNumber })}
            </h2>
          </div>
          <GradientCard
            title={highestProbabilityPack?.packName ?? ''}
            subtitle={highestProbabilityPack ? t(highestProbabilityPack.expansion.name, { ns: 'common/sets' }) : undefined}
            onClick={
              highestProbabilityPack
                ? () => {
                    const { expansion, packName } = highestProbabilityPack
                    navigate(expansion.packs.length > 1 ? `/collection?expansion=${expansion.id}&pack=${packName}` : `/collection?expansion=${expansion.id}`)
                  }
                : undefined
            }
            percentage={highestProbabilityPack?.percentage ?? 0}
            className="col-span-8 md:col-span-4 col-start-1 md:col-start-3"
            backgroundColor={highestProbabilityPack?.fill}
          />
          <div className="col-span-8 md:col-span-2 flex flex-col items-center justify-center rounded-lg border-1 border-neutral-700 bg-neutral-800 border-solid p-3 sm:p-6 md:p-8">
            <h2 className="mb-1 text-center text-base sm:text-lg md:text-2xl">{t('youHave')}</h2>
            <h1 className="mb-2 text-balance text-center font-semibold text-2xl sm:text-3xl md:text-7xl">{ownedCardsCount()}</h1>
            <h2 className="text-balance text-center text-base sm:text-lg md:text-2xl">{t('cardsTotal')}</h2>
          </div>
        </section>

        <div className="w-full mx-auto mt-4 overflow-hidden rounded-lg border border-neutral-700 bg-neutral-800">
          <table className="w-full table-fixed">
            <thead className="z-10 bg-neutral-700">
              <tr>
                <th className="text-left w-1/4 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">{t('table.expansion')}</th>
                <th className="text-left w-1/2 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">{t('table.collectedCards')}</th>
                <th className="text-left w-1/4 px-4 py-3 text-xs font-semibold uppercase tracking-wider text-neutral-400">{t('table.newCard')}</th>
              </tr>
            </thead>
            <tbody>
              {expansions
                .toReversed()
                .filter((expansion) => expansion.openable)
                .map((expansion, expansionIndex) => {
                  const collected = collectedCards.filter((c) => c.expansion === expansion.id)
                  const available = availableCards.filter((c) => c.expansion === expansion.id)
                  const collectedPack = Object.groupBy(collected, (c) => c.pack)
                  const availablePack = Object.groupBy(available, (c) => c.pack)
                  const isEven = expansionIndex % 2 === 0
                  return (
                    <Fragment key={expansion.id}>
                      <tr
                        className={`${isEven ? 'bg-neutral-800/50' : ''} border-t border-neutral-700 cursor-pointer hover:bg-neutral-700/50 transition-colors`}
                        onClick={() => navigate(`/collection?expansion=${expansion.id}`)}
                      >
                        <td className="px-4 py-3 font-medium">{t(expansion.name, { ns: 'common/sets' })}</td>
                        <td className="px-4 py-3">
                          <Progress
                            className="sm:inline-block sm:w-1/2 sm:mr-2"
                            value={(collected.length / available.length) * 100}
                            barColor={expansion.packs[0].color}
                            title={`${((collected.length / available.length) * 100).toFixed(1)}%`}
                          />
                          {collected.length} / {available.length}
                        </td>
                        <td className="px-4 py-3">
                          {expansion.packs.length === 1 &&
                            (() => {
                              const pct = 100 * pullRate(wantedCards, expansion, expansion.packs[0], filters.deckbuildingMode)
                              return <span className={pct >= 10 ? 'text-green-400' : pct >= 3 ? 'text-yellow-400' : 'text-neutral-500'}>{pct.toFixed(1)}%</span>
                            })()}
                        </td>
                      </tr>
                      {expansion.packs.length > 1 &&
                        expansion.packs.map((pack) => {
                          const nCardsOwned = (collectedPack[pack.name] ?? []).length
                          const nTotalCards = (availablePack[pack.name] ?? []).length
                          return (
                            <tr
                              key={`${expansion.name}-${pack.name}`}
                              className={`${isEven ? 'bg-neutral-800/50' : ''} cursor-pointer hover:bg-neutral-700/50 transition-colors`}
                              onClick={() => navigate(`/collection?expansion=${expansion.id}&pack=${pack.name}`)}
                            >
                              <td className="pl-8 pr-4 py-2 text-neutral-400 text-sm">{t(pack.name, { ns: 'common/packs' })}</td>
                              <td className="px-4 py-2">
                                <Progress
                                  className="sm:inline-block sm:w-1/2 sm:mr-2"
                                  value={(nCardsOwned / nTotalCards) * 100}
                                  barColor={pack.color}
                                  title={`${((nCardsOwned / nTotalCards) * 100).toFixed(1)}%`}
                                />
                                {nCardsOwned} / {nTotalCards}
                              </td>
                              <td className="px-4 py-2">
                                {pack.name !== 'everypack' &&
                                  (() => {
                                    const pct = 100 * pullRate(wantedCards, expansion, pack, filters.deckbuildingMode)
                                    return (
                                      <span className={pct >= 10 ? 'text-green-400' : pct >= 3 ? 'text-yellow-400' : 'text-neutral-500'}>
                                        {pct.toFixed(1)}%
                                      </span>
                                    )
                                  })()}
                              </td>
                            </tr>
                          )
                        })}
                    </Fragment>
                  )
                })}
            </tbody>
          </table>
        </div>
      </article>

      {ownedCards.size > 0 && (
        <div className="mx-auto max-w-2xl my-8">
          <Alert className="border-1 border-neutral-700 shadow-none">
            <Heart className="h-4 w-4" />
            <AlertTitle>{t('stats.title')}</AlertTitle>
            <AlertDescription>{t('stats.description', { usersCount, collectionCount })}</AlertDescription>
          </Alert>
        </div>
      )}
      <Footer />
    </main>
  )
}

export default Overview
