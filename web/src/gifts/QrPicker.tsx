import { useEffect, useMemo, useState } from 'react';
import { editionLabel, serial } from '../editions';
import QRCode from 'qrcode';
import { apiSetGiftCollection, type NFT } from '../api';
import { Icon } from '../icons';
import { shareFilesNative } from '../native/share';
import { publicUrl } from '../publicUrl';
import { renderQrSheets } from './qrSheet';

const PREVIEW = 12;
const urlOf = (n: NFT, ownerId: string) => publicUrl(`?nft=${encodeURIComponent(n.id)}&owner=${encodeURIComponent(ownerId)}`);

/**
 * «Поділитися»: choose copies of the collection, see their QR codes, send them to
 * a person or a group. Each QR opens that copy's passport; in a gift collection
 * whoever scans it can ask for the gift.
 */
export default function QrPicker({ nft, copies, ownerId, gift, onChanged }: {
  nft: NFT;
  /** Copies free to share (not waiting in a gift link). */
  copies: NFT[];
  ownerId: string;
  gift: boolean;
  onChanged: () => void;
}) {
  const number = (n: NFT, i: number) => serial(n) ?? i + 1;
  const list = useMemo(() => copies.map((n, i) => ({ n, no: number(n, i) })).sort((a, b) => a.no - b.no), [copies]);
  const [picked, setPicked] = useState<Set<string>>(() => new Set(copies.some(c => c.id === nft.id) ? [nft.id] : copies.slice(0, 1).map(c => c.id)));
  const [qrs, setQrs] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);

  const chosen = list.filter(x => picked.has(x.n.id));
  const shownIds = chosen.slice(0, PREVIEW).map(x => x.n.id).join();
  useEffect(() => {
    for (const { n } of chosen.slice(0, PREVIEW)) {
      if (qrs[n.id]) continue;
      QRCode.toDataURL(urlOf(n, ownerId), { width: 220, margin: 2, color: { dark: '#0b0f14', light: '#ffffff' } })
        .then(src => setQrs(q => ({ ...q, [n.id]: src })))
        .catch(() => {});
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shownIds, ownerId]);

  const [multiple, setMultiple] = useState(false);
  const toggle = (id: string) => setPicked(p => {
    if (!multiple) return new Set([id]);
    const next = new Set(p);
    if (next.has(id)) next.delete(id); else next.add(id);
    return next;
  });
  const pickFirst = (count: number) => setPicked(new Set(list.slice(0, count).map(x => x.n.id)));

  const share = async () => {
    setBusy(true);
    setNote(null);
    setError(null);
    try {
      const title = nft.batchName || nft.title;
      const sheets = await renderQrSheets(chosen.map(x => ({ url: urlOf(x.n, ownerId), label: editionLabel(x.n) || `№ ${x.no}` })), title,
        gift ? 'Відскануй QR і запроси подарунок у Marki' : 'Відскануй QR і перевір цифровий паспорт у Marki');
      const files = sheets.map((blob, i) => ({ name: `marki-qr-${i + 1}.png`, blob }));
      const single = chosen.length === 1 ? ` ${urlOf(chosen[0].n, ownerId)}` : '';
      const text = (gift ? `🎁 «${title}»: кожен сканує свій QR і запитує подарунок у Marki.` : `Цифровий паспорт «${title}» у Marki.`) + single;
      if (await shareFilesNative(files, title, text)) return;
      const web = files.map(f => new File([f.blob], f.name, { type: 'image/png' }));
      if (navigator.canShare?.({ files: web })) {
        try { await navigator.share({ title, text, files: web }); } catch { /* cancelled */ }
        return;
      }
      for (const f of files) {
        const a = document.createElement('a');
        a.href = URL.createObjectURL(f.blob);
        a.download = f.name;
        a.click();
        setTimeout(() => URL.revokeObjectURL(a.href), 5000);
      }
      setNote(files.length === 1 ? 'Зображення з QR завантажено — надішліть його кому потрібно.' : `Завантажено ${files.length} зображень із QR — надішліть їх кому потрібно.`);
    } catch (e: any) {
      setError(e?.message ?? 'Не вдалося поділитися');
    } finally {
      setBusy(false);
    }
  };

  const makeGift = async () => {
    setBusy(true);
    setError(null);
    try {
      await apiSetGiftCollection(copies.map(c => c.id), true);
      onChanged();
    } catch (e: any) {
      setError(e?.message ?? 'Не вдалося');
    } finally {
      setBusy(false);
    }
  };

  if (list.length === 0) return <div className="card muted">Немає вільних примірників. Перевірте активні посилання й оголошення про продаж.</div>;

  return (
    <div className="card qr-picker">
      <h3>{gift ? 'QR для подарунків' : 'Поділитися QR'}</h3>
      <p className="sub" style={{ fontSize: 13 }}>
        {gift
          ? 'Оберіть копії й надішліть QR людині або в групу. Кожен сканує свій код і запитує подарунок, а ви видаєте його в «Подарунках».'
          : 'Покажіть або надішліть QR — за ним будь-хто побачить цифровий паспорт.'}
      </p>

      {list.length > 1 && (
        <>
          <div className="qp-mode" role="group" aria-label="Кількість QR-кодів">
            <button type="button" aria-pressed={!multiple} onClick={() => {
              setMultiple(false);
              setPicked(new Set([chosen[0]?.n.id ?? list[0].n.id]));
            }}>
              <Icon.QrCode size={17} /> Один
            </button>
            <button type="button" aria-pressed={multiple} onClick={() => setMultiple(true)}>
              <Icon.Grid size={17} /> Кілька
              {multiple && <span aria-live="polite" aria-label={`Вибрано: ${chosen.length}`}>{chosen.length}</span>}
            </button>
          </div>
          {multiple && <div className="qp-quick">
            {[5, 10, 25].filter(c => c < list.length).map(c => <button key={c} className="chip" onClick={() => pickFirst(c)}>{c} шт</button>)}
            <button className="chip" onClick={() => pickFirst(list.length)}>Усі {list.length}</button>
            {picked.size > 0 && <button className="chip" onClick={() => setPicked(new Set())}>Скинути</button>}
          </div>}
          <div className="qp-grid">
            {list.map(({ n, no }) => (
              <button key={n.id} className={`qp-no ${picked.has(n.id) ? 'on' : ''}`} aria-pressed={picked.has(n.id)} onClick={() => toggle(n.id)}>{no}</button>
            ))}
          </div>
        </>
      )}

      {chosen.length > 0 && (
        <div className="qp-preview">
          {chosen.slice(0, PREVIEW).map(({ n, no }) => (
            <figure key={n.id}>
              {qrs[n.id] ? <img src={qrs[n.id]} alt={`QR № ${no}`} /> : <div className="qp-blank" />}
              <figcaption>{editionLabel(n) || `№ ${no}`}</figcaption>
            </figure>
          ))}
          {chosen.length > PREVIEW && <div className="qp-rest">+{chosen.length - PREVIEW}</div>}
        </div>
      )}

      <button className="btn btn-primary btn-block" disabled={busy || chosen.length === 0} onClick={share}>
        <Icon.Upload /> {busy ? 'Готуємо…' : chosen.length > 1 ? `Поділитися · ${chosen.length} QR` : 'Поділитися QR'}
      </button>
      {note && <div className="success-banner" style={{ marginTop: 10 }}>{note}</div>}
      {error && <div className="error-banner" style={{ marginTop: 10 }}>{error}</div>}

      {!gift && (
        <button className="btn btn-block link-btn" disabled={busy} onClick={makeGift}>🎁 Зробити колекцію подарунковою</button>
      )}
    </div>
  );
}
