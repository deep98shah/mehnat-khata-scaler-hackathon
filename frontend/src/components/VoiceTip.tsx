import { useEffect, useState } from 'react';
import { tr } from '../i18n';
import type { Lang } from '../types';
import { basicVoiceOnly } from '../voice/speech';

const KEY = 'mk-voice-tip-dismissed';
const isApple = () => typeof navigator !== 'undefined' && (/Apple/.test(navigator.vendor ?? '') || /iPhone|iPad|Macintosh/.test(navigator.userAgent));

// On iPhone/Mac, suggests installing the clearer "Lekha (Enhanced)" Hindi voice when only the basic one is present.
export function VoiceTip({ lang }: { lang: Lang }) {
  const [show, setShow] = useState(false);

  useEffect(() => {
    if (lang !== 'hi' || !isApple() || localStorage.getItem(KEY) === '1' || typeof speechSynthesis === 'undefined') return;
    const check = () => setShow(basicVoiceOnly('hi'));
    check();
    speechSynthesis.addEventListener?.('voiceschanged', check);
    return () => speechSynthesis.removeEventListener?.('voiceschanged', check);
  }, [lang]);

  if (!show) return null;
  const dismiss = () => {
    localStorage.setItem(KEY, '1');
    setShow(false);
  };
  return (
    <section className="card speech-card" data-testid="voice-tip-card">
      <h2>{tr('voiceTipTitle', lang)}</h2>
      <p>{tr('voiceTipBody', lang)}</p>
      <button className="btn btn-outline" onClick={dismiss} data-testid="voice-tip-dismiss">{tr('voiceTipOk', lang)}</button>
    </section>
  );
}
