import { useMessages } from '../i18n/index.ts';
import { setThemeSetting, THEME_SETTINGS, useThemeSetting, type ThemeSetting } from '../lib/theme.ts';
import { shellMessages } from './messages.ts';
import { DarkThemeIcon, IconButton, LightThemeIcon, SegmentedControl, SystemThemeIcon, type LucideIcon } from './ui/index.ts';

const ICONS: Record<ThemeSetting, LucideIcon> = {
  system: SystemThemeIcon,
  light: LightThemeIcon,
  dark: DarkThemeIcon,
};

/** Theme choice: a single button that cycles through the settings, or all three side by side. */
export function ThemeSwitcher({ variant, className }: { variant: 'cycle' | 'segmented'; className?: string }) {
  const setting = useThemeSetting();
  const m = useMessages(shellMessages);

  if (variant === 'cycle') {
    const next = THEME_SETTINGS[(THEME_SETTINGS.indexOf(setting) + 1) % THEME_SETTINGS.length];
    return (
      <IconButton
        icon={ICONS[setting]}
        aria-label={`${m.theme.label}: ${m.theme[setting]}`}
        className={className}
        onClick={() => setThemeSetting(next)}
      />
    );
  }

  return (
    <SegmentedControl
      aria-label={m.theme.label}
      options={THEME_SETTINGS.map((value) => ({ value, label: m.theme[value], icon: ICONS[value] }))}
      value={setting}
      onChange={setThemeSetting}
      className={className}
    />
  );
}
