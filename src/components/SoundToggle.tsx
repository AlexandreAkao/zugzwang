import { useMessages } from '../i18n/index.ts';
import { setSoundEnabled, useSoundEnabled } from '../lib/sound.ts';
import { shellMessages } from './messages.ts';
import { IconButton, SoundOffIcon, SoundOnIcon } from './ui/index.ts';

export function SoundToggle() {
  const enabled = useSoundEnabled();
  const m = useMessages(shellMessages);
  return (
    <IconButton
      icon={enabled ? SoundOnIcon : SoundOffIcon}
      aria-label={m.moveSounds}
      aria-pressed={enabled}
      onClick={() => setSoundEnabled(!enabled)}
    />
  );
}
