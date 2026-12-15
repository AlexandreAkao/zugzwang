import { Button, ProgressBar } from '../../components/ui.tsx';
import { useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { GAME } from './messages.ts';
import { analysisStripShown, type RunStatus } from './useReviewRunner.ts';

interface AnalysisStripProps {
  status: RunStatus;
  progress: { done: number; total: number };
  error: string | null;
  storageWarning: boolean;
  hasReview: boolean;
  isPreview: boolean;
  canResume: boolean;
  onStart: () => void;
  onCancel: () => void;
}

/** Height in px the strip takes when it shows: its 44px line and the 16px under it. */
export const ANALYSIS_STRIP_HEIGHT = 60;

/**
 * The engine's state above the workspace: progress and Pause while it runs, the outcome and the
 * button that starts it otherwise. A saved review opens without it; Resumo then holds Reanalisar.
 */
export function AnalysisStrip(props: AnalysisStripProps) {
  const t = useMessages(GAME);
  const { status, progress, hasReview } = props;
  if (!analysisStripShown(props)) return null;

  const running = status === 'running';
  // The state sentence; the counter and the percentage stay out of the status node, so the
  // progress is never read on its own.
  const sentence =
    running ? (hasReview ? (props.isPreview ? t.preview : t.updating) : '')
    : status === 'done' ? t.done
    : status === 'cancelled' ? t.paused
    : status === 'idle' && !hasReview ? t.notAnalyzed
    : '';
  const startLabel = props.canResume ? t.resume : hasReview ? t.reanalyze : t.analyze;

  const errorText = status === 'error' ? t.analysisError(props.error ?? '') : '';
  const note = [sentence, props.storageWarning ? t.storageFull : ''].filter(Boolean).join(' ');

  // One line of 44px in every state, so the workspace under it never moves: long texts truncate,
  // with the whole text in the status or alert node and in the tooltip.
  return (
    <section
      aria-label={t.analysis}
      className="mb-4 flex h-11 items-center gap-3 rounded-card border border-line px-3 py-1 text-sm"
    >
      {running && (
        <>
          {/* Phones keep the bar, its percentage and Pausar; the counter joins from sm up. */}
          <span className="hidden shrink-0 text-fg-muted tabular-nums sm:inline">{t.analyzing(progress.done, progress.total)}</span>
          <ProgressBar
            value={progress.done}
            max={progress.total}
            aria-label={t.analysis}
            showValue
            size="sm"
            className="min-w-20 flex-1"
          />
        </>
      )}
      {/* Mounted as long as the strip is, so screen readers keep listening to it. */}
      <p
        role="status"
        title={note || undefined}
        className={!note ? 'sr-only' : cn('min-w-0 flex-1 truncate', running ? 'text-xs text-fg-muted' : 'text-fg')}
      >
        {sentence}
        {props.storageWarning && <span className="text-warning-text"> {t.storageFull}</span>}
      </p>
      {errorText && (
        <p role="alert" title={errorText} className="min-w-0 flex-1 truncate text-danger-text">
          {errorText}
        </p>
      )}
      {running ? (
        <Button size="sm" className="shrink-0" onClick={props.onCancel}>
          {t.pause}
        </Button>
      ) : (
        status !== 'done' && (
          <Button size="sm" variant="primary" className="ml-auto shrink-0" onClick={props.onStart}>
            {startLabel}
          </Button>
        )
      )}
    </section>
  );
}
