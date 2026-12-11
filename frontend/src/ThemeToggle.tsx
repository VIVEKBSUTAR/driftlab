import { useState } from 'react';
import { Moon, Sun } from 'lucide-react';

type Theme = 'light' | 'dark';
const storageKey = 'driftlab-theme';

export function initializeTheme() {
    try {
        document.documentElement.dataset.theme = localStorage.getItem(storageKey) === 'light' ? 'light' : 'dark';
    } catch {
        document.documentElement.dataset.theme = 'dark';
    }
}

export function ThemeToggle() {
    const [theme, setTheme] = useState<Theme>(
        document.documentElement.dataset.theme === 'light' ? 'light' : 'dark',
    );
    const nextTheme = theme === 'light' ? 'dark' : 'light';

    function toggle() {
        setTheme(nextTheme);
        document.documentElement.dataset.theme = nextTheme;
        try {
            localStorage.setItem(storageKey, nextTheme);
        } catch {
            // The current tab can still use the selected theme.
        }
    }

    return <button type="button" className="icon-btn" aria-label={`Switch to ${nextTheme} mode`}
        title={`Switch to ${nextTheme} mode`} onClick={toggle}>
        {theme === 'light' ? <Moon size={17} aria-hidden="true"/> : <Sun size={17} aria-hidden="true"/>}
    </button>;
}
