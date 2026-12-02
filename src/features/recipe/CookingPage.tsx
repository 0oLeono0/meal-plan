import { useEffect, useRef, useState } from 'react';
import { Button, ConfirmDialog } from '../../shared/ui';

type Timer = { remaining: number; endsAt: number | null };
const storageKey = 'mealplan:guest:cooked:v1';

function stepDuration(step: string) {
  const durations = [...step.matchAll(/(?:^|[^\d,.])(\d+(?:\s*[–—-]\s*\d+)?)\s+(минут(?:у|ы)?|секунд(?:у|ы)?)(?![\p{L}])/gu)];
  if (durations.length !== 1) return 0;
  const [match, amount, unit] = durations[0];
  const start = durations[0].index;
  const before = step.slice(Math.max(0, start - 24), start);
  const after = step.slice(start + match.length);
  if (/[–—-]/.test(amount) || /до начала\s*$/i.test(before)
    || /^\s*(приготовления|на приготовление)(?:\s|[.,]|$)/u.test(after)) return 0;
  return Number(amount) * (unit.startsWith('минут') ? 60 : 1);
}

function remainingAt(timer: Timer, now: number) {
  return timer.endsAt === null ? timer.remaining : Math.max(0, Math.ceil((timer.endsAt - now) / 1000));
}

