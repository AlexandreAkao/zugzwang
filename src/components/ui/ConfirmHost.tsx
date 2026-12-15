import { useEffect } from 'react';
import { useMessages } from '../../i18n/index.ts';
import { Button } from './Button.tsx';
import { settleConfirm, useConfirmRequest } from './confirm.ts';
import { Dialog } from './Dialog.tsx';
import { uiMessages } from './messages.ts';

/** Renders the pending `requestConfirm` call. Mount once, at the app root. */
export function ConfirmHost() {
  const t = useMessages(uiMessages);
  const request = useConfirmRequest();
  const danger = request?.tone === 'danger';

  useEffect(() => () => settleConfirm(false), []);

  return (
    <Dialog
      key={request?.id}
      open={request !== null}
      size="sm"
      title={request?.title ?? ''}
      description={request?.description}
      onClose={() => settleConfirm(false)}
      footer={
        <>
          <Button variant="secondary" data-autofocus={danger || undefined} onClick={() => settleConfirm(false)}>
            {request?.cancelLabel ?? t.cancel}
          </Button>
          {/* `data-autofocus`, not `autoFocus`: see `Dialog`. */}
          <Button
            variant={danger ? 'danger' : 'primary'}
            data-autofocus={danger ? undefined : true}
            onClick={() => settleConfirm(true)}
          >
            {request?.confirmLabel ?? t.confirm}
          </Button>
        </>
      }
    />
  );
}
