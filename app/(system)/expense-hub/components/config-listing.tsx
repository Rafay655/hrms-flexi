'use client';

import type { ReactNode } from 'react';
import { Eye, Pencil, Plus, RefreshCw, SlidersHorizontal, Trash2 } from 'lucide-react';
import { ListingActions, ListingPage, ListingPagination, ListingTable, ListingToolbar, listingButton, type ListingColumn } from '@/components/shared/listing-ui';
import { AppLoader } from '@/components/ui/app-loader';
import { Button } from '@/components/ui/button';
import { Label } from '@/components/ui/label';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import SearchableSelect from '@/components/ui/searchable-select';

type ConfigListingProps<T> = {
  title: string;
  description: string;
  addLabel: string;
  search: string;
  onSearch: (value: string) => void;
  filter: { label: string; value: string; options: { value: string; label: string }[]; onChange: (value: string) => void };
  rows: T[];
  columns: ListingColumn<T>[];
  rowLabel: (row: T) => string;
  page: number;
  pages: number;
  total: number;
  size: number;
  onPage: (value: number) => void;
  onSize: (value: number) => void;
  loading: boolean;
  fetching: boolean;
  failed: boolean;
  refresh: () => void;
  onCreate: () => void;
  onView: (row: T) => void;
  onEdit: (row: T) => void;
  onDelete: (row: T) => void;
  children: ReactNode;
};

export function ConfigListing<T extends { uuid: string }>(props: ConfigListingProps<T>) {
  const { title, description, addLabel, search, onSearch, filter, rows, columns, rowLabel,
    page, pages, total, size, onPage, onSize, loading, fetching, failed, refresh,
    onCreate, onView, onEdit, onDelete, children } = props;

  return (
    <ListingPage title={title} search={search} onSearch={onSearch} searchPlaceholder={`Search ${title.toLowerCase()}…`}>
      <p className="text-sm text-muted-foreground">{description}</p>
      <section aria-label={title} className="min-w-0 border border-border bg-background">
        <ListingToolbar filters={<>
          <Popover>
            <PopoverTrigger asChild>
              <Button variant="outline" className={listingButton + ' border-brand-500 bg-brand-500/30'}>
                <SlidersHorizontal className="size-3.5" /> Filter{filter.value ? ' (1)' : ''}
              </Button>
            </PopoverTrigger>
            <PopoverContent align="start" className="w-72 space-y-4 rounded-none font-sidebar">
              <div className="space-y-2">
                <Label htmlFor="expense-config-filter">{filter.label}</Label>
                <SearchableSelect id="expense-config-filter" widthClass="w-full" allLabel="All"
                  options={filter.options} value={filter.value} onChange={filter.onChange} />
              </div>
              <Button variant="outline" className={listingButton} onClick={() => filter.onChange('')}>Clear filters</Button>
            </PopoverContent>
          </Popover>
          <Button variant="outline" size="icon" className={listingButton} aria-label={`Refresh ${title.toLowerCase()}`}
            disabled={fetching} onClick={refresh}><RefreshCw className="size-3.5" /></Button>
        </>} actions={<Button className={listingButton} onClick={onCreate}><Plus className="size-4" /> {addLabel}</Button>} />
        <ListingTable rows={failed ? [] : rows} rowKey={row => row.uuid}
          loading={loading ? <AppLoader label={`Loading ${title.toLowerCase()}…`} /> : undefined}
          empty={failed ? <div role="alert" className="space-y-3">
            <p className="text-destructive">Could not load {title.toLowerCase()}.</p>
            <Button variant="outline" className={listingButton} disabled={fetching} onClick={refresh}>Retry</Button>
          </div> : search.trim() || filter.value ? 'No records match your search or filters.' : 'No records yet.'}
          columns={[
            { key: 'serial', label: 'Sr.', className: 'w-14', render: (_, index) => (page - 1) * size + index + 1 },
            ...columns,
            { key: 'actions', label: 'Actions', className: 'w-20 text-center', render: row => (
              <ListingActions label={rowLabel(row)} actions={[
                { label: 'View details', icon: <Eye className="size-4" />, onSelect: () => onView(row) },
                { label: 'Edit', icon: <Pencil className="size-4" />, onSelect: () => onEdit(row) },
                { label: 'Delete', icon: <Trash2 className="size-4 text-destructive" />, onSelect: () => onDelete(row) },
              ]} />
            ) },
          ]} />
        {!loading && !failed && <ListingPagination page={page} pages={Math.max(page, pages)} total={total}
          count={rows.length} size={size} onPage={onPage} onSize={onSize} disabled={fetching} />}
      </section>
      {children}
    </ListingPage>
  );
}
