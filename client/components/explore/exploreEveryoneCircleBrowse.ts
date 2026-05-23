import type { DiscoverCircle } from '../../lib/circleSpacesApi';
import type { EveryoneBrowseSort } from './exploreEveryoneBrowse';

export function sortEveryoneBrowseCircles(
  circles: DiscoverCircle[],
  sort: EveryoneBrowseSort
): DiscoverCircle[] {
  if (sort === 'recommended') return circles;
  const rows = [...circles];
  if (sort === 'nameAsc') {
    rows.sort((a, b) => a.title.localeCompare(b.title, undefined, { sensitivity: 'base' }));
  } else {
    rows.sort((a, b) => b.title.localeCompare(a.title, undefined, { sensitivity: 'base' }));
  }
  return rows;
}
