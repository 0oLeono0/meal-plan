import React, { useEffect, useMemo, useRef, useState, useSyncExternalStore } from 'react';
import { createRoot } from 'react-dom/client';
import { BrowserRouter, Link, Navigate, NavLink, Route, Routes, useLocation, useNavigate } from 'react-router';
import { createDraft, draftReducer, type DraftAction, type SettingsDraft } from '../domain/settings';
import { createGuestDraftAdapter, type GuestDraftPort } from '../adapters/guestDraft';
import { Wizard } from '../features/wizard/Wizard';
import { MenuTemplates } from '../features/wizard/MenuTemplates';
import { ProfilePage } from '../features/profile/ProfilePage';
import { applyProfile } from '../domain/profile';
import { readBrowserProfile, type ProfileLoadResult } from '../adapters/profile';
import { Button, ConfirmDialog, Status } from '../shared/ui';
import { createGenerationController, mealEditingUnavailable, pantryCalculationUnavailable, visiblePlanSnapshot, type GenerationOrigin, type PantryInventoryState } from '../features/generation/controller';
import { createActivePlanAdapter, type ActivePlanPort } from '../adapters/activePlan';
import { createPantryInventoryAdapter, inventoryPantrySnapshot, PANTRY_INVENTORY_KEY, suggestedInventoryRows, type PantryInventoryPort } from '../adapters/pantryInventory';
import { createShoppingListAdapter, type ShoppingListPort } from '../adapters/shoppingList';
import { createVersionedGeneration } from '../adapters/generation';
import { bundledCatalogPort, sourceApprovedCatalogPorts } from '../data/catalog';
import { trustedCatalogs as defaultTrustedCatalogs, type TrustedCatalogRegistry } from '../adapters/trustedCatalogs';
import type { Catalog, CatalogLoadResult, CatalogPort } from '../domain/catalog';
import { buildAppliedSettings, sameSnapshot, selectQuickStartInput, type AppliedSettings } from '../domain/appliedSettings';
import { isCustomProductId } from '../domain/customProducts';
import { applyMenuTemplate, type MenuTemplate } from '../domain/menuTemplates';
import { createPlanInputs, type GenerationMode, type GenerationPort, type PlanInputs } from '../domain/plan';
import { GenerationPage } from '../features/generation/GenerationPage';
import { MenuPage } from '../features/menu/MenuPage';
import { useNutritionReminder } from '../features/menu/NutritionReminder';
import { nutritionKeys, parseManualTarget } from '../domain/nutritionTarget';
import { MAX_EXACT_DIGITS } from '../domain/quantities';
import { ShoppingPage, useShoppingList } from '../features/shopping/ShoppingPage';
import { RecipePage } from '../features/recipe/RecipePage';
import { RecipeCatalog } from '../features/recipe/RecipeCatalog';
import { SavedPage } from '../features/saved/SavedPage';
import { useFavorites } from '../features/saved/useFavorites';
import type { MenuHistoryEntry } from '../adapters/savedMeals';
import { PlanLoading } from '../features/plan/PlanLoading';
import { PantryPage } from '../features/pantry/PantryPage';
import { MealSearchPage } from '../features/search/MealSearchPage';
import { accountConfig } from '../adapters/accountConfig';
import { AccountPage } from '../features/account/AccountPage';
import { browserStorageEventKey, clearWorkspaceSelection, isAccountWorkspace, readWorkspace, readWorkspaceSelection, setWorkspaceForPage, switchWorkspace } from '../adapters/browserWorkspace';
import { createGenerationSeed } from './generationSeed';
import '../shared/styles/tokens.css';

export const appConfig = { brand: 'MealPlan' };

export type PlanPresence = { status: 'absent' } | { status: 'valid'; planId: string } | { status: 'pending' } | { status: 'error' };
export interface PlanPresencePort { load(): Promise<unknown> }
const guestDraft = createGuestDraftAdapter();
const activePlan = createActivePlanAdapter();
const pantryInventory = createPantryInventoryAdapter();
const shoppingList = createShoppingListAdapter();
const localGeneration = createVersionedGeneration(sourceApprovedCatalogPorts);

function parsePresence(value: unknown): PlanPresence {
  if (typeof value !== 'object' || value === null || !('status' in value)) return { status: 'absent' };
  if (value.status === 'pending' || value.status === 'error') return { status: value.status };
  if (value.status === 'valid' && 'planId' in value && typeof value.planId === 'string' && value.planId.trim()) return { status: 'valid', planId: value.planId };
  return { status: 'absent' };
}

export function WelcomePage({ brand = appConfig.brand, onStart, onQuickStart, quickStartBasis, quickStartStock, people = '2', onUseTemplate }: {
  brand?: string; onStart(): void; onQuickStart?(): void; quickStartBasis?: string; quickStartStock?: string;
  people?: string; onUseTemplate?(template: MenuTemplate): void;
}) {
  return <><section className="welcome" aria-labelledby="welcome-title">
    <div className="welcome-intro">
      <p className="brand" translate="no">{brand}</p>
      <h1 id="welcome-title" tabIndex={-1}>Меню с учётом ваших привычек</h1>
      <p>Выберите бюджет, ограничения и продукты дома</p>
      <p className="journey">Настройки → Меню → Покупки</p>
      {onUseTemplate && <a className="welcome-templates-link" href="#menu-templates-title">Шаблоны меню <span aria-hidden="true">↓</span></a>}
      <Link to="/search" className="welcome-templates-link welcome-search-link">Поиск</Link>
    </div>
    <img className="welcome-photo" src={`${import.meta.env.BASE_URL}welcome-syrniki.jpg`} alt="" width="720" height="540" />
    <div className="welcome-actions">
      <div className="welcome-buttons">
        <Button variant="primary" onClick={onStart}>Составить меню</Button>
        {onQuickStart && <Button id="quick-start" onClick={onQuickStart}>Меню за 1 клик</Button>}
      </div>
      {quickStartBasis && <p className="hint">{quickStartBasis}</p>}
      {quickStartStock && <p className="hint">{quickStartStock}</p>}
      <p className="hint">Без регистрации. Черновик хранится на этом устройстве.</p>
    </div>
  </section>
    {onUseTemplate && <MenuTemplates people={people} onUse={onUseTemplate} />}
  </>;
}

