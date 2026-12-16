import { Info } from 'lucide-react'
import { CARD_INFO, type CardInfoId } from './cardInfo'

/**
 * A collapsed "What is this?" row for a Market card. It opens in place, in the
 * normal page flow, so it never overflows the card or the screen.
 */
export function CardInfo({ id }: { id: CardInfoId }) {
  const info = CARD_INFO[id]
  return (
    <details className="card-info">
      <summary>
        <Info size={13} aria-hidden="true" />
        What is this?
        <span className="card-info-lens">{info.lens}</span>
      </summary>
      <dl>
        <dt>Measures</dt>
        <dd>{info.measures}</dd>
        <dt>Use it when</dt>
        <dd>{info.useWhen}</dd>
        <dt>Keep in mind</dt>
        <dd>{info.limits}</dd>
      </dl>
    </details>
  )
}
