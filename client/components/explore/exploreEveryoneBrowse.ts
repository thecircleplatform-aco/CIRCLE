import type { DiscoverableDmUser } from '../../lib/circleSpacesApi';

export type EveryoneBrowseSort = 'recommended' | 'nameAsc' | 'nameDesc';

/** List rows or colorful 2×2 grid cards. */
export type EveryoneBrowseLayout = 'list' | 'grid';

export function normalizeEveryoneBrowseLayout(value: string): EveryoneBrowseLayout {
  return value === 'list' ? 'list' : 'grid';
}

export function nextEveryoneBrowseSort(current: EveryoneBrowseSort): EveryoneBrowseSort {
  if (current === 'recommended') return 'nameAsc';
  if (current === 'nameAsc') return 'nameDesc';
  return 'recommended';
}

export function sortEveryoneBrowseUsers(
  users: DiscoverableDmUser[],
  sort: EveryoneBrowseSort
): DiscoverableDmUser[] {
  if (sort === 'recommended') return users;
  const rows = [...users];
  if (sort === 'nameAsc') {
    rows.sort((a, b) =>
      a.displayName.localeCompare(b.displayName, undefined, { sensitivity: 'base' })
    );
  } else {
    rows.sort((a, b) =>
      b.displayName.localeCompare(a.displayName, undefined, { sensitivity: 'base' })
    );
  }
  return rows;
}

export function everyoneBrowseSortLabelKey(sort: EveryoneBrowseSort): string {
  if (sort === 'nameAsc') return 'explore.people.everyone.sort.az';
  if (sort === 'nameDesc') return 'explore.people.everyone.sort.za';
  return 'explore.people.everyone.sort.recommended';
}

export function everyoneBrowseLayoutLabelKey(layout: EveryoneBrowseLayout): string {
  return layout === 'grid'
    ? 'explore.people.everyone.layout.grid'
    : 'explore.people.everyone.layout.list';
}