interface AppProps {
  draftPort?: GuestDraftPort;
  planPresencePort?: PlanPresencePort;
  brand?: string;
  generationPort?: GenerationPort;
  activePlanPort?: ActivePlanPort;
  pantryInventoryPort?: PantryInventoryPort;
  shoppingListPort?: ShoppingListPort;
  catalogPort?: CatalogPort;
  trustedCatalogs?: TrustedCatalogRegistry;
}
type LoadState = 'loading' | 'ready' | 'corrupt' | 'error';
type SaveState = 'idle' | 'saving' | 'saved' | 'error';

export function App({ draftPort = guestDraft, planPresencePort, brand = appConfig.brand, generationPort = localGeneration, activePlanPort = activePlan, pantryInventoryPort = pantryInventory, shoppingListPort = shoppingList, catalogPort = bundledCatalogPort, trustedCatalogs = defaultTrustedCatalogs }: AppProps) {
  const controller = useMemo(() => createGenerationController({ generation: generationPort, activePlan: activePlanPort, pantryInventory: pantryInventoryPort, trustedCatalogs }), [generationPort, activePlanPort, pantryInventoryPort, trustedCatalogs]);
  const operation = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const [catalog, setCatalog] = useState<CatalogLoadResult | null>(null);
  const [draft, setDraft] = useState(createDraft);
  const [profile, setProfile] = useState(readBrowserProfile);
  const currentDraft = useRef(draft);
  const memoryEdited = useRef(false);
  const homeEdited = useRef(false);
  const [loadState, setLoadState] = useState<LoadState>('loading');
  const [saveState, setSaveState] = useState<SaveState>('idle');
  const [presence, setPresence] = useState<PlanPresence>({ status: 'pending' });
  const revision = useRef(0);
  const saveQueue = useRef<Promise<void>>(Promise.resolve());
  const mounted = useRef(false);
  const resetting = useRef(false);

  useEffect(() => { void controller.load(); void controller.loadPantry(); return () => controller.dispose(); }, [controller]);
  useEffect(() => {
    function refreshPantry(event: StorageEvent) {
      const key = browserStorageEventKey(event);
      if (key !== PANTRY_INVENTORY_KEY && key !== null) return;
      void controller.loadPantry();
    }
    window.addEventListener('storage', refreshPantry);
    return () => window.removeEventListener('storage', refreshPantry);
  }, [controller]);
  useEffect(() => {
    let current = true;
    void catalogPort.load().then(value => { if (current) setCatalog(value); }, () => { if (current) setCatalog({ status: 'invalid', diagnostics: [] }); });
    return () => { current = false; };
  }, [catalogPort]);

  useEffect(() => {
    let active = true;
    mounted.current = true;
    setLoadState('loading');
    setPresence({ status: 'pending' });
    setSaveState('idle');
    memoryEdited.current = false;
    const readDraft = async () => {
      try {
        const result = await draftPort.load();
        if (!active) return;
        if (result.status === 'loaded' || result.status === 'missing') {
          const savedProfile = result.status === 'missing' ? readBrowserProfile() : undefined;
          const next = savedProfile?.status === 'loaded' ? applyProfile(result.draft, savedProfile.profile) : result.draft;
          currentDraft.current = next;
          homeEdited.current = result.status === 'loaded' && (result.homeEdited ?? true);
          setDraft(next);
          setLoadState('ready');
          if (result.status === 'loaded') setSaveState('saved');
        } else setLoadState(result.status);
      } catch { if (active) setLoadState('error'); }
    };
    const readPresence = async () => {
      if (!planPresencePort) return;
      try { const result = parsePresence(await planPresencePort.load()); if (active) setPresence(result); }
      catch { if (active) setPresence({ status: 'error' }); }
    };
    void readDraft();
    void readPresence();
    return () => { active = false; mounted.current = false; revision.current++; };
  }, [draftPort, planPresencePort]);

  function persist(next: SettingsDraft) {
    const request = ++revision.current;
    const authoredHome = homeEdited.current;
    setSaveState('saving');
    saveQueue.current = saveQueue.current.catch(() => undefined).then(async () => {
      if (!mounted.current || resetting.current || request !== revision.current) return;
      try {
        const result = await draftPort.save(next, authoredHome);
        if (mounted.current && revision.current === request) setSaveState(result.status === 'saved' ? 'saved' : 'error');
      } catch { if (mounted.current && revision.current === request) setSaveState('error'); }
    });
  }

  function change(action: DraftAction) {
    updateDraft(draftReducer(currentDraft.current, action), action.type === 'home');
  }

  function updateDraft(next: SettingsDraft, authoredHome = false) {
    if (resetting.current || loadState === 'loading') return;
    memoryEdited.current = true;
    if (authoredHome) homeEdited.current = true;
    currentDraft.current = next;
    setDraft(next);
    if (loadState === 'ready') persist(next);
  }

  async function retry() {
    if (resetting.current) return;
    setSaveState('saving');
    if (loadState === 'error') {
      const readRevision = revision.current;
      try {
        const result = await draftPort.load();
        if (!mounted.current || resetting.current || revision.current !== readRevision) return;
        if (result.status === 'error' || result.status === 'corrupt') {
          setLoadState(result.status);
          setSaveState('error');
          return;
        }
        setLoadState('ready');
        // Check after the await: edits made while reading also take precedence.
        if (!memoryEdited.current) {
          currentDraft.current = result.draft;
          homeEdited.current = result.status === 'loaded' && (result.homeEdited ?? true);
          setDraft(result.draft);
          setSaveState(result.status === 'loaded' ? 'saved' : 'idle');
          return;
        }
      } catch { if (mounted.current) setSaveState('error'); return; }
    }
    persist(currentDraft.current);
  }

  function updateProfile(result: ProfileLoadResult) {
    setProfile(result);
    if (result.status === 'loaded' && loadState === 'ready' && saveState === 'idle' && !memoryEdited.current) {
      const next = applyProfile(currentDraft.current, result.profile);
      currentDraft.current = next;
      setDraft(next);
    }
  }

  async function resetDraft() {
    resetting.current = true;
    revision.current++;
    setSaveState('saving');
    // Let an already-started write finish before deleting this exact key.
    await saveQueue.current.catch(() => undefined);
    try {
      const result = await draftPort.reset();
      if (!mounted.current) return false;
      if (result.status !== 'saved') { setSaveState('error'); return false; }
      const base = createDraft();
      const next = profile.status === 'loaded' ? applyProfile(base, profile.profile) : base;
      currentDraft.current = next;
      memoryEdited.current = false;
      homeEdited.current = false;
      setDraft(next);
      setLoadState('ready');
      setSaveState('idle');
      return true;
    } catch { if (mounted.current) setSaveState('error'); return false; }
    finally { resetting.current = false; }
  }

  const actualPresence = planPresencePort ? presence : operation.presence;
  const loading = loadState === 'loading' || actualPresence.status === 'pending' || catalog === null;
  return <BrowserRouter>
    <AppLayout brand={brand} loading={loading}>
      {loading ? <InitialLoadStatus /> : <>
        {loadState === 'corrupt' && <div className="notice recovery-notice" role="alert"><p>Не удалось восстановить настройки. Сохранённые данные повреждены или имеют другую версию</p><p>Можно продолжить в памяти. Исходная запись останется без изменений.</p></div>}
        {loadState !== 'error' && (saveState === 'saved' || saveState === 'saving') && <p className="draft-status" role="status">{saveState === 'saved' ? 'Сохранено на этом устройстве' : 'Сохраняем настройки…'}</p>}
        {(loadState === 'error' || saveState === 'error') && <div className="notice recovery-notice">
          <p role="status">{saveState === 'saving' ? 'Сохраняем настройки…' : loadState === 'error' ? 'Не удалось прочитать настройки. Изменения доступны до закрытия страницы' : 'Не удалось сохранить на этом устройстве. Изменения доступны до закрытия страницы'}</p>
          <button type="button" disabled={saveState === 'saving'} onClick={() => void retry()}>Повторить сохранение</button>
        </div>}
        {actualPresence.status === 'error' && (planPresencePort ? <PresenceNotice everywhere /> : loadState !== 'corrupt' && <PresenceNotice />)}
        <ApplicationRoutes brand={brand} profile={profile} onUpdateProfile={updateProfile}
          applyTemplate={template => updateDraft(applyMenuTemplate(currentDraft.current, template))}
          onApplyProfile={profile.status === 'loaded' && loadState === 'ready'
            ? () => updateDraft(applyProfile(currentDraft.current, profile.profile)) : undefined} draft={draft} homeEdited={homeEdited.current} change={change} repeatSettings={entry => updateDraft(repeatMenuDraft(entry, currentDraft.current.home))} controller={controller} shoppingListPort={shoppingListPort} catalog={catalog!} reloadCatalog={async () => { try { const value = await catalogPort.load(); setCatalog(value); return value; } catch { return { status: 'invalid', diagnostics: [] }; } }} presence={actualPresence} recovery={loadState === 'corrupt' || loadState === 'error'} saved={loadState === 'ready' && saveState === 'saved'} resetDraft={resetDraft} />
      </>}
    </AppLayout>
  </BrowserRouter>;
}

