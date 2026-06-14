import { useEffect } from 'react';

/**
 * Custom hook to set document title dynamically.
 * Formats the tab title as "Wapi | <page> | Pronetsys".
 */
export function useDocumentTitle(title: string) {
  useEffect(() => {
    const previousTitle = document.title;
    document.title = `Wapi | ${title} | Pronetsys`;

    return () => {
      document.title = previousTitle;
    };
  }, [title]);
}
