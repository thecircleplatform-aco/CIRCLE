import { useCallback, useEffect, useState } from 'react';

import {
  listSavedAccounts,
  subscribeSavedCircleAccounts,
  type SavedCircleAccount,
} from '../lib/circleMultiAccount';

export function useSavedCircleAccounts() {
  const [accounts, setAccounts] = useState<SavedCircleAccount[]>([]);

  const refresh = useCallback(async () => {
    setAccounts(await listSavedAccounts());
  }, []);

  useEffect(() => {
    void refresh();
    return subscribeSavedCircleAccounts(() => {
      void refresh();
    });
  }, [refresh]);

  return { accounts, refresh };
}