function repeatMenuDraft(entry: MenuHistoryEntry, home: SettingsDraft['home']): SettingsDraft {
  const { settings } = entry;
  return { ...settings, step: 1, restrictions: [...settings.restrictions], exclusionIds: [...settings.exclusionIds], home };
}

function PresenceNotice({ everywhere = false }: { everywhere?: boolean }) {
  const { pathname } = useLocation();
  return everywhere || pathname === '/' || pathname === '/plan/new'
    ? <p className="notice recovery-notice">Не удалось проверить наличие меню. Настройки доступны.</p>
    : null;
}

function InitialLoadStatus() {
  const { pathname } = useLocation();
  if (pathname.startsWith('/recipe')) return <PlanLoading kind="recipe" />;
  if (pathname === '/shopping' || pathname === '/menu') return <PlanLoading kind={pathname === '/menu' ? 'menu' : 'shopping'} />;
  return <Status>Восстанавливаем настройки…</Status>;
}

interface LaunchRequest {
  readonly settings: AppliedSettings;
  readonly origin: GenerationOrigin;
  readonly pantry: PantryInventoryState | undefined;
  readonly pantrySnapshot?: PlanInputs['pantrySnapshot'];
  readonly wizardPantryToken?: string | null;
  readonly mode?: GenerationMode;
  readonly recalculate?: true;
  readonly confirmedMenuRevision?: number;
}

