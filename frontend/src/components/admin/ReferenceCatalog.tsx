'use client';

import { useCallback, useEffect, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Alert, Button, LoadingScreen } from '@/components/ui';
import { PageContainer } from '@/components/layout/PageContainer';
import { useAuth } from '@/hooks/useAuth';

export interface ReferenceCatalogItem {
  id: string;
  name: string;
  description?: string | null;
}

interface ReferenceCatalogProps {
  title: string;
  description: string;
  loadItems: () => Promise<{ data: ReferenceCatalogItem[] }>;
  emptyMessage: string;
  readOnlyMessage: string;
}

export function ReferenceCatalog({
  title,
  description,
  loadItems,
  emptyMessage,
  readOnlyMessage,
}: ReferenceCatalogProps) {
  const router = useRouter();
  const { user, isLoading: isAuthLoading } = useAuth();
  const [items, setItems] = useState<ReferenceCatalogItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);

  const loadCatalog = useCallback(async () => {
    setIsLoading(true);
    setError(null);
    try {
      const response = await loadItems();
      setItems(response.data);
    } catch (loadError) {
      setError(
        loadError instanceof Error
          ? loadError.message
          : `Unable to load ${title.toLowerCase()}.`,
      );
    } finally {
      setIsLoading(false);
    }
  }, [loadItems, title]);

  useEffect(() => {
    if (isAuthLoading) return;
    if (!user) router.replace('/login');
    else if (user.role !== 'SYSTEM_ADMIN') router.replace('/dashboard');
  }, [isAuthLoading, router, user]);

  useEffect(() => {
    if (!user || user.role !== 'SYSTEM_ADMIN') return;
    void loadCatalog();
  }, [loadAttempt, loadCatalog, user]);

  if (isAuthLoading || !user || user.role !== 'SYSTEM_ADMIN') {
    return <LoadingScreen fullPage message="Verifying administrator access..." />;
  }

  return (
    <PageContainer title={title} description={description} maxWidth="2xl">
      <p
        role="note"
        className="mb-5 rounded-xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm leading-6 text-amber-900"
      >
        {readOnlyMessage}
      </p>

      {isLoading ? (
        <div
          className="rounded-xl border border-slate-200 bg-surface p-8 text-center text-sm text-slate-600"
          role="status"
          aria-live="polite"
        >
          Loading {title.toLowerCase()}...
        </div>
      ) : error ? (
        <Alert variant="error" title={`${title} unavailable`}>
          <div className="flex flex-wrap items-center justify-between gap-3">
            <span>{error}</span>
            <Button
              type="button"
              size="sm"
              variant="outline"
              onClick={() => setLoadAttempt((attempt) => attempt + 1)}
            >
              Retry
            </Button>
          </div>
        </Alert>
      ) : items.length === 0 ? (
        <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-8 text-center">
          <p className="font-semibold text-slate-800">{emptyMessage}</p>
        </div>
      ) : (
        <section aria-label={title}>
          <p className="mb-3 text-sm text-slate-600">
            {items.length} active {title.toLowerCase()}
          </p>
          <ul className="grid gap-3 sm:grid-cols-2">
            {items.map((item) => (
              <li
                key={item.id}
                className="rounded-xl border border-slate-200 bg-surface p-4"
              >
                <h2 className="font-semibold text-slate-900">{item.name}</h2>
                {item.description && (
                  <p className="mt-2 text-sm leading-6 text-slate-600">
                    {item.description}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>
      )}
    </PageContainer>
  );
}
