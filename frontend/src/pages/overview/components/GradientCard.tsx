import { Trans, useTranslation } from 'react-i18next'
import { cn } from '@/lib/utils'

interface GradientCardProps {
  title: string
  subtitle?: string
  onClick?: () => void
  className?: string
  backgroundColor?: string
  percentage: number
}

export function GradientCard({ title, subtitle, onClick, percentage, className, backgroundColor }: GradientCardProps) {
  const { t } = useTranslation(['gradient-card', 'common/packs'])
  const translatedTitle = t(title, { ns: 'common/packs' })
  const chancePercentage = Math.round(percentage * 1000) / 10

  return (
    <button
      type="button"
      onClick={onClick}
      disabled={!onClick}
      className={cn(
        className,
        'flex flex-col items-center justify-center rounded-lg p-4 sm:p-8 transition-all duration-200',
        onClick && 'cursor-pointer hover:brightness-110',
      )}
      style={{ backgroundColor }}
    >
      <p className="mb-1 text-center text-md sm:text-xl text-slate-900">
        <Trans i18nKey="open" ns="gradient-card" />
      </p>
      <header className="font-semibold text-center text-2xl sm:text-6xl text-slate-900">{translatedTitle}</header>
      {subtitle && subtitle !== translatedTitle && <p className="mt-1 text-center text-sm sm:text-lg font-medium text-slate-800">{subtitle}</p>}
      <p className="mt-2 text-center text-md sm:text-xl text-slate-900">
        <Trans
          i18nKey="text"
          ns="gradient-card"
          values={{ chancePercentage }}
          components={{
            strong: <span className="font-bold" />,
          }}
        />
      </p>
    </button>
  )
}