function ApplicationRoutes({ brand, profile, onUpdateProfile, onApplyProfile, draft, homeEdited, change, repeatSettings, applyTemplate, controller, shoppingListPort, catalog, reloadCatalog, presence, recovery, saved, resetDraft }: {
  brand: string; profile: ProfileLoadResult; onUpdateProfile(value: ProfileLoadResult): void; onApplyProfile?(): void; draft: SettingsDraft; homeEdited: boolean; change(action: DraftAction): void; repeatSettings(entry: MenuHistoryEntry): void; controller: ReturnType<typeof createGenerationController>;
  shoppingListPort: ShoppingListPort; catalog: CatalogLoadResult; reloadCatalog(): Promise<CatalogLoadResult>; presence: PlanPresence; recovery: boolean; saved: boolean; resetDraft(): Promise<boolean>;
  applyTemplate(template: MenuTemplate): void;
}) {
  const operation = useSyncExternalStore(controller.subscribe, controller.getSnapshot);
  const favorites = useFavorites();
  const shopping = useShoppingList(shoppingListPort, operation, controller.isActivePlanCurrent, controller.load);
  const navigate = useNavigate();
  const { pathname, state: routeState } = useLocation();
  const reminder = useNutritionReminder();
  const [launchErrors, setLaunchErrors] = useState<ReturnType<typeof buildAppliedSettings> | null>(null);
  const [catalogError, setCatalogError] = useState(false);
  const [launchPantryIssue, setLaunchPantryIssue] = useState<'unavailable' | 'changed' | 'menu-changed' | 'menu-unavailable' | null>(null);
  const [launchConfirmation, setLaunchConfirmation] = useState<{ request: LaunchRequest; trigger: HTMLElement | null } | null>(null);
  const [postponedRecalculation, setPostponedRecalculation] = useState<string | null>(null);
  const returningFocus = useRef<{ route: string; anchor: string } | null>(null);
  const previousRoute = useRef(pathname);
  const launch = useRef<LaunchRequest | null>(null);
  const generationStarted = useRef(false);
  const catalogAttempt = useRef(0);
  const pantry = operation.pantry;
  const historicalRows = pantry?.status === 'missing' && operation.active
    ? suggestedInventoryRows(operation.active.plan.inputs.pantrySnapshot) : undefined;
  const proposedRows = homeEdited ? undefined : pantry?.status === 'loaded' ? pantry.confirmed?.rows : historicalRows;
  const wizardDraft = proposedRows ? { ...draft, home: [...proposedRows] } : draft;
  const homeSource = homeEdited ? 'draft' : proposedRows ? (historicalRows ? 'previous' : 'inventory') : undefined;
  const hasDraftNutrition = parseManualTarget(draft.manualNutrition).status === 'valid'
    && nutritionKeys.every(key => draft.manualNutrition[key].length <= MAX_EXACT_DIGITS);
  function openTemplate(template: MenuTemplate) {
    applyTemplate(template);
    setLaunchErrors(null);
    setLaunchPantryIssue(null);
    navigate('/plan/new');
  }
  function openNutrition() {
    setLaunchErrors(null);
    setLaunchPantryIssue(null);
    if (draft.step !== 1) change({ type: 'step', value: 1 });
    navigate('/plan/new', { state: { openNutrition: true } });
  }
  useEffect(() => {
    if (previousRoute.current === '/plan/generating' && pathname !== '/plan/generating' && operation.status !== 'succeeded') {
      launch.current = null;
      generationStarted.current = false;
      catalogAttempt.current++;
      controller.cancel();
    } else if (previousRoute.current === '/menu' && pathname !== '/menu' && pathname !== '/plan/generating'
      && operation.intent !== 'edit' && (operation.status === 'pending' || operation.status === 'saving')) {
      catalogAttempt.current++;
      controller.cancel();
    }
    previousRoute.current = pathname;
    // Store notifications can commit before React Router's transition. Keep the
    // origin until its destination exists, rather than consuming it on the old page.
    if (returningFocus.current?.route === pathname) {
      const { anchor } = returningFocus.current; returningFocus.current = null;
      requestAnimationFrame(() => (document.getElementById(anchor) ?? document.querySelector<HTMLElement>('h1'))?.focus());
    }
  }, [pathname, controller, operation.status, operation.intent]);
  useEffect(() => {
    if (operation.status === 'succeeded' && pathname === '/plan/generating') navigate('/menu', { replace: true });
  }, [operation.status, pathname, navigate]);
  useEffect(() => {
    const request = launch.current;
    if (pathname !== '/plan/generating' || !request) return;
    if (operation.status === 'pending' || operation.status === 'saving') generationStarted.current = true;
    if (operation.status !== 'idle' || !generationStarted.current || pantry?.status === 'pending') return;
    generationStarted.current = false;
    launch.current = null;
    if (!controller.canStartWithPantry(pantry)) setLaunchPantryIssue('unavailable');
    else setLaunchPantryIssue(pantry !== request.pantry ? 'changed' : 'menu-changed');
    returningFocus.current = { route: request.origin.returnRoute, anchor: request.origin.focusAnchor };
    navigate(request.origin.returnRoute, { replace: true });
  }, [pathname, operation.status, pantry, controller, navigate]);
  function start(quick = false, focusAnchor = 'generate-menu') {
    if (operation.status === 'pending' || operation.status === 'saving') return;
    const applied = quick ? selectQuickStartInput(draft, operation.lastApplied) : buildAppliedSettings(wizardDraft);
    setLaunchErrors(applied);
    if (applied.status === 'invalid') { change({ type: 'step', value: applied.step }); navigate('/plan/new'); return; }
    if (!controller.canStartWithPantry(pantry)) { setLaunchPantryIssue('unavailable'); return; }
    setLaunchPantryIssue(null);
    const origin = { returnRoute: pathname, focusAnchor: quick ? 'quick-start' : focusAnchor };
    const authored = !quick && homeEdited;
    const pantrySnapshot = authored ? undefined : pantry?.confirmed?.token != null
      ? inventoryPantrySnapshot(pantry.confirmed.rows) : quick ? operation.active?.plan.inputs.pantrySnapshot : undefined;
    const request: LaunchRequest = { settings: applied.settings, origin, pantry, pantrySnapshot,
      ...(authored ? { wizardPantryToken: pantry?.confirmed?.token ?? null } : {}) };
    if (operation.active) {
      setLaunchConfirmation({ request, trigger: document.getElementById(origin.focusAnchor) }); return;
    }
    performStart(request);
  }
  function startLeftovers(trigger: HTMLElement) {
    if (operation.status === 'pending' || operation.status === 'saving') return;
    if (operation.loadStatus !== 'loaded' && operation.loadStatus !== 'missing') {
      setLaunchPantryIssue('menu-unavailable'); return;
    }
    if (!pantry?.confirmed?.rows.length || !controller.canStartWithPantry(pantry)) {
      setLaunchPantryIssue('unavailable'); return;
    }
    const applied = selectQuickStartInput(draft, operation.lastApplied);
    setLaunchErrors(applied);
    if (applied.status === 'invalid') { change({ type: 'step', value: applied.step }); navigate('/plan/new'); return; }
    setLaunchPantryIssue(null);
    const request: LaunchRequest = { settings: applied.settings, origin: { returnRoute: '/pantry', focusAnchor: trigger.id },
      pantry, pantrySnapshot: inventoryPantrySnapshot(pantry.confirmed.rows), mode: 'leftovers', confirmedMenuRevision: operation.editRevision };
    if (operation.active) setLaunchConfirmation({ request, trigger });
    else performStart(request);
  }
  function requestRecalculation(trigger: HTMLElement) {
    const current = controller.getSnapshot();
    if (!current.active || mealEditingUnavailable(current)) return;
    const request: LaunchRequest = { settings: current.active.plan.inputs.appliedSettings,
      origin: { returnRoute: pathname, focusAnchor: trigger.id }, pantry: current.pantry,
      confirmedMenuRevision: current.editRevision, recalculate: true };
    setLaunchPantryIssue(null);
    setLaunchConfirmation({ request, trigger });
  }
  function runLaunch(request: LaunchRequest, readyCatalog: Catalog) {
    return controller.start(createPlanInputs(request.settings, readyCatalog, { seed: createGenerationSeed(), pantrySnapshot: request.pantrySnapshot }),
      request.origin, request);
  }
  function performStart(request: LaunchRequest) {
    if (!controller.canStartWithPantry(request.pantry)) { setLaunchPantryIssue('changed'); return; }
    const current = controller.getSnapshot();
    if ((request.mode || request.recalculate) && request.confirmedMenuRevision !== current.editRevision) {
      setLaunchPantryIssue('menu-changed'); return;
    }
    if (request.mode && current.loadStatus !== 'loaded' && current.loadStatus !== 'missing') {
      setLaunchPantryIssue('menu-unavailable'); return;
    }
    if (request.recalculate && mealEditingUnavailable(current)) return;
    launch.current = request;
    generationStarted.current = false;
    setCatalogError(!request.recalculate && catalog.status !== 'loaded');
    navigate('/plan/generating');
    if (request.recalculate) void controller.recreateSet(request.origin, { pantry: request.pantry, editRevision: request.confirmedMenuRevision });
    else if (catalog.status === 'loaded') void runLaunch(request, catalog.catalog);
  }
  async function retryLaunchPantry() {
    await controller.loadPantry();
    if (controller.canStartWithPantry(controller.getSnapshot().pantry)) setLaunchPantryIssue(null);
  }
  function settings(budget = false) {
    catalogAttempt.current++; controller.cancel(); setCatalogError(false);
    if (budget) change({ type: 'step', value: 2 });
    navigate('/plan/new');
  }
  function cancel() {
    const origin = launch.current?.origin ?? operation.origin;
    const route = origin?.returnRoute ?? '/plan/new';
    returningFocus.current = { route, anchor: origin?.focusAnchor ?? 'wizard-title' };
    launch.current = null;
    controller.cancel();
    navigate(route);
  }
  async function retryGeneration() {
    if (!catalogError) { await controller.retryGeneration(); return; }
    const atAttempt = ++catalogAttempt.current;
    const loaded = await reloadCatalog();
    if (atAttempt !== catalogAttempt.current || previousRoute.current !== '/plan/generating' || !launch.current) return;
    if (loaded.status === 'loaded') {
      setCatalogError(false);
      const request = launch.current;
      if (!controller.canStartWithPantry(request.pantry)) {
        setLaunchPantryIssue('changed');
        returningFocus.current = { route: request.origin.returnRoute, anchor: request.origin.focusAnchor };
        navigate(request.origin.returnRoute);
        return;
      }
      if (request.mode && request.confirmedMenuRevision !== controller.getSnapshot().editRevision) {
        setLaunchPantryIssue('menu-changed');
        cancel(); return;
      }
      await runLaunch(request, loaded.catalog);
    }
  }
  const basis = operation.lastApplied ? 'Используем последние применённые настройки' : sameSnapshot(draft, createDraft())
    ? '2 человека · 7 дней · 3 000 ₽ · до 30 минут · среднее разнообразие · без ограничений' : 'Используем настройки из черновика';
  const confirmedInventory = pantry?.confirmed;
  let quickStartStock: string | undefined;
  if (pantry?.status === 'loaded' && confirmedInventory?.token != null) {
    quickStartStock = confirmedInventory.rows.some(row => !isCustomProductId(row.productId))
      ? 'Для подбора используем запасы из холодильника'
      : confirmedInventory.rows.length ? 'Запасов из каталога нет. В списке покупок будут все продукты для меню'
        : 'Холодильник пуст. В списке покупок будут все продукты для меню';
  } else if ((pantry?.status === 'missing' || confirmedInventory?.token === null) && draft.home.some(row => !isCustomProductId(row.productId))) {
    quickStartStock = 'Для подбора используем домашние продукты из черновика';
  }
  const visible = visiblePlanSnapshot(operation);
  const pantryRows = pantry?.confirmed?.rows ?? historicalRows ?? [];
  const planOverview = pathname === '/menu' || pathname === '/shopping';
  const pantryPresentation = planOverview || (pathname.startsWith('/recipe/') && !!operation.active);
  const pantryReadStatus = visible.pantry?.status;
  const noPantryCalculation = pantryCalculationUnavailable(visible);
  const stalePantry = pantryReadStatus === 'corrupt' || pantryReadStatus === 'error' || visible.pantry?.writeStatus === 'conflict';
  const editFeedback = operation.intent === 'edit' && planOverview;
  const menuPortionTarget = pathname === '/menu' ? operation.origin?.menuPortionTarget : undefined;
  const editError = editFeedback && (operation.status === 'memory-only' || operation.status === 'error') ? <div role="alert" className="notice">
    {operation.status === 'error' ? <p>{operation.error?.message}</p>
      : operation.saveError === 'blocked'
        ? <><p>Меню изменилось. Обновите его перед новой правкой</p><Button onClick={() => void controller.retryLoad()}>Обновить меню</Button></>
        : <><p>Не удалось сохранить изменения. Восстановлено прежнее меню</p><Button onClick={() => void controller.retrySave()}>Повторить сохранение</Button></>}
  </div> : null;
  const retainedAfterRead = planOverview && operation.active && ['missing', 'corrupt', 'error'].includes(operation.loadStatus);
  const offerBudgetRecalculation = mealEditingUnavailable(visible) ? undefined : requestRecalculation;
  const active = operation.active;
  const recalculationKey = pathname === '/pantry' && active && confirmedInventory?.token != null && pantry?.status === 'loaded'
      && active.wizardPantryToken !== confirmedInventory.token
      && (operation.changedPantryToken === confirmedInventory.token
        || !sameSnapshot(active.plan.inputs.pantrySnapshot, inventoryPantrySnapshot(confirmedInventory.rows)))
    ? JSON.stringify([active.plan.variants[0].id, confirmedInventory.token]) : null;
  const confirmNewSet = launchConfirmation?.request.mode === 'leftovers' || launchConfirmation?.request.recalculate;
  const recipePage = <RecipePage snapshot={visible} catalog={catalog} favorites={favorites}
      onRetry={source => source === 'plan' ? controller.retryLoad() : reloadCatalog()}
      onChangePortions={(target, multiplier, expectedPlan, returnRoute, expectedRevision) =>
        void controller.changePortions(target, multiplier, expectedPlan, { returnRoute, focusAnchor: 'recipe-portions' }, expectedRevision)}
      requestAlternatives={controller.mealAlternatives}
      onReplaceMeal={(target, recipeId, revision, returnRoute, locationKey) =>
        void controller.editMeal(target, recipeId, revision, { returnRoute, focusAnchor: 'recipe-replace', recipeReplacement: { locationKey, target, recipeId } })}
      onRetrySave={() => void controller.retrySave()} />;
  return <>{active?.historySaveFailed && (pathname === '/menu' || pathname === '/saved') && <p role="alert" className="notice">Новое меню сохранено. Предыдущее меню не удалось добавить в историю на этом устройстве.</p>}{pantryPresentation && !!operation.active && (pantryReadStatus === 'pending' || stalePantry) && <div className="plan-read-model notice">
    {pantryReadStatus === 'pending' && !stalePantry
      ? <Status>{noPantryCalculation ? 'Проверяем запасы…' : 'Проверяем запасы. Пока показан последний подтверждённый расчёт.'}</Status>
      : <div role="alert"><p>{noPantryCalculation ? 'Не удалось проверить актуальные запасы. Расчёт покупок недоступен.' : 'Не удалось проверить актуальные запасы. Показан последний подтверждённый расчёт.'}</p><Button onClick={() => void controller.loadPantry()}>Повторить загрузку запасов</Button></div>}
  </div>}{retainedAfterRead && <div className="plan-read-model" role="alert">
    <p>{operation.loadStatus === 'missing' ? 'Сохранённое меню отсутствует. Показан последний загруженный вариант' : 'Не удалось прочитать сохранённое меню. Показан последний загруженный вариант'}</p>
    <Button onClick={() => void controller.retryLoad()}>Обновить меню</Button>
  </div>}{editFeedback && <div className="plan-read-model" aria-label="Изменение меню">
    {operation.status === 'saving' && <Status>Сохраняем изменения меню…</Status>}
    {operation.status === 'succeeded' && <Status>Изменения сохранены</Status>}
    {!menuPortionTarget && editError}
  </div>}{launchPantryIssue && (pathname === '/' || pathname === '/plan/new' || pathname === '/pantry' || planOverview) && <div className="notice" role="alert">
    <p>{launchPantryIssue === 'menu-changed' ? 'Текущее меню изменилось. Запустите подбор снова'
      : launchPantryIssue === 'menu-unavailable' ? 'Не удалось проверить сохранённое меню перед подбором'
        : launchPantryIssue === 'changed' ? 'Запасы изменились. Проверьте их и запустите подбор снова' : 'Не удалось проверить запасы для нового меню'}</p>
    {launchPantryIssue === 'menu-unavailable' && <Button disabled={operation.loadStatus === 'pending'} onClick={() => {
      void controller.retryLoad().then(() => {
        const { loadStatus } = controller.getSnapshot();
        if (loadStatus === 'loaded' || loadStatus === 'missing') setLaunchPantryIssue(null);
      });
    }}>Обновить меню</Button>}
    {(launchPantryIssue === 'changed' || launchPantryIssue === 'unavailable') && <Button disabled={pantry?.status === 'pending'} onClick={() => void retryLaunchPantry()}>Повторить загрузку запасов</Button>}
  </div>}<Routes>
    <Route path="/" element={presence.status === 'valid' ? <Navigate replace to="/menu" /> : <WelcomePage brand={brand} onStart={() => navigate('/plan/new')} onQuickStart={() => start(true)} quickStartBasis={basis} quickStartStock={quickStartStock} people={draft.people} onUseTemplate={openTemplate} />} />
    <Route path="/plan/new" element={<Wizard draft={wizardDraft} focusNutrition={routeState?.openNutrition === true} onApplyProfile={onApplyProfile} homeSource={homeSource} onChange={change} recovery={recovery} saved={saved} onReset={resetDraft} onStart={anchor => start(false, anchor)} launchErrors={launchErrors?.status === 'invalid' ? launchErrors.errors : undefined} editingNext={!!operation.lastApplied && !sameSnapshot(draft, operation.lastApplied.raw)} />} />
    <Route path="/plan/generating" element={<GenerationPage snapshot={operation} requestedSettings={launch.current?.settings} mode={launch.current?.mode} fromPantry={launch.current?.origin.returnRoute === '/pantry'} catalog={catalog} catalogError={catalogError} draftSaved={saved} onCancel={cancel} onRetry={() => void retryGeneration()} onSettings={settings} onRetrySave={() => void controller.retrySave()} onRetryLoad={() => void controller.retryLoad()} />} />
    <Route path="/menu" element={<MenuPage shoppingState={shopping.state} snapshot={visible}
      nutritionReminder={!reminder.hidden && !hasDraftNutrition
        ? { onOpen: openNutrition, onDismiss: reminder.dismiss } : undefined}
      onRecalculate={offerBudgetRecalculation} mealAlternatives={{ request: controller.mealAlternatives, select: (target, recipeId, revision) => {
      const origin = { returnRoute: '/menu', focusAnchor: 'menu-title' };
      if ('kind' in target) void controller.addMeal(target, recipeId, revision, origin);
      else void controller.editMeal(target, recipeId, revision, origin);
    } }}
      onRemove={(target, expectedPlan, expectedRevision) => void controller.removeMeal(target, expectedPlan, { returnRoute: '/menu', focusAnchor: 'menu-title' }, expectedRevision)}
      onChangePortions={(target, multiplier, expectedPlan, expectedRevision) =>
        void controller.changePortions(target, multiplier, expectedPlan, { returnRoute: '/menu', focusAnchor: 'menu-title', menuPortionTarget: target }, expectedRevision)}
      portionError={menuPortionTarget && editError ? { target: menuPortionTarget, content: editError } : undefined}
      onRetryLoad={() => void controller.retryLoad()} onSelectVariant={id => void controller.selectVariant(id, { returnRoute: '/menu', focusAnchor: 'variants' })} onRetrySave={() => void controller.retrySave()} onCancel={controller.cancel} onAppend={() => void controller.appendVariant({ returnRoute: '/menu', focusAnchor: 'append-variant' })} onRetryGeneration={() => void controller.retryGeneration()} onRecreate={focusAnchor => void controller.recreateSet({ returnRoute: '/menu', focusAnchor })} />} />
    <Route path="/shopping" element={<ShoppingPage brand={brand} snapshot={visible} shopping={shopping} onRecalculate={offerBudgetRecalculation} onRetryLoad={() => void controller.retryLoad()} />} />
    <Route path="/pantry" element={pantry && <PantryPage state={pantry} rows={pantryRows} catalog={catalog} reloadCatalog={reloadCatalog}
      savingMenu={operation.status === 'saving' || operation.status === 'pending'} onSave={controller.savePantry}
      onRetryLoad={() => void controller.loadPantry()} onRetrySave={controller.retryPantrySave} onDiscardSave={controller.discardPantrySave}
      onStartLeftovers={startLeftovers}
      onRecalculate={recalculationKey && recalculationKey !== postponedRecalculation ? offerBudgetRecalculation : undefined}
      onPostponeRecalculation={() => setPostponedRecalculation(recalculationKey)} />} />
    <Route path="/profile" element={<ProfilePage initial={profile} onChangeProfile={onUpdateProfile} accountAvailable={!!accountConfig} />} />
    <Route path="/account" element={<AccountPage config={accountConfig} />} />
    <Route path="/saved" element={<SavedPage catalog={catalog} favorites={favorites} active={active} reloadCatalog={reloadCatalog} people={draft.people} onUseTemplate={openTemplate}
      menuLoadState={operation.loadStatus === 'unloaded' || operation.loadStatus === 'pending' ? 'loading'
        : operation.loadStatus === 'corrupt' || operation.loadStatus === 'error' ? 'unavailable' : 'settled'}
      reloadMenu={() => void controller.retryLoad()}
      onRepeat={entry => { repeatSettings(entry); navigate('/plan/new'); }} />} />
    <Route path="/recipes" element={<RecipeCatalog result={catalog} reload={reloadCatalog} />} />
    <Route path="/search" element={<MealSearchPage result={catalog} reload={reloadCatalog}
      rows={pantry?.status === 'loaded' ? pantry.confirmed?.rows ?? [] : []}
      pantryStatus={pantry?.status ?? 'pending'} />} />
    <Route path="/recipe/:id?" element={recipePage} />
    <Route path="/recipe/:id/cook" element={recipePage} />
    <Route path="*" element={<RouteStatePage title="Страница не найдена" description="Проверьте адрес или начните с главной страницы." to="/" action="На главную" />} />
  </Routes>{launchConfirmation && <ConfirmDialog title={confirmNewSet ? 'Создать новый набор меню?' : 'Составить меню с новыми настройками?'}
    description={launchConfirmation.request.recalculate ? 'Покупки уже рассчитаны по запасам. Прежние варианты будут заменены после успешного сохранения нового набора.'
      : `После успешного сохранения новое меню заменит прежний набор вариантов.${saved ? ' Черновик настроек сохранится' : ''}`}
    cancelLabel="Оставить варианты" confirmLabel={confirmNewSet ? 'Создать новый набор' : 'Составить меню'}
    returnFocus={launchConfirmation.trigger} fallbackFocusId={confirmNewSet ? `${pathname.slice(1)}-title` : 'wizard-title'} onCancel={() => setLaunchConfirmation(null)} onConfirm={() => {
    const confirmed = launchConfirmation; setLaunchConfirmation(null); performStart(confirmed.request);
  }} />}</>;
}

