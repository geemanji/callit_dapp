import { useEffect, useState } from 'react';
import { getFeatureFlags } from './api.gen';

/**
 * Returns the current value of a feature flag from the database.
 * Defaults to false while loading or if the request fails.
 */
export function useFeatureFlag(name: string): boolean {
  const [enabled, setEnabled] = useState(false);
  useEffect(() => {
    getFeatureFlags()
      .then(result => setEnabled(result.flags[name] ?? false))
      .catch(() => setEnabled(false));
  }, [name]);
  return enabled;
}
