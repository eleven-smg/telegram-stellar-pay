import { useEffect, useState } from 'react';
import { getActivity, errorMessage, type WebConfig } from '../lib/api';
import { navigate } from '../lib/router';
import { useApp } from '../state/AppContext';
import { ActivityRow } from '../components/ActivityRow';
import {
  Card,
  EmptyState,
  ErrorState,
  Icon,
  LoadingState,
  NoWalletCard,
  PageHeader,
  RequireConfig,
  cx,
} from '../components/ui';
import type { Activity, ActivityKind } from '@shared/types';

const FILTERS = ['all', 'tip', 'split', 'request', 'x402', 'register'] as const;
type Filter = (typeof FILTERS)[number];

export function ActivityPage(): React.JSX.Element {
  return (
    <RequireConfig>{(config) => <ActivityInner config={config} />}</RequireConfig>
  );
}

function ActivityInner({ config }: { config: WebConfig }): React.JSX.Element {
  const { wallet } = useApp();
  const address = wallet?.address;
  const [items, setItems] = useState<Activity[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [nonce, setNonce] = useState(0);
  const [filter, setFilter] = useState<Filter>('all');

  useEffect(() => {
    if (!address) return;
    let cancelled = false;
    setError(null);
    getActivity(address, 100)
      .then((res) => {
        if (!cancelled) {
          setItems(res.activity);
          setError(null);
        }
      })
      .catch((err: unknown) => {
        if (!cancelled) setError(errorMessage(err));
      });
    return () => {
      cancelled = true;
    };
  }, [address, nonce]);

  if (!wallet) {
    return (
      <div>
        <PageHeader title="Activity" onBack={() => navigate('home')} />
        <NoWalletCard body="Create a wallet to see its payment history." />
      </div>
    );
  }

  const counts = new Map<Filter, number>();
  if (items) {
    counts.set('all', items.length);
    for (const item of items) {
      counts.set(item.kind as Filter, (counts.get(item.kind as Filter) ?? 0) + 1);
    }
  }
  const visible = items?.filter((item) => filter === 'all' || item.kind === (filter as ActivityKind)) ?? null;

  return (
    <div>
      <PageHeader
        title="Activity"
        subtitle="Every tip, split, request and x402 payment"
        onBack={() => navigate('home')}
        right={
          <button
            type="button"
            className="icon-btn"
            onClick={() => setNonce((n) => n + 1)}
            aria-label="Refresh activity"
          >
            <Icon name="refresh" className="h-4 w-4" />
          </button>
        }
      />

      <div className="scroll-region -mx-4 mb-3 flex gap-2 overflow-x-auto px-4 pb-1">
        {FILTERS.map((f) => (
          <button
            key={f}
            type="button"
            className={cx('chip', filter === f && 'chip-active')}
            onClick={() => setFilter(f)}
          >
            {f === 'all' ? 'All' : f === 'x402' ? 'x402' : `${f}s`}
            {items && (counts.get(f) ?? 0) > 0 && (
              <span className="text-[10px] opacity-70">{counts.get(f) ?? 0}</span>
            )}
          </button>
        ))}
      </div>

      <Card className="overflow-hidden p-1">
        {error ? (
          <ErrorState message={error} onRetry={() => setNonce((n) => n + 1)} />
        ) : visible === null ? (
          <LoadingState label="Loading activity…" />
        ) : visible.length === 0 ? (
          <EmptyState
            icon="activity"
            title={filter === 'all' ? 'No activity yet' : `No ${filter}s yet`}
            body={
              filter === 'all'
                ? 'Send your first tip and it will show up here.'
                : `Try a ${filter} from the home screen.`
            }
          />
        ) : (
          visible.map((item) => <ActivityRow key={item.id} item={item} config={config} />)
        )}
      </Card>
    </div>
  );
}