import { useEffect, useState } from 'react';
import { tr } from '../i18n';
import type { Lang } from '../types';
import { cancelShrutiPreparation, hasCachedShrutiModel, prepareShruti, shrutiSupported } from '../voice/shruti';

type SetupState =
  | { kind: 'hidden' }
  | { kind: 'prompt' }
  | { kind: 'loading'; loaded: number; total: number }
  | { kind: 'ready'; saved: boolean }
  | { kind: 'error'; message: string };

const deferredThisSession = () => {
  try {
    return sessionStorage.getItem('mk-shruti-deferred') === '1';
  } catch {
    return false;
  }
};

export function HindiModelSetup({ lang }: { lang: Lang }) {
  const [state, setState] = useState<SetupState>({ kind: 'hidden' });

  useEffect(() => {
    let active = true;
    if (lang !== 'hi' || deferredThisSession() || !shrutiSupported()) {
      setState({ kind: 'hidden' });
      return () => { active = false; };
    }

    void hasCachedShrutiModel().then((cached) => {
      if (!active) return;
      if (!cached) {
        setState({ kind: 'prompt' });
        return;
      }
      void prepareShruti().catch((error: unknown) => {
        if (active) setState({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
      });
    });

    return () => { active = false; };
  }, [lang]);

  const download = () => {
    setState({ kind: 'loading', loaded: 0, total: 29546527 });
    void prepareShruti((loaded, total) => setState({ kind: 'loading', loaded, total }))
      .then(({ saved }) => setState({ kind: 'ready', saved }))
      .catch((error: unknown) => {
        if (error instanceof Error && error.message === 'cancelled') return;
        setState({ kind: 'error', message: error instanceof Error ? error.message : String(error) });
      });
  };

  const defer = () => {
    if (state.kind === 'loading') cancelShrutiPreparation();
    try {
      sessionStorage.setItem('mk-shruti-deferred', '1');
    } catch {
      // The app can still continue without persisting this one-session preference.
    }
    setState({ kind: 'hidden' });
  };

  if (state.kind === 'hidden') return null;
  const progress = state.kind === 'loading' && state.total > 0 ? Math.min(1, state.loaded / state.total) : 0;
  const mb = (bytes: number) => (bytes / 1_000_000).toFixed(1);

  return (
    <div className="modal-backdrop" role="presentation">
      <section className="modal speech-model-modal" role="dialog" aria-modal="true" aria-labelledby="speech-model-title">
        <h2 id="speech-model-title">{tr('speechModelTitle', lang)}</h2>
        {(state.kind === 'prompt' || state.kind === 'error') && <p>{tr('speechModelDescription', lang)}</p>}
        {state.kind === 'loading' && (
          <div className="model-progress">
            <p>{tr('speechModelLoading', lang)}</p>
            <progress max={1} value={progress} />
            <small>{mb(state.loaded)} / {mb(state.total)} MB</small>
          </div>
        )}
        {state.kind === 'ready' && (
          <p>
            {tr('speechModelReady', lang)}
            {!state.saved && ` ${tr('speechModelNotCached', lang)}`}
          </p>
        )}
        {state.kind === 'error' && <p className="model-error">{state.message}</p>}
        <div className="model-actions">
          {state.kind === 'prompt' && (
            <button className="btn btn-primary" onClick={download}>{tr('speechModelDownload', lang)}</button>
          )}
          {state.kind === 'loading' && <button className="btn btn-no" onClick={defer}>{tr('speechModelLater', lang)}</button>}
          {state.kind === 'ready' && (
            <button className="btn btn-primary" onClick={() => setState({ kind: 'hidden' })}>{tr('speechModelContinue', lang)}</button>
          )}
          {state.kind === 'error' && (
            <>
              <button className="btn btn-primary" onClick={download}>{tr('speechModelRetry', lang)}</button>
              <button className="btn btn-no" onClick={defer}>{tr('speechModelLater', lang)}</button>
            </>
          )}
          {state.kind === 'prompt' && (
            <button className="btn btn-no" onClick={defer}>{tr('speechModelLater', lang)}</button>
          )}
        </div>
      </section>
    </div>
  );
}
