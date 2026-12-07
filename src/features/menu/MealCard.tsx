import { Link } from 'react-router';
import type { ReactNode } from 'react';
import type { InstanceProjection } from '../../domain/planProjection';
import type { MenuView } from '../../domain/menuView';
import { formatDateOnly } from '../../domain/presentation';
import { presentMealCard } from '../../domain/menuView';
import { adjacentPortionMultipliers, type MealPortionMultiplier } from '../../domain/mealEdits';
import { RecipeImage } from '../../shared/RecipeImage';
import { Button } from '../../shared/ui';

export const mealSlotNames = { breakfast: 'Завтрак', lunch: 'Обед', dinner: 'Ужин', snack: 'Перекус' } as const;
export function MealCard({ row, catalogVersion, variantId, view, priority, actions, showPantry, people, editingDisabled, onChangePortions, portionError, onOpen }: {
  row: InstanceProjection; catalogVersion: string; variantId: string; view: MenuView; priority: boolean; actions?: ReactNode; showPantry?: boolean; onOpen(): void;
  people: number; editingDisabled: boolean; onChangePortions?(multiplier: MealPortionMultiplier): void;
  portionError?: ReactNode;
}) {
  const { instance } = row, recipe = instance.recipeSnapshot;
  const { nutrition, price, servings, usesPantry } = presentMealCard(row);
  const label = `${recipe.name} · ${formatDateOnly(instance.date)} · ${mealSlotNames[instance.slot]}`;
  const { decrease, increase } = adjacentPortionMultipliers(people, instance.selectedServings);
  const href = `/recipe/${encodeURIComponent(instance.recipeId)}?${new URLSearchParams({ variant: variantId, instance: instance.id, view: view.mode, day: view.day ?? instance.date })}`;
  return <article className="meal-card" data-instance-id={instance.id} data-slot={instance.slot}>
    <Link className="meal-card-link" to={href} aria-label={label} onClick={event => {
      if (event.button === 0 && !event.ctrlKey && !event.metaKey && !event.shiftKey && !event.altKey) onOpen();
    }}>
      <RecipeImage catalogVersion={catalogVersion} recipeId={instance.recipeId} name={recipe.name} priority={priority} decorative />
      <div className="meal-card-content"><h3 className={`meal-slot meal-slot-${instance.slot}`}>{mealSlotNames[instance.slot]}</h3>
        <p className="meal-card-name">{recipe.name}</p>
        <div className="meal-card-meta">
          <p>{recipe.cookingMinutes} мин · {nutrition.calories} ккал</p>
          <p>≈ {price} за порцию</p>
          {!onChangePortions && <p>Порций для семьи: {servings}</p>}
        </div>
      </div>
    </Link>
    <div className="meal-card-controls">
      {onChangePortions && <div className="meal-portions" role="group" aria-label={`Порции для семьи · ${label}`}>
        <Button aria-label="Уменьшить число порций" aria-disabled={editingDisabled || !decrease}
          onClick={() => { if (!editingDisabled && decrease) onChangePortions(decrease); }}>−</Button>
        <span className="meal-portions-count" aria-live="polite" aria-atomic="true"><span className="meal-portions-label">Порций для семьи: </span><strong>{servings}</strong></span>
        <Button aria-label="Увеличить число порций" aria-disabled={editingDisabled || !increase}
          onClick={() => { if (!editingDisabled && increase) onChangePortions(increase); }}>+</Button>
      </div>}
      {actions}
    </div>
    {portionError}
    {showPantry !== false && usesPantry && <p className="stock-badge">Использует запасы</p>}
    <p className="hint meal-nutrition">На порцию: <span className="sr-only">{nutrition.calories} ккал · </span>Б {nutrition.protein} г · Ж {nutrition.fat} г · У {nutrition.carbohydrates} г<span className="sr-only"> · ≈ {price}</span></p>
  </article>;
}
