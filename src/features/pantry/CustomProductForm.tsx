import { useId, useLayoutEffect, useRef, useState } from 'react';
import { customNutritionKeys, customProductNameLimit, nutritionFields, validateCustomProductInput, type CustomProduct, type CustomProductInput } from '../../domain/customProducts';
import { Button, Field } from '../../shared/ui';

type Weight = Pick<CustomProductInput, 'quantity' | 'unit'>;

export function CustomProductForm({ name, disabled, onSave, onCancel }: {
  name: string;
  disabled?: boolean;
  onSave(product: CustomProduct, weight: Weight): Promise<boolean> | boolean;
  onCancel(): void;
}) {
  const [input, setInput] = useState<CustomProductInput>({ name: name.slice(0, customProductNameLimit),
    quantity: '', unit: 'g', calories: '', protein: '', fat: '', carbohydrates: '' });
  const [errors, setErrors] = useState<ReturnType<typeof validateCustomProductInput>['errors']>({});
  const [saveError, setSaveError] = useState(false);
  const [pending, setPending] = useState(false);
  const locked = useRef(false);
  const productId = useRef<string>(null);
  const id = useId();
  const inactive = disabled || pending;
  useLayoutEffect(() => { document.getElementById(`${id}-name`)?.focus(); }, [id]);

  async function submit() {
    if (disabled || locked.current) return;
    const checked = validateCustomProductInput(input);
    setErrors(checked.errors);
    setSaveError(false);
    const firstError = Object.keys(checked.errors)[0];
    if (firstError) {
      requestAnimationFrame(() => document.getElementById(`${id}-${firstError}`)?.focus());
      return;
    }
    locked.current = true;
    setPending(true);
    try {
      productId.current ??= 'custom-' + Array.from(crypto.getRandomValues(new Uint8Array(16)),
        value => value.toString(16).padStart(2, '0')).join('');
      const saved = await onSave({ id: productId.current, name: checked.name, per100g: checked.per100g },
        { quantity: input.quantity.trim(), unit: input.unit });
      setSaveError(!saved);
    } catch {
      setSaveError(true);
    } finally {
      locked.current = false;
      setPending(false);
    }
  }

  function field(key: Exclude<keyof CustomProductInput, 'unit'>, label: string) {
    const fieldId = `${id}-${key}`;
    return <Field key={key} id={fieldId} label={label} error={errors[key]}>
      <input id={fieldId} name={key} type="text" className={key === 'name' ? '!text-left' : undefined}
        inputMode={key === 'name' ? 'text' : 'decimal'} disabled={inactive}
        autoComplete="off" maxLength={key === 'name' ? customProductNameLimit : undefined}
        aria-required="true" aria-invalid={!!errors[key]} aria-describedby={errors[key] ? `${fieldId}-error` : undefined}
        value={input[key]} onChange={event => {
          setInput(previous => ({ ...previous, [key]: event.target.value }));
          if (errors[key]) setErrors(previous => ({ ...previous, [key]: undefined }));
        }} />
    </Field>;
  }

  return <form className="card grid gap-4 min-w-0" aria-labelledby={`${id}-title`} aria-busy={pending}
    onSubmit={event => { event.preventDefault(); void submit(); }}
    onKeyDown={event => { if (event.key === 'Escape' && !pending && !event.nativeEvent.isComposing) { event.preventDefault(); onCancel(); } }}>
    <h2 id={`${id}-title`} className="!m-0">Свой продукт</h2>
    {field('name', 'Название')}
    <div className="grid gap-4 grid-cols-2">
      {field('quantity', 'Вес')}
      <Field id={`${id}-unit`} label="Единица веса">
        <select id={`${id}-unit`} name="unit" className="w-full" disabled={inactive} value={input.unit}
          onChange={event => setInput(previous => ({ ...previous, unit: event.target.value === 'kg' ? 'kg' : 'g' }))}>
          <option value="g">г</option>
          <option value="kg">кг</option>
        </select>
      </Field>
    </div>
    <fieldset className="m-0 p-0 border-0 min-w-0 grid gap-4 grid-cols-2">
      <legend className="mb-2">КБЖУ на 100 г</legend>
      {customNutritionKeys.map(key => field(key, nutritionFields[key]))}
    </fieldset>
    {saveError && <p role="alert" className="field-error">Не удалось сохранить продукт. Поля можно исправить и повторить сохранение.</p>}
    <div className="flex flex-wrap gap-2">
      <Button type="submit" variant="primary" className="!w-auto" disabled={inactive}>{pending ? 'Сохраняем…' : 'Сохранить продукт'}</Button>
      <Button disabled={pending} onClick={onCancel}>Отмена</Button>
    </div>
  </form>;
}

export function CustomProductNutrition({ product }: { product: CustomProduct }) {
  const { calories, protein, fat, carbohydrates } = product.per100g;
  const ru = (value: string) => value.replace('.', ',');
  return <p className="hint [overflow-wrap:anywhere]">Данные пользователя на 100 г · {ru(calories)} ккал · Б {ru(protein)} г · Ж {ru(fat)} г · У {ru(carbohydrates)} г</p>;
}
