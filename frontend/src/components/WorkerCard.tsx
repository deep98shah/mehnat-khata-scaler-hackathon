import { useStore } from '../data/store';
import { tr } from '../i18n';
import { MapPin } from 'lucide-react';

export function WorkerCard() {
  const { state, worker, lang, setWorkerId } = useStore();
  const initials = worker.name.en.split(' ').map((p) => p[0]).join('');
  return (
    <section className="worker-card" data-testid="worker-card">
      <div className="avatar" aria-hidden>{initials}</div>
      <div className="worker-info">
        <div className="worker-name" data-testid="worker-name">{worker.name[lang]}</div>
        <div className="worker-occ" data-testid="worker-occupation">{worker.occupation[lang]}</div>
        <div className="worker-place"><MapPin size={12} /> {worker.place[lang]}</div>
      </div>
      <label className="worker-switch">
        <span>{tr('demoWorker', lang)}</span>
        <select value={worker.id} onChange={(e) => setWorkerId(e.target.value)} data-testid="worker-profile-switcher">
          {state.workers.map((w) => (
            <option key={w.id} value={w.id}>{w.name[lang]}</option>
          ))}
        </select>
      </label>
    </section>
  );
}
