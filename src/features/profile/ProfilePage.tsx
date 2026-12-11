import { useState, type FormEvent } from 'react';
import { Link } from 'react-router';
import { readBrowserProfile, writeBrowserProfile, type ProfileLoadResult } from '../../adapters/profile';
import { applyProfile, profileFromDraft, validateProfile } from '../../domain/profile';
import { createDraft, draftReducer, type DraftAction, type SettingsDraft } from '../../domain/settings';
import { Button, ConfirmDialog, Field } from '../../shared/ui';
import { ExclusionsStep } from '../wizard/ExclusionsStep';

function createProfileDraft(result: ProfileLoadResult) {
  const draft = createDraft();
  return result.status === 'loaded' ? applyProfile(draft, result.profile) : draft;
}

export function ProfilePage({ initial, onChangeProfile, accountAvailable = false }: {
  initial: ProfileLoadResult;
  onChangeProfile(result: ProfileLoadResult): void;
  accountAvailable?: boolean;
}) {
  const [stored, setStored] = useState(initial);
  const [draft, setDraft] = useState(() => createProfileDraft(initial));
  const [submitted, setSubmitted] = useState(false);
  const [status, setStatus] = useState<'idle' | 'saved' | 'error'>('idle');
  const [replaceTrigger, setReplaceTrigger] = useState<HTMLButtonElement | null>(null);
  const preferences = profileFromDraft(draft);
  const original = profileFromDraft(createProfileDraft(stored));
  const dirty = JSON.stringify(preferences) !== JSON.stringify(original);
  const errors = submitted ? validateProfile(preferences) : {};
  const identity = [
    { field: 'people', label: 'Количество человек', hint: 'От 1 до 10' },
    { field: 'budget', label: 'Бюджет на меню, ₽', hint: 'Целое число от 500' },
  ] as const;

  function change(action: DraftAction) {
    setStatus('idle');
    setDraft(current => draftReducer(current, action));
  }

  function persist() {
    setReplaceTrigger(null);
    if (!writeBrowserProfile(preferences)) { setStatus('error'); return; }
    const result = { status: 'loaded', profile: preferences } as const;
    setStored(result);
    setSubmitted(false);
    setStatus('saved');
    onChangeProfile(result);
  }

  function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    setSubmitted(true);
    const invalid = Object.keys(validateProfile(preferences))[0];
    if (invalid) {
      requestAnimationFrame(() => {
        const field = document.getElementById('profile-' + invalid) ?? document.getElementById(invalid);
        field?.focus({ preventScroll: true });
        field?.scrollIntoView({ block: 'center' });
      });
      return;
    }
    if (stored.status === 'corrupt') {
      setReplaceTrigger(document.querySelector<HTMLButtonElement>('#profile-save'));
      return;
    }
    persist();
  }

  return <section className="profile-page mx-auto grid max-w-[720px] gap-4">
    <Link className="back profile-back" to="/saved"><span aria-hidden="true">←</span> К разделу «Моё»</Link>
    <div className="profile-intro grid gap-2">
      <h1 id="profile-title" tabIndex={-1}>Профиль</h1>
      <p className="hint">Настройки для новых меню сохраняются в этом браузере.</p>
      {accountAvailable && <Link className="primary action-link justify-self-start sm:max-w-xs" to="/account">Вход и аккаунт</Link>}
    </div>
    {stored.status === 'corrupt' && <p className="notice" role="alert">Сохранённый профиль не читается. Можно заново заполнить настройки и сохранить их.</p>}
    {stored.status === 'error' && <div className="notice">
      <p role="alert">Не удалось прочитать профиль на этом устройстве.</p>
      <Button onClick={() => {
        const result = readBrowserProfile();
        setStored(result);
        onChangeProfile(result);
        setDraft(createProfileDraft(result));
        setSubmitted(false);
      }}>Повторить чтение</Button>
    </div>}
    {stored.status !== 'error' && <form className="profile-form grid gap-4 min-w-0" data-pinned={dirty || status !== 'idle' || undefined} onSubmit={save} noValidate>
      <div className="card profile-defaults grid gap-3 min-w-0">
        <h2>Параметры меню</h2>
        {identity.map(({ field, label, hint }) => {
          const id = 'profile-' + field;
          return <Field key={field} id={id} label={label} hint={hint} error={errors[field]}>
            <input id={id} name={field} autoComplete="off" inputMode="numeric" value={draft[field]} onChange={event => change({ type: 'set', field, value: event.target.value })}
              aria-invalid={Boolean(errors[field])} aria-describedby={id + '-hint' + (errors[field] ? ' ' + id + '-error' : '')} />
          </Field>;
        })}
        <Field id="profile-cooking-time" label="Время приготовления">
          <select id="profile-cooking-time" name="cookingTime" className="w-full px-3" value={draft.cookingTime}
            onChange={event => change({ type: 'cookingTime', value: event.target.value as SettingsDraft['cookingTime'] })}>
            <option value="15">До 15 минут</option><option value="30">До 30 минут</option>
            <option value="60">До 60 минут</option><option value="any">Любое</option>
          </select>
        </Field>
      </div>
      <div className="profile-preferences">
        <ExclusionsStep draft={draft} onChange={change} errors={errors} compact />
      </div>
      <div className="profile-actions">
        {status === 'error' && <p className="profile-feedback field-error" role="alert">Не удалось сохранить профиль. Попробуйте ещё раз.</p>}
        {status === 'saved' && <p className="profile-feedback profile-success" role="status">Профиль сохранён</p>}
        <Button id="profile-save" type="submit" variant="primary" disabled={!dirty && stored.status !== 'corrupt'}>Сохранить профиль</Button>
      </div>
    </form>}
    {replaceTrigger && <ConfirmDialog returnFocus={replaceTrigger} title="Заменить сохранённый профиль?"
      description="В этом браузере будут сохранены введённые настройки профиля."
      cancelLabel="Отмена" confirmLabel="Заменить профиль" onCancel={() => setReplaceTrigger(null)} onConfirm={persist} />}
  </section>;
}
