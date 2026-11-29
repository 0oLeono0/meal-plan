import { useRef, useState } from 'react';
import { Button } from '../../shared/ui';
import { copyShoppingText, shareShoppingText } from './shareShoppingList';

type ShareStatus = Awaited<ReturnType<typeof shareShoppingText>>;

export function ShoppingShare({ text }: { text: string }) {
  const pending = useRef(false);
  const [busy, setBusy] = useState(false);
  const [result, setResult] = useState<{ text: string; status: ShareStatus; action: 'share' | 'copy' } | null>(null);
  const current = result?.text === text ? result : null;

  async function transfer(action: 'share' | 'copy') {
    if (pending.current) return;
    pending.current = true;
    setBusy(true);
    try {
      const status = await (action === 'share' ? shareShoppingText(text, navigator) : copyShoppingText(text, navigator));
      setResult({ text, status, action });
    } finally {
      pending.current = false;
      setBusy(false);
    }
  }

  return <div className="grid gap-2 min-w-0">
    <div className="flex flex-wrap gap-2">
      <Button aria-disabled={busy} onClick={() => void transfer('share')}>Поделиться</Button>
      {(current?.status === 'unavailable' || current?.status === 'cancelled') && <Button aria-disabled={busy} onClick={() => void transfer('copy')}>Скопировать список</Button>}
    </div>
    {current?.status === 'shared' && <p role="status">Список передан</p>}
    {current?.status === 'copied' && <p role="status">Список скопирован</p>}
    {current?.status === 'unavailable' && <div className="notice">
      <p role="alert">{current.action === 'share' ? 'Не удалось передать список. Скопируйте текст вручную или повторите через кнопку.' : 'Не удалось скопировать автоматически. Выделите и скопируйте текст.'}</p>
      <label htmlFor="shopping-share-text">Текст списка покупок</label>
      <textarea id="shopping-share-text" className="w-full" rows={6} value={text} readOnly />
    </div>}
  </div>;
}
