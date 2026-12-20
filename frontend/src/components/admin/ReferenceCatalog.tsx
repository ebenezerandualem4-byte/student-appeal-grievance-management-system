
'use client';

import { useCallback, useEffect, useId, useState } from 'react';
import { useRouter } from 'next/navigation';
import { Pencil, Plus } from 'lucide-react';

import { PageContainer } from '@/components/layout/PageContainer';
import {
  Alert,
  Button,
  Input,
  LoadingScreen,
  Modal,
} from '@/components/ui';

import { useAuth } from '@/hooks/useAuth';
import { getUserFacingApiError } from '@/lib/apiClient';

export interface ReferenceCatalogItem {
  id: string;
  name: string;
  description?: string | null;
  isActive?: boolean;
}

interface ReferenceCatalogProps {
  title: string;
  description: string;
  loadItems: () => Promise<{ data: ReferenceCatalogItem[] }>;
  createItem?: (payload: {
    name: string;
    description?: string;
  }) => Promise<unknown>;
  updateItem?: (
    id: string,
    payload: {
      name?: string;
      description?: string;
      isActive?: boolean;
    },
  ) => Promise<unknown>;
  managementLabel?: string;
  editableName?: boolean;
}

export function ReferenceCatalog({
  title,
  description,
  loadItems,
  createItem,
  updateItem,
  managementLabel,
  editableName = true,
}: ReferenceCatalogProps) {
  const router = useRouter();
  const searchId = useId();
  const { user, isLoading: isAuthLoading } = useAuth();

  const [items, setItems] = useState<ReferenceCatalogItem[]>([]);
  const [isLoading, setIsLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [loadAttempt, setLoadAttempt] = useState(0);
  const [searchTerm, setSearchTerm] = useState('');
  const [successMessage, setSuccessMessage] = useState<string | null>(null);

  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [actionItem, setActionItem] =
    useState<ReferenceCatalogItem | null>(null);

  const [formName, setFormName] = useState('');
  const [formDescription, setFormDescription] = useState('');
  const [formIsActive, setFormIsActive] = useState(true);
  const [actionError, setActionError] = useState<string | null>(null);
  const [isSubmitting, setIsSubmitting] = useState(false);

  // Shows an in-app confirmation before changing active status.
  const [showStatusConfirmation, setShowStatusConfirmation] =
    useState(false);

  const normalizedSearch = searchTerm.trim().toLowerCase();

  const filteredItems = items.filter((item) => {
    const searchableText =
      `${item.name} ${item.description ?? ''}`.toLowerCase();

    return searchableText.includes(normalizedSearch);
  });

  const loadCatalog = useCallback(async () => {
    setIsLoading(true);
    setError(null);

    try {
      const response = await loadItems();
      setItems(response.data);
    } catch (loadError) {
      setError(
        getUserFacingApiError(
          loadError,
          `Unable to load ${title.toLowerCase()}. Please try again.`,
        ),
      );
    } finally {
      setIsLoading(false);
    }
  }, [loadItems, title]);

  useEffect(() => {
    if (isAuthLoading) return;

    if (!user) {
      router.replace('/login');
    } else if (user.role !== 'SYSTEM_ADMIN') {
      router.replace('/dashboard');
    }
  }, [isAuthLoading, router, user]);

  useEffect(() => {
    if (!user || user.role !== 'SYSTEM_ADMIN') return;

    void loadCatalog();
  }, [loadAttempt, loadCatalog, user]);

  const resetForm = () => {
    setFormName('');
    setFormDescription('');
    setFormIsActive(true);
    setActionError(null);
    setShowStatusConfirmation(false);
  };

  const openCreate = () => {
    setSuccessMessage(null);
    resetForm();
    setIsCreateOpen(true);
  };

  const closeCreate = () => {
    if (isSubmitting) return;

    setIsCreateOpen(false);
    resetForm();
  };

  const openEdit = (item: ReferenceCatalogItem) => {
    setSuccessMessage(null);
    setActionItem(item);
    setFormName(item.name);
    setFormDescription(item.description ?? '');
    setFormIsActive(item.isActive ?? true);
    setActionError(null);
    setShowStatusConfirmation(false);
  };

  const closeEdit = () => {
    if (isSubmitting) return;

    setActionItem(null);
    resetForm();
  };

  const validateName = () => {
    if (formName.trim().length < 3) {
      setActionError('Name must be at least 3 characters.');
      return false;
    }

    return true;
  };

  const submitCreate = async () => {
    setActionError(null);

    if (!validateName()) return;

    if (!createItem) {
      setActionError(
        `${managementLabel ?? title} creation API is not implemented.`,
      );
      return;
    }

    setIsSubmitting(true);

    try {
      await createItem({
        name: formName.trim(),
        description: formDescription.trim() || undefined,
      });

      setIsCreateOpen(false);
      resetForm();
      setSuccessMessage(
        `${managementLabel ?? title} created successfully.`,
      );
      setLoadAttempt((attempt) => attempt + 1);
    } catch (createError) {
      setActionError(
        getUserFacingApiError(
          createError,
          `${managementLabel ?? title} could not be created. Please try again.`,
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  const submitEdit = async (confirmedStatusChange = false) => {
    if (!actionItem) return;

    setActionError(null);

    if (!updateItem) {
      setActionError(
        `${managementLabel ?? title} update API is not implemented.`,
      );
      return;
    }

    if (editableName && !validateName()) return;

    const statusChanged =
      (actionItem.isActive ?? true) !== formIsActive;

    // Ask for confirmation inside the application before submitting.
    if (statusChanged && !confirmedStatusChange) {
      setShowStatusConfirmation(true);
      return;
    }

    setShowStatusConfirmation(false);
    setIsSubmitting(true);

    try {
      await updateItem(actionItem.id, {
        ...(editableName ? { name: formName.trim() } : {}),
        description: formDescription.trim() || undefined,
        isActive: formIsActive,
      });

      setActionItem(null);
      resetForm();
      setSuccessMessage(
        `${managementLabel ?? title} updated successfully.`,
      );
      setLoadAttempt((attempt) => attempt + 1);
    } catch (editError) {
      setActionError(
        getUserFacingApiError(
          editError,
          `${managementLabel ?? title} could not be updated. Please try again.`,
        ),
      );
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isAuthLoading || !user || user.role !== 'SYSTEM_ADMIN') {
    return (
      <LoadingScreen
        fullPage
        message="Verifying administrator access..."
      />
    );
  }

  return (
    <PageContainer
      title={title}
      description={description}
      maxWidth="2xl"
    >
      {successMessage && (
        <Alert
          variant="success"
          title="Action completed successfully"
          onDismiss={() => setSuccessMessage(null)}
          className="mb-4"
        >
          {successMessage}
        </Alert>
      )}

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
      ) : (
        <section aria-label={title}>
          <div className="mb-4 flex flex-wrap items-end justify-between gap-3">
            <div className="min-w-0 flex-1">
              <label
                htmlFor={searchId}
                className="mb-2 block text-sm font-medium text-slate-700"
              >
                Search {title.toLowerCase()}
              </label>

              <input
                id={searchId}
                type="search"
                value={searchTerm}
                onChange={(event) => setSearchTerm(event.target.value)}
                placeholder="Search by name or description..."
                className="w-full rounded-xl border border-slate-300 bg-surface px-4 py-3 text-sm text-slate-900 outline-none transition placeholder:text-slate-400 focus:border-blue-500 focus:ring-2 focus:ring-blue-200"
              />
            </div>

            {createItem && (
              <Button type="button" onClick={openCreate}>
                <Plus className="h-4 w-4" aria-hidden="true" />
                Add {managementLabel ?? title}
              </Button>
            )}
          </div>

          <p
            className="mb-3 text-sm text-slate-600"
            aria-live="polite"
          >
            Showing {filteredItems.length} of {items.length}{' '}
            {title.toLowerCase()}
          </p>

          {items.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-8 text-center">
              <p className="font-semibold text-slate-800">
                No {title.toLowerCase()} records found.
              </p>
              {createItem && (
                <p className="mt-2 text-sm text-slate-600">
                  You can create the first {managementLabel ?? title}.
                </p>
              )}
            </div>
          ) : filteredItems.length === 0 ? (
            <div className="rounded-xl border border-dashed border-slate-300 bg-surface p-8 text-center">
              <p className="font-semibold text-slate-800">
                No matching {title.toLowerCase()} found.
              </p>
              <p className="mt-2 text-sm text-slate-600">
                Try another search term.
              </p>
              <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => setSearchTerm('')}
                className="mt-4"
              >
                Clear search
              </Button>
            </div>
          ) : (
            <ul className="grid gap-3 sm:grid-cols-2">
              {filteredItems.map((item) => (
                <li
                  key={item.id}
                  className="rounded-xl border border-slate-200 bg-surface p-4"
                >
                  <div className="flex items-start justify-between gap-3">
                    <div>
                      <h2 className="font-semibold text-slate-900">
                        {item.name}
                      </h2>

                      {item.description && (
                        <p className="mt-2 text-sm leading-6 text-slate-600">
                          {item.description}
                        </p>
                      )}

                      {item.isActive !== undefined && (
                        <p className="mt-2 text-xs text-slate-500">
                          Status: {item.isActive ? 'Active' : 'Inactive'}
                        </p>
                      )}
                    </div>

                    {updateItem && (
                      <button
                        type="button"
                        onClick={() => openEdit(item)}
                        aria-label={`Edit ${item.name}`}
                        title={`Edit ${item.name}`}
                        className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-slate-500 hover:bg-slate-100 hover:text-brand-700"
                      >
                        <Pencil
                          className="h-4 w-4"
                          aria-hidden="true"
                        />
                      </button>
                    )}
                  </div>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      <Modal
        isOpen={isCreateOpen}
        onClose={closeCreate}
        title={`Create ${managementLabel ?? title}`}
        description="Submit this request to the administrator backend."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={closeCreate}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void submitCreate()}
              isLoading={isSubmitting}
            >
              Create
            </Button>
          </>
        }
      >
        {actionError && (
          <Alert
            variant="error"
            title="Unable to create"
            className="mb-4"
          >
            {actionError}
          </Alert>
        )}

        <div className="grid gap-4">
          <Input
            label="Name"
            value={formName}
            onChange={(event) => setFormName(event.target.value)}
            required
          />
          <Input
            label="Description"
            value={formDescription}
            onChange={(event) => setFormDescription(event.target.value)}
          />
        </div>
      </Modal>

      <Modal
        isOpen={Boolean(actionItem)}
        onClose={closeEdit}
        title={`Edit ${managementLabel ?? title}`}
        description="Update this record using the backend management API."
        footer={
          <>
            <Button
              type="button"
              variant="outline"
              onClick={closeEdit}
              disabled={isSubmitting}
            >
              Cancel
            </Button>
            <Button
              type="button"
              onClick={() => void submitEdit()}
              isLoading={isSubmitting}
            >
              Save changes
            </Button>
          </>
        }
      >
        {actionError && (
          <Alert
            variant="error"
            title="Unable to update"
            className="mb-4"
          >
            {actionError}
          </Alert>
        )}

        {showStatusConfirmation && (
          <Alert
            variant="warning"
            title="Confirm status change"
            className="mb-4"
          >
            <div className="space-y-3">
              <p>
                Are you sure you want to{' '}
                {formIsActive ? 'activate' : 'deactivate'} this{' '}
                {managementLabel ?? title}?
              </p>

              <div className="flex flex-wrap gap-2">
                <Button
                  type="button"
                  size="sm"
                  onClick={() => void submitEdit(true)}
                  isLoading={isSubmitting}
                >
                  Confirm change
                </Button>

                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  onClick={() => {
                    setFormIsActive(actionItem?.isActive ?? true);
                    setShowStatusConfirmation(false);
                  }}
                  disabled={isSubmitting}
                >
                  Cancel
                </Button>
              </div>
            </div>
          </Alert>
        )}

        <div className="grid gap-4">
          {editableName && (
            <Input
              label="Name"
              value={formName}
              onChange={(event) => setFormName(event.target.value)}
              required
            />
          )}

          <Input
            label="Description"
            value={formDescription}
            onChange={(event) => setFormDescription(event.target.value)}
          />

          <label className="flex items-center gap-3 text-sm text-slate-700">
            <input
              type="checkbox"
              checked={formIsActive}
              onChange={(event) => {
                setFormIsActive(event.target.checked);
                setShowStatusConfirmation(false);
              }}
              className="h-4 w-4 rounded border-slate-300"
            />
            Active
          </label>
        </div>
      </Modal>
    </PageContainer>
  );
}