function clockText(seconds: number) {
  return `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;
}

export function CookingPage({ name, recipeId, instanceId, steps, portionNote, onExit }: {
  name: string;
  recipeId: string;
  instanceId?: string;
  steps: readonly string[];
  portionNote?: string;
  onExit(): void;
}) {
  const [step, setStep] = useState(0);
  const [now, setNow] = useState(() => Date.now());
  const [timers, setTimers] = useState<Record<number, Timer>>({});
  const [confirm, setConfirm] = useState(false);
  const [saveError, setSaveError] = useState(false);
  const close = useRef<HTMLButtonElement>(null);
  const instruction = useRef<HTMLHeadingElement>(null);
  const touch = useRef<{ x: number; y: number } | null>(null);
  const audio = useRef<AudioContext | null>(null);
  const alerted = useRef(new Set<number>());
  const last = step === steps.length - 1;
  const running = Object.values(timers).some(timer => timer.endsAt !== null && remainingAt(timer, now) > 0);

  useEffect(() => {
    if (!running) return;
    const tick = () => setNow(Date.now());
    const interval = window.setInterval(tick, 250);
    document.addEventListener('visibilitychange', tick);
    return () => {
      window.clearInterval(interval);
      document.removeEventListener('visibilitychange', tick);
    };
  }, [running]);

  useEffect(() => {
    for (const [index, timer] of Object.entries(timers)) {
      if (timer.endsAt === null || timer.endsAt > now || alerted.current.has(Number(index))) continue;
      alerted.current.add(Number(index));
      navigator.vibrate?.(200);
      const context = audio.current;
      if (context?.state !== 'running') continue;
      const tone = context.createOscillator();
      const volume = context.createGain();
      volume.gain.value = 0.1;
      tone.connect(volume).connect(context.destination);
      tone.start();
      tone.stop(context.currentTime + 0.3);
    }
  }, [timers, now]);

  useEffect(() => {
    let closed = false;
    let lock: WakeLockSentinel | undefined;
    let requesting = false;
    async function acquire() {
      if (requesting || !navigator.wakeLock || document.hidden || (lock && !lock.released)) return;
      requesting = true;
      try {
        const requested = await navigator.wakeLock.request('screen');
        if (closed || document.hidden) await requested.release();
        else lock = requested;
      } catch {
        // The browser may deny Wake Lock on this device or when battery is low.
      } finally {
        requesting = false;
      }
    }
    void acquire();
    document.addEventListener('visibilitychange', acquire);
    return () => {
      closed = true;
      document.removeEventListener('visibilitychange', acquire);
      void lock?.release().catch(() => undefined);
      void audio.current?.close().catch(() => undefined);
      audio.current = null;
    };
  }, []);

  useEffect(() => { if (step > 0) instruction.current?.focus(); }, [step]);

  function move(delta: number) {
    setStep(current => Math.max(0, Math.min(steps.length - 1, current + delta)));
  }

  function start(index: number, seconds: number) {
    if (typeof AudioContext !== 'undefined') {
      try {
        audio.current ??= new AudioContext();
        void audio.current.resume().catch(() => undefined);
      } catch {
        // The visual timer remains available when audio playback is unavailable.
      }
    }
    const timestamp = Date.now();
    alerted.current.delete(index);
    setNow(timestamp);
    setTimers(current => ({ ...current, [index]: { endsAt: timestamp + seconds * 1000, remaining: seconds } }));
  }

  function complete() {
    try {
      const current: unknown = JSON.parse(localStorage.getItem(storageKey) ?? '[]');
      if (!Array.isArray(current)) throw new Error('Invalid cooking history');
      const record = { recipeId, instanceId, completedAt: new Date().toISOString() };
      localStorage.setItem(storageKey, JSON.stringify([...current.slice(-499), record]));
      onExit();
    } catch {
      setSaveError(true);
    }
  }

  const availableTimers = steps.flatMap((text, index) => {
    const duration = stepDuration(text);
    return duration && (index === step || timers[index]) ? [{ index, duration }] : [];
  });

  return <section className="cooking-mode mx-auto grid max-w-[680px] gap-4">
    <header className="flex flex-wrap items-center justify-between gap-3">
      <h1 tabIndex={-1}>{name}</h1>
      <button type="button" className="secondary" ref={close} onClick={() => setConfirm(true)}>Закрыть готовку</button>
    </header>
    {portionNote && <details className="card">
      <summary className="min-h-[44px] cursor-pointer">Пересчёт порций</summary>
      <p>{portionNote}</p>
    </details>}
    <article className="card touch-pan-y" onTouchStart={event => {
      const point = event.touches[0];
      touch.current = event.touches.length === 1 ? { x: point.clientX, y: point.clientY } : null;
    }} onTouchCancel={() => { touch.current = null; }} onTouchEnd={event => {
      const origin = touch.current;
      touch.current = null;
      if (!origin) return;
      const point = event.changedTouches[0];
      const dx = point.clientX - origin.x;
      if (Math.abs(dx) >= 55 && Math.abs(dx) > Math.abs(point.clientY - origin.y) * 1.5) move(dx < 0 ? 1 : -1);
    }}>
      <h2 tabIndex={-1} ref={instruction}>Шаг {step + 1} из {steps.length}</h2>
      <p className="text-xl leading-relaxed">{steps[step]}</p>
    </article>
    {availableTimers.map(({ index, duration }) => {
      const timer = timers[index] ?? { endsAt: null, remaining: duration };
      const seconds = remainingAt(timer, now);
      const active = timer.endsAt !== null && seconds > 0;
      return <section key={index} className="card grid gap-2" aria-label={`Таймер шага ${index + 1}`}>
        <p>Таймер шага {index + 1} · <span role="timer" className="tabular-nums">{clockText(seconds)}</span></p>
        {seconds === 0 && <p role="status">Время вышло</p>}
        <div className="flex flex-wrap gap-2">
          {active ? <Button onClick={() => {
            const remaining = remainingAt(timer, Date.now());
            if (!remaining) { setNow(Date.now()); return; }
            setTimers(current => ({ ...current, [index]: { endsAt: null, remaining } }));
          }}>Пауза</Button> : <Button onClick={() => start(index, seconds || duration)}>Запустить таймер</Button>}
          {timers[index] && <Button onClick={() => {
            setTimers(current => ({ ...current, [index]: { endsAt: null, remaining: duration } }));
          }}>Сбросить</Button>}
        </div>
      </section>;
    })}
    {saveError && <p role="alert">Не удалось сохранить отметку. Повторите попытку или закройте режим готовки.</p>}
    <div className="grid grid-cols-2 gap-2">
      <Button disabled={step === 0} onClick={() => move(-1)}>Назад</Button>
      <Button variant="primary" onClick={last ? complete : () => move(1)}>{last ? 'Готово!' : 'Дальше'}</Button>
    </div>
    {confirm && <ConfirmDialog title="Закрыть режим готовки?" description="Активные таймеры остановятся."
      cancelLabel="Продолжить готовить" confirmLabel="Закрыть готовку" returnFocus={close.current}
      onCancel={() => setConfirm(false)} onConfirm={onExit} />}
  </section>;
}
