import { useEffect, useId, useMemo, useRef, useState } from 'react';
import { Button, useModalFocus } from '../../shared/ui';
import { ShoppingPng } from './ShoppingPngPreview';
import { createShoppingPdf, defaultPdfOptions, departmentIcon, shoppingPdfModel, type PdfOptions } from './shoppingPdf';

const labels: Record<keyof PdfOptions, string> = {
  grouped: 'Группировать по отделам',
  prices: 'Показывать цены',
  quantities: 'Показывать количество',
  blankChecks: 'Пустые чекбоксы для печати',
};

export function ShoppingPdf({ list, brand, trigger, onClose }: {
  list: Parameters<typeof shoppingPdfModel>[0];
  brand: string;
  trigger: HTMLElement | null;
  onClose(): void;
}) {
  const id = useId();
  const overlay = useRef<HTMLDivElement>(null);
  const close = useRef<HTMLButtonElement>(null);
  const pending = useRef(false);
  const [format, setFormat] = useState<'pdf' | 'png'>('pdf');
  const [options, setOptions] = useState(defaultPdfOptions);
  const [status, setStatus] = useState<'idle' | 'pending' | 'downloaded' | 'error'>('idle');
  useModalFocus(overlay, close, onClose, trigger, 'shopping-export');
  useEffect(() => () => {
    if (!trigger) (document.getElementById('shopping-export') ?? document.getElementById('shopping-title'))?.focus();
  }, [trigger]);
  const model = shoppingPdfModel(list, options, brand);
  const pngModel = useMemo(() => shoppingPdfModel(list, {
    ...defaultPdfOptions, prices: false,
  }, brand), [list, brand]);

  async function download() {
    if (pending.current || !list.rows.length) return;
    pending.current = true;
    setStatus('pending');
    try {
      const blob = await createShoppingPdf(model);
      const url = URL.createObjectURL(blob);
      try {
        const link = document.createElement('a');
        link.href = url;
        link.download = model.filename;
        document.body.append(link);
        try { link.click(); } finally { link.remove(); }
      } finally {
        window.setTimeout(() => URL.revokeObjectURL(url), 60_000);
      }
      setStatus('downloaded');
    } catch {
      setStatus('error');
    } finally {
      pending.current = false;
    }
  }

  return <div className="dialog-overlay" ref={overlay}>
    <section role="dialog" aria-modal="true" aria-labelledby={`${id}-title`}
      className="confirm-dialog pdf-dialog">
      <header className="pdf-dialog-header">
        <div className="pdf-dialog-title">
          <h2 id={`${id}-title`}>Экспорт списка</h2>
          <button type="button" className="secondary" ref={close} onClick={onClose}>Закрыть</button>
        </div>
        <div role="group" aria-label="Формат экспорта" className="export-formats">
          <Button aria-pressed={format === 'pdf'} onClick={() => setFormat('pdf')}>PDF</Button>
          <Button aria-pressed={format === 'png'} disabled={!list.rows.length} onClick={() => setFormat('png')}>PNG</Button>
        </div>
      </header>
      {format === 'png' ? <ShoppingPng model={pngModel} /> : <>
      <fieldset className="pdf-options">
        <legend>Опции PDF</legend>
        {(Object.keys(labels) as (keyof PdfOptions)[]).map(key => <label key={key} className="flex items-center gap-2 min-h-[44px]">
          <input type="checkbox" className="!w-5 !min-h-0 h-5 shrink-0" checked={options[key]}
            onChange={event => {
              setStatus('idle');
              setOptions({ ...options, [key]: event.target.checked });
            }} disabled={status === 'pending'} />
          {labels[key]}
        </label>)}
      </fieldset>
      <section aria-label="Предпросмотр" tabIndex={0} className="pdf-preview">
        <p className="pdf-preview-label">Предпросмотр</p>
        <div className="pdf-preview-heading">
          <p className="font-semibold">{model.brand}</p>
          <h3>{model.title}</h3>
          <p>{model.date}</p>
          {model.total && <p>{model.total}</p>}
          {model.partial && <p className="hint">Сумма неполная: у некоторых товаров нет оценки.</p>}
        </div>
        {!list.rows.length && <p>В списке пока нет товаров.</p>}
        {model.groups.map(group => <div key={group.category ?? 'all'}>
          {group.category && <h4 className="font-semibold">
            <svg width="18" height="18" viewBox="-1 -1 7 7" fill="none" stroke="currentColor" strokeWidth="0.35"
              className="mr-2 inline-block align-text-bottom" aria-hidden="true">
              <polyline points={departmentIcon[group.category].map(point => point.join(',')).join(' ')} />
            </svg>
            {group.category}
          </h4>}
          <ul className="pdf-preview-list">
            {group.rows.map(row => <li key={row.id} className="flex items-start gap-2 py-1">
              <span className="shrink-0" role="img" aria-label={row.checked ? 'Куплено' : 'Пустой чекбокс'}>{row.checked ? '☑' : '☐'}</span>
              <span>{[row.name, row.quantity, row.price].filter(value => value !== null).join(' · ')}</span>
            </li>)}
          </ul>
        </div>)}
      </section>
      <div className="pdf-dialog-footer">
        {status === 'pending' && <p role="status">Создаём PDF…</p>}
        {status === 'downloaded' && <p role="status">PDF готов к загрузке</p>}
        {status === 'error' && <p role="alert">Не удалось создать файл. Повторите попытку.</p>}
        <Button variant="primary" aria-disabled={status === 'pending'} disabled={!list.rows.length} onClick={() => void download()}>
          {status === 'error' ? 'Повторить' : 'Скачать PDF'}
        </Button>
      </div>
      </>}
    </section>
  </div>;
}
