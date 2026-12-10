import { Link, useNavigate } from 'react-router';
import { useEffect, useRef, useState } from 'react';
import { createDraft, validateStep, type DraftAction, type SettingsDraft, type Step, type StepErrors } from '../../domain/settings';
import { Button, ConfirmDialog } from '../../shared/ui';
import { PeopleStep } from './PeopleStep';
import { BudgetStep } from './BudgetStep';
import { ExclusionsStep } from './ExclusionsStep';
import { HomeProductsStep, type WizardHomeSource } from './HomeProductsStep';

export function Wizard({ draft, onChange, recovery = false, saved = false, onReset, onStart, launchErrors, editingNext = false, homeSource, onApplyProfile, focusNutrition }: {
  draft: SettingsDraft; onChange(action: DraftAction): void; recovery?: boolean; saved?: boolean; onReset?(): Promise<boolean>;
  onApplyProfile?(): void; onStart?(focusAnchor?: string): void; launchErrors?: StepErrors; editingNext?: boolean; homeSource?: WizardHomeSource;
  focusNutrition?: boolean;
}) {
  const [resetOpen, setResetOpen] = useState(false);
  const [resetPending, setResetPending] = useState(false);
  const [profileTrigger, setProfileTrigger] = useState<HTMLButtonElement | null>(null);
  const [exitOpen, setExitOpen] = useState(false);
  const [dialogTrigger, setDialogTrigger] = useState<HTMLElement | null>(null);
  const [errors, setErrors] = useState<StepErrors>({});
  const [productFormOpen, setProductFormOpen] = useState(false);
  const [revealNutrition, setRevealNutrition] = useState(!!focusNutrition && draft.step === 1);
  const pendingFocus = useRef<string | null>(null);
  const touched = useRef(false);
  const nextLock = useRef<ReturnType<typeof setTimeout> | null>(null);
  const active = useRef(true);
  const footer = useRef<HTMLDivElement>(null);
  const content = useRef<HTMLDivElement>(null);
  const navigate = useNavigate();
  useEffect(() => {
    if (!launchErrors) return;
    pendingFocus.current = Object.keys(launchErrors)[0] ?? null;
    setErrors(launchErrors);
  }, [launchErrors]);
  useEffect(() => () => { active.current = false; if (nextLock.current) clearTimeout(nextLock.current); }, []);
  useEffect(() => { document.getElementById('wizard-title')?.focus(); }, [draft.step]);
  useEffect(() => {
    const id = pendingFocus.current;
    if (!id) return;
    // Route h1 focus runs in the parent effect. Field errors take precedence afterwards.
    const frame = requestAnimationFrame(() => {
      const invalid = document.getElementById(id);
      if (invalid) { invalid.focus(); (invalid.closest('.field') ?? invalid).scrollIntoView({ block: 'center' }); pendingFocus.current = null; }
    });
    return () => cancelAnimationFrame(frame);
  }, [draft.step, errors]);
  useEffect(() => {
    const node = footer.current;
    if (!node) return;
    const measure = () => content.current?.style.setProperty('--footer-height', `${node.getBoundingClientRect().height}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(node);
    return () => observer.disconnect();
  }, []);
  function change(action: DraftAction) {
    touched.current = true;
    if (action.type === 'step' && action.value !== 1 && revealNutrition) setRevealNutrition(false);
    if (action.type === 'step' && action.value !== 4) setProductFormOpen(false);
    if (action.type === 'clearManualNutrition') setErrors({});
    onChange(action);
  }
  function review(focusAnchor = 'generate-menu') {
    for (const step of [1, 2, 3, 4] as const) {
      const found = validateStep(draft, step);
      if (Object.keys(found).length) {
        pendingFocus.current = Object.keys(found)[0];
        change({ type: 'step', value: step }); setErrors(found); return;
      }
    }
    setErrors({}); onStart?.(focusAnchor);
  }
  function exit() {
    if (touched.current || JSON.stringify(draft) !== JSON.stringify(createDraft())) setExitOpen(true);
    else navigate('/');
  }
  function back(trigger: HTMLButtonElement) {
    setErrors({});
    if (draft.step === 1) {
      setDialogTrigger(trigger);
      exit();
      return;
    }
    change({ type: 'step', value: (draft.step - 1) as Step });
  }
  function next() {
    if (nextLock.current) { document.getElementById('wizard-title')?.focus(); return; }
    if (draft.step === 4) return;
    const found = validateStep(draft);
    pendingFocus.current = Object.keys(found)[0] ?? null;
    setErrors(found);
    if (pendingFocus.current) return;
    nextLock.current = setTimeout(() => { nextLock.current = null; }, 250);
    change({ type: 'step', value: (draft.step + 1) as Step });
  }
  const titles = ['Для кого составляем меню', 'Бюджет и готовка', 'Предпочтения и ограничения', 'Продукты дома'];
  return <section className="wizard" aria-labelledby="wizard-title">
    <div className="wizard-navigation">
      <Link className="back" to="/" onClick={event => { event.preventDefault(); setDialogTrigger(event.currentTarget); exit(); }}>На главную</Link>
      {recovery && <Button onClick={event => { setDialogTrigger(event.currentTarget); setResetOpen(true); }} disabled={resetPending}>Сбросить черновик</Button>}
    </div>
    <p className="eyebrow">Шаг {draft.step} из 4</p>
    <div className="steps" role="progressbar" aria-label="Настройка меню" aria-valuemin={0} aria-valuemax={4} aria-valuenow={draft.step}>
      {[1, 2, 3, 4].map(step => <span key={step} className={step <= draft.step ? 'filled' : ''} />)}
    </div>
    {resetOpen && <ConfirmDialog destructive returnFocus={dialogTrigger} fallbackFocusId="wizard-title" title="Сбросить черновик?" description="Настройки мастера на этом устройстве будут удалены" cancelLabel="Оставить черновик" confirmLabel="Сбросить черновик" onCancel={() => { if (!resetPending) setResetOpen(false); }} onConfirm={() => {
      if (resetPending || !onReset) return;
      setResetPending(true);
      void onReset().then(success => { if (active.current) { setResetPending(false); if (success) { touched.current = false; setResetOpen(false); setErrors({}); setProductFormOpen(false); } } });
    }} />}
    <h1 id="wizard-title" tabIndex={-1}>{titles[draft.step - 1]}</h1>
    {draft.step === 1 && onApplyProfile && <Button className="wizard-profile-action" onClick={event => setProfileTrigger(event.currentTarget)}>Загрузить настройки профиля</Button>}
    {profileTrigger && <ConfirmDialog returnFocus={profileTrigger} title="Загрузить настройки профиля?"
      description="Возьмём из профиля число людей, бюджет, время готовки, диеты и исключённые продукты."
      cancelLabel="Отмена" confirmLabel="Загрузить из профиля" onCancel={() => setProfileTrigger(null)} onConfirm={() => {
        touched.current = true;
        onApplyProfile?.();
        setErrors({});
        setProfileTrigger(null);
      }} />}
    {editingNext && <p className="notice">Редактируются настройки следующего меню</p>}
    <div ref={content} className="has-sticky-actions">
      {draft.step === 1 && <PeopleStep draft={draft} onChange={change} errors={errors} disabled={resetPending} focusNutrition={revealNutrition} />}
      {draft.step === 2 && <BudgetStep draft={draft} onChange={change} errors={errors} disabled={resetPending} />}
      {draft.step === 3 && <ExclusionsStep draft={draft} onChange={change} errors={errors} disabled={resetPending} />}
      {draft.step === 4 && <HomeProductsStep draft={draft} onChange={change} errors={errors} disabled={resetPending} homeSource={homeSource} onProductFormChange={setProductFormOpen} />}
      {(draft.step === 3 || draft.step === 4) && !productFormOpen && <div className="mt-4">
        <p id="skip-hint" className="hint">{draft.step === 3 ? 'Пропуск сохранит выбранные ограничения и исключения' : 'Пропуск сохранит добавленные продукты. Запасы не списываются'}</p>
        <Button id="skip-step" aria-describedby="skip-hint" disabled={resetPending} onClick={() => draft.step === 3 ? change({ type: 'step', value: 4 }) : review('skip-step')}>Пропустить</Button>
      </div>}
    </div>
    <div ref={footer} className="sticky-actions wizard-actions" hidden={productFormOpen}>
      <Button className="wizard-back" disabled={resetPending} onClick={event => back(event.currentTarget)}><span aria-hidden="true">←</span> Назад</Button>
      {draft.step < 4 && <Button variant="primary" disabled={resetPending} onClick={next}>Далее</Button>}
      {draft.step === 4 && <Button id="generate-menu" variant="primary" disabled={resetPending} onClick={() => review()}>Составить меню</Button>}
    </div>
    {exitOpen && <ConfirmDialog returnFocus={dialogTrigger} title="Выйти из мастера?" description={saved ? 'Черновик останется на этом устройстве' : 'Изменения не сохранены на этом устройстве'} cancelLabel="Продолжить настройку" confirmLabel="Выйти из мастера" onCancel={() => setExitOpen(false)} onConfirm={() => navigate('/')} />}
  </section>;
}
