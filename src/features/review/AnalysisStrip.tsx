import { Button, ProgressBar } from '../../components/ui.tsx';
import { useMessages } from '../../i18n/index.ts';
import { cn } from '../../lib/cn.ts';
import { GAME } from './messages.ts';
import type { RunStatus } from './useReviewRunner.ts';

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

/**
 * The engine's state above the workspace: progress and Pause while it runs, the outcome and the
 * button that starts it otherwise. A saved review opens without it; Resumo then holds Reanalisar.
 */
export function AnalysisStrip(props: AnalysisStripProps) {
  const t = useMessages(GAME);
  const { status, progress, hasReview } = props;
  if (status === 'done' && progress.total === 0 && !props.storageWarning) return null;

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

  return (
    <section
      aria-label={t.analysis}
      className="mb-4 flex flex-wrap items-center gap-x-3 gap-y-1 rounded-card border border-line px-3 py-1.5 text-sm"
    >
      {running && (
        <>
          <span className="shrink-0 text-fg-muted tabular-nums">{t.analyzing(progress.done, progress.total)}</span>
          <ProgressBar
            value={progress.done}
            max={progress.total}
            aria-label={t.analysis}
            showValue
            size="sm"
            className="min-w-24 flex-1"
          />
        </>
      )}
      {/* Mounted as long as the strip is, so screen readers keep listening to it. */}
      <p
        role="status"
        className={cn(
          !sentence && !props.storageWarning ? 'sr-only'
          : running ? 'order-last basis-full text-xs text-fg-muted'
          : 'min-w-0 flex-1 text-fg',
        )}
      >
        {sentence}
        {props.storageWarning && <span className="block text-xs text-warning-text">{t.storageFull}</span>}
      </p>
      {status === 'error' && (
        <p role="alert" className="min-w-0 flex-1 text-danger-text">
          {t.analysisError(props.error ?? '')}
        </p>
      )}
      {running ? (
        <Button size="sm" onClick={props.onCancel}>
          {t.pause}
        </Button>
      ) : (
        status !== 'done' && (
          <Button size="sm" variant="primary" className="ml-auto" onClick={props.onStart}>
            {startLabel}
          </Button>
        )
      )}
    </section>
  );
}
