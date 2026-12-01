import { createContext, useCallback, useContext, useEffect, useState } from 'react';
import { api } from '../services/api.js';
import { useAuth } from './AuthContext.jsx';

const ThemeContext = createContext(null);
const STORAGE_KEY = 'biztrade_theme';
const LEGACY_STORAGE_KEY = 'bizflow_theme';

function normalizeTheme(val) {
  return val === 'dark' ? 'dark' : 'light';
}

export function ThemeProvider({ children }) {
  const { user, token, updateUserFields } = useAuth();
  const [themePreference, setThemePreference] = useState(() =>
    normalizeTheme(
      typeof window !== 'undefined'
        ? localStorage.getItem(STORAGE_KEY) || localStorage.getItem(LEGACY_STORAGE_KEY)
        : 'light'
    )
  );
  const [savingTheme, setSavingTheme] = useState(false);

  // Restore saved DB preference when authenticated user loads
  useEffect(() => {
    if (user?.theme_preference) {
      const dbPref = normalizeTheme(user.theme_preference);
      setThemePreference(dbPref);
      localStorage.setItem(STORAGE_KEY, dbPref);
    }
  }, [user?.id, user?.theme_preference]);

  const resolvedTheme = themePreference;

  useEffect(() => {
    const root = document.documentElement;
    const isDark = resolvedTheme === 'dark';
    root.classList.toggle('dark', isDark);
    root.dataset.theme = resolvedTheme;
  }, [resolvedTheme]);

  const setTheme = useCallback(
    async (nextTheme) => {
      const normalized = normalizeTheme(nextTheme);
      setThemePreference(normalized);
      localStorage.setItem(STORAGE_KEY, normalized);

      if (token && user) {
        updateUserFields?.({ theme_preference: normalized });
        setSavingTheme(true);
        try {
          await api.patch('/auth/theme', { theme_preference: normalized });
        } catch {
          // Keep applied theme in UI & localStorage even on transient failure
        } finally {
          setSavingTheme(false);
        }
      }
    },
    [token, user, updateUserFields]
  );

  const toggleTheme = useCallback(() => {
    return setTheme(resolvedTheme === 'dark' ? 'light' : 'dark');
  }, [resolvedTheme, setTheme]);

  return (
    <ThemeContext.Provider
      value={{
        themePreference,
        resolvedTheme,
        savingTheme,
        setTheme,
        toggleTheme,
      }}
    >
      {children}
    </ThemeContext.Provider>
  );
}

export function useTheme() {
  return useContext(ThemeContext);
}
