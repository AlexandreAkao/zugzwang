import { Button, Select } from '../../components/ui.tsx';
import { useLocale, useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import type { StoredGame } from '../../lib/games.ts';
import { percent, playerName } from './format.ts';
import { CLASS_TEXT, LABELS } from './labels.ts';
import { GAME } from './messages.ts';
import { displayOpening } from './openings.ts';
import { MOVE_CLASSES, type GameReview, type ReviewSettings } from './types.ts';
import { ClassIcon } from './ui.tsx';
import type { RunStatus } from './useReviewRunner.ts';

type PresetLabel = 'presetQuick' | 'presetBalanced' | 'presetNormal' | 'presetDeep' | 'preset300' | 'preset1000';

const PRESETS: { id: string; label: PresetLabel; settings: Omit<ReviewSettings, 'multiPv'> }[] = [
  { id: 'd10', label: 'presetQuick', settings: { depth: 10, movetimeMs: null } },
  { id: 'd12', label: 'presetBalanced', settings: { depth: 12, movetimeMs: null } },
  { id: 'd14', label: 'presetNormal', settings: { depth: 14, movetimeMs: null } },
  { id: 'd18', label: 'presetDeep', settings: { depth: 18, movetimeMs: null } },
  { id: 't300', label: 'preset300', settings: { depth: 14, movetimeMs: 300 } },
  { id: 't1000', label: 'preset1000', settings: { depth: 14, movetimeMs: 1000 } },
];

function presetOf(s: ReviewSettings): string {
  if (s.movetimeMs) return s.movetimeMs >= 1000 ? 't1000' : 't300';
  if (s.depth === 12) return 'd12';
  return s.depth <= 10 ? 'd10' : s.depth >= 18 ? 'd18' : 'd14';
}

/** The Resumo section: the opening, the accuracy and class counts, and the engine settings. */
export function ReviewSummary({ game, review, settings, status, onSettings, onStart }: {
  game: StoredGame;
  review: GameReview | null;
  settings: ReviewSettings;
  status: RunStatus;
  onSettings: (s: ReviewSettings) => void;
  onStart: () => void;
}) {
  const t = useMessages(GAME);
  const l = useMessages(LABELS);
  const locale = useLocale();
  const running = status === 'running';
  const sides = [
    { color: 'white' as const, name: playerName(game.white, locale) },
    { color: 'black' as const, name: playerName(game.black, locale) },
  ];

  return (
    <div className="flex flex-col gap-4">
      <p className="font-semibold text-fg">{displayOpening(game.opening ?? null, locale)}</p>
      {review ? (
        <>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-fg-muted">
              <td className="pb-2" />
              {sides.map((s) => (
                <th key={s.color} className={cn('pb-2 text-right font-medium', game.playerColor === s.color && 'text-accent-text')}>
                  <span aria-hidden="true" className="mr-1">{s.color === 'white' ? '○' : '●'}</span>
                  <span className="inline-block max-w-32 truncate align-bottom">{s.name}</span>
                </th>
              ))}
            </tr>
          </thead>
          <tbody>
            <tr className="border-t border-line">
              <th scope="row" className="py-1.5 text-left font-normal text-fg-muted">{t.accuracy}</th>
              {sides.map((s) => (
                <td key={s.color} className="py-1.5 text-right text-lg font-semibold tabular-nums">
                  {percent(review.accuracy[s.color], 1, locale)}
                </td>
              ))}
            </tr>
            {MOVE_CLASSES.filter((c) => c !== 'forced' || review.counts.white.forced + review.counts.black.forced > 0).map((c) => (
              <tr key={c} className="border-t border-line" data-testid={`summary-${c}`}>
                <th scope="row" className="py-1 text-left font-normal text-fg" title={l.classHelp[c]}>
                  <ClassIcon cls={c} className="mr-2" />
                  {l.classLabel[c]}
                </th>
                {sides.map((s) => (
                  <td
                    key={s.color}
                    className="py-1 text-right tabular-nums text-fg"
                    style={review.counts[s.color][c] > 0 ? { color: CLASS_TEXT[c] } : undefined}
                  >
                    {review.counts[s.color][c]}
                  </td>
                ))}
              </tr>
            ))}
          </tbody>
        </table>
        {review.curve.rated && review.curve.ratings && (
          <p className="text-xs text-fg-muted">
            {t.ratedClasses(
              String(review.curve.ratings.white),
              String(review.curve.ratings.black),
              review.curve.site === 'lichess' ? 'lichess' : 'chess.com',
            )}
          </p>
        )}
        </>
      ) : (
        <p className="text-sm text-fg-muted">{t.summaryPending}</p>
      )}
      <div className="grid grid-cols-[minmax(0,1fr)_auto] gap-3">
        <Select
          label={t.analysis}
          controlSize="sm"
          value={presetOf(settings)}
          disabled={running}
          onChange={(e) => {
            const p = PRESETS.find((x) => x.id === e.target.value);
            if (p) onSettings({ ...settings, ...p.settings });
          }}
        >
          {PRESETS.map((p) => (
            <option key={p.id} value={p.id}>
              {t[p.label]}
            </option>
          ))}
        </Select>
        <Select
          label={t.lines}
          title={t.linesTitle}
          controlSize="sm"
          value={settings.multiPv}
          disabled={running}
          onChange={(e) => onSettings({ ...settings, multiPv: Number(e.target.value) })}
        >
          {[1, 2, 3].map((n) => (
            <option key={n} value={n}>
              {n}
            </option>
          ))}
        </Select>
      </div>
      {/* A run that is paused, failed or not started keeps its button in the strip. */}
      {review && status === 'done' && (
        <Button size="sm" variant="secondary" className="self-start" onClick={onStart}>
          {t.reanalyze}
        </Button>
      )}
    </div>
  );
}
