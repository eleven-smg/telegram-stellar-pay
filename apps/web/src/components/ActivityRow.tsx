import { isValidAddress } from '@shared/validate';
import { shortAddress, timeAgo } from '@shared/format';
import { formatUnits, kindMeta, directionSign } from '../lib/format';
import type { WebConfig } from '../lib/api';
import type { Activity } from '@shared/types';
import { Icon, TxLink, cx, iconFor } from './ui';

/** One row in the activity feed / recent list. */
export function ActivityRow({ item, config }: { item: Activity; config: WebConfig }): React.JSX.Element {
  const meta = kindMeta(item.kind);
  const amount = formatUnits(item.amount);
  const sign = directionSign(item.direction);
  const label = item.asset === config.asset.code ? config.asset.label : item.asset;
  const counterparty = item.counterparty
    ? isValidAddress(item.counterparty)
      ? shortAddress(item.counterparty)
      : `@${item.counterparty}`
    : meta.label;
  const amountClass =
    item.direction === 'in'
      ? 'text-[var(--tg-success)]'
      : item.direction === 'out'
        ? 'text-[var(--tg-danger)]'
        : 'text-[var(--tg-subtitle)]';

  return (
    <div className="flex items-center gap-3 px-3 py-3">
      <span
        className={cx(
          'activity-icon',
          item.direction === 'in' ? 'activity-in' : item.direction === 'out' ? 'activity-out' : 'activity-none',
        )}
      >
        <Icon name={iconFor(meta.icon)} className="h-4 w-4" />
      </span>
      <div className="min-w-0 flex-1">
        <div className="flex items-center justify-between gap-2">
          <span className="truncate text-sm font-semibold">{counterparty}</span>
          <span className={cx('shrink-0 text-sm font-bold', amountClass)}>
            {sign}
            {amount}
          </span>
        </div>
        <div className="mt-0.5 flex items-center justify-between gap-2">
          <span className="truncate text-xs text-[var(--tg-muted)]">
            {item.memo ? `${item.memo} · ` : ''}
            {label} · {timeAgo(item.createdAt)}
          </span>
          {item.txHash && <TxLink hash={item.txHash} network={config.network} className="shrink-0" />}
        </div>
      </div>
    </div>
  );
}