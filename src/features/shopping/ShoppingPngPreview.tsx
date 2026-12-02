import { useEffect, useRef, useState } from 'react';
import { Button } from '../../shared/ui';
import { createShoppingPng } from './shoppingPng';
import type { ShoppingPdfModel } from './shoppingPdf';

type Preview = Awaited<ReturnType<typeof createShoppingPng>> & { url: string };

export function ShoppingPng({ model }: { model: ShoppingPdfModel }) {
  const [result, setResult] = useState<{ model: ShoppingPdfModel; preview?: Preview }>();
  const [attempt, setAttempt] = useState(0);
  const preview = result?.model === model ? result.preview : undefined;
  const failed = result?.model === model && !preview;
  const [shareFailed, setShareFailed] = useState(false);
  const sharing = useRef(false);

  useEffect(() => {
    let cancelled = false;
    let url: string | undefined;
    void createShoppingPng(model).then(result => {
      if (cancelled) return;
      url = URL.createObjectURL(result.file);
      setResult({ model, preview: { ...result, url } });
    }).catch(() => {
      if (!cancelled) setResult({ model });
    });
    return () => {
      cancelled = true;
      if (url) URL.revokeObjectURL(url);
    };
  }, [model, attempt]);

  const shareData = preview ? { files: [preview.file] } : undefined;
  const canShare = shareData && typeof navigator.share === 'function' && navigator.canShare?.(shareData);

  async function share() {
    if (!shareData || sharing.current) return;
    sharing.current = true;
    setShareFailed(false);
    try {
      await navigator.share(shareData);
    } catch (error) {
      if (!(error instanceof DOMException && error.name === 'AbortError')) setShareFailed(true);
    } finally {
      sharing.current = false;
    }
  }

  return <>
    <section aria-label="Предпросмотр" tabIndex={0} className="pdf-preview">
      {preview && <figure className="m-0">
        <img src={preview.url} width={1080} height={1920} alt="Предпросмотр списка покупок в PNG"
          className="mx-auto block h-auto w-full max-w-[360px] rounded-lg" />
        <ul className="sr-only">
          {preview.visibleRows.map((row, index) => <li key={index}>
            {row.name}{row.quantity && ` · ${row.quantity}`}{row.checked && ' · Куплено'}
          </li>)}
        </ul>
        {preview.remaining > 0 && <figcaption className="pt-2">И ещё {preview.remaining} товаров</figcaption>}
      </figure>}
      {!preview && !failed && <p role="status">Готовим PNG…</p>}
      {failed && <p role="alert">Не удалось создать изображение. Повторите попытку.</p>}
    </section>
    <div className="pdf-dialog-footer">
      {shareFailed && <p role="alert">Не удалось отправить изображение. Вы можете скачать его.</p>}
      <div className="flex flex-wrap gap-2">
        {failed && <Button variant="primary" onClick={() => {
          setResult(undefined);
          setAttempt(value => value + 1);
        }}>Повторить</Button>}
        {preview && <a className="primary action-link" href={preview.url} download={preview.file.name}>Скачать PNG</a>}
        {canShare && <Button onClick={() => void share()}>Поделиться PNG</Button>}
      </div>
    </div>
  </>;
}