export function RouteStatePage({ title, description, to, action }: { title: string; description: string; to: string; action: string }) {
  return <section className="route-state"><h1 tabIndex={-1}>{title}</h1><p>{description}</p><Link className="primary action-link" to={to}>{action}</Link></section>;
}


const navItems = [{ to: '/menu', label: 'Меню', path: 'M4 3v18M8 3v7H4m4-7v7m5-7v18m0-18c7 1 7 9 0 10' }, { to: '/shopping', label: 'Покупки', path: 'M3 3h2l3 12h10l3-9H6m3 14h.01M18 20h.01' }, { to: '/pantry', label: 'Запасы', path: 'm3 10 9-7 9 7M5 9v12h14V9m-10 12v-7h6v7' }];
function NavIcon({ path }: { path: string }) {
  return <svg width="24" height="24" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true"><path d={path} /></svg>;
}

function AppLayout({ brand, loading, children }: { brand: string; loading: boolean; children: React.ReactNode }) {
  const { pathname, search, hash, state } = useLocation();
  const pantryTarget = pathname === '/pantry' && /^#pantry-row-[\w-]+$/.test(hash) ? hash.slice(1) : null;
  const recipeSection = pathname.startsWith('/recipe/')
    ? new URLSearchParams(search).has('instance') ? '/menu'
      : state?.savedRecipeReturn === true ? '/saved' : state?.pantryRecipeReturn === true ? '/pantry' : '/recipes'
    : null;
  const shell = useRef<HTMLDivElement>(null);
  const nav = useRef<HTMLElement>(null);
  const fullscreen = pathname === '/plan/new' || pathname === '/plan/generating' || /^\/recipe\/[^/]+\/cook\/?$/.test(pathname);
  useEffect(() => {
    if (loading) return;
    const target = pantryTarget ? document.getElementById(pantryTarget) : null;
    if (target) target.focus();
    else shell.current?.querySelector<HTMLElement>('h1')?.focus();
  }, [pathname, pantryTarget, loading]);
  useEffect(() => {
    const element = nav.current;
    const host = shell.current;
    if (!element || !host) return;
    const measure = () => host.style.setProperty('--nav-height', `${element.getBoundingClientRect().height}px`);
    measure();
    const observer = new ResizeObserver(measure);
    observer.observe(element);
    return () => observer.disconnect();
  }, [fullscreen]);
  return <div className={`app-shell${fullscreen ? ' fullscreen' : ''}`} ref={shell}>
    <a className="skip-link" href="#main">К содержимому</a>
    {!fullscreen && <>
      {pathname !== '/' && <header className="app-header">
        <Link className="brand brand-link" to="/" translate="no">{brand}</Link>
        <div className="app-header-actions">
          <Link className="app-search-link" to="/search" aria-label="Поиск" aria-current={pathname === '/search' ? 'page' : undefined}>
            <NavIcon path="M21 21l-4.4-4.4M10.5 18a7.5 7.5 0 1 1 0-15 7.5 7.5 0 0 1 0 15z" />
          </Link>
          <Link className="new-menu" to="/plan/new"><span aria-hidden="true">+ </span>Новое меню</Link>
        </div>
      </header>}
      <nav className="app-nav" aria-label="Основные разделы" ref={nav}>
        {navItems.map(item => <NavLink key={item.to} to={item.to} end className={recipeSection === item.to ? 'nav-current-section' : undefined}><NavIcon path={item.path} /><span>{item.label}</span></NavLink>)}
        <NavLink to="/profile"><NavIcon path="M20 21v-2a7 7 0 0 0-14 0v2M12 3a4 4 0 1 0 0 8 4 4 0 0 0 0-8" /><span>Профиль</span></NavLink>
        <NavLink to="/recipes" className={recipeSection === '/recipes' ? 'nav-current-section' : undefined}><NavIcon path="M4 5h6a2 2 0 0 1 2 2v13a2 2 0 0 0-2-2H4zm16 0h-6a2 2 0 0 0-2 2v13a2 2 0 0 1 2-2h6z" /><span>Рецепты</span></NavLink>
        <NavLink to="/saved" className={recipeSection === '/saved' ? 'nav-current-section' : undefined}><NavIcon path="M6 4h12v17l-6-4-6 4z" /><span>Моё</span></NavLink>
      </nav>
    </>}
    <main id="main" tabIndex={-1}>
      {isAccountWorkspace() && <div className="workspace-notice">
        <p>Открыта рабочая копия аккаунта.</p>
        <Button aria-label="Вернуться к гостевым данным" onClick={() => switchWorkspace(null)}>К гостевым данным</Button>
      </div>}
      {children}
    </main>
  </div>;
}

const rootElement = document.getElementById('root');
if (rootElement) {
  const root = createRoot(rootElement);
  const selected = readWorkspaceSelection();
  const config = accountConfig;
  if (!selected || !config || selected.projectId !== config.options.projectId) {
    if (selected) clearWorkspaceSelection();
    root.render(<App />);
  } else {
    root.render(<div className="app-shell"><main><p className="notice" role="status">Проверяем доступ к копии…</p></main></div>);
    let opened = false;
    let stop: (() => void) | undefined;
    function openGuest() {
      stop?.();
      clearWorkspaceSelection();
      if (opened) window.location.replace('/');
      else root.render(<App />);
    }
    void import('../adapters/firebaseAccount').then(({ connectAccount }) => {
      stop = connectAccount(config).observe(account => {
        if (account?.uid !== selected.uid) { openGuest(); return; }
        if (opened) return;
        try {
          const workspace = readWorkspace(window.localStorage, selected);
          if (!workspace) { openGuest(); return; }
          setWorkspaceForPage(workspace);
          opened = true;
          root.render(<App />);
        } catch { openGuest(); }
      });
    }).catch(openGuest);
  }
}
