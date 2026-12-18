import { collectionKey, serial, editionLabel } from '../editions';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { apiGetNFTs, apiMyGifts, type NFT } from '../api';
import { useAuth } from '../auth';
import EmptyState from '../EmptyState';
import { fmtDateTime, plural } from '../format';
import { Icon } from '../icons';
import type { PageId } from '../Shell';
import QrPicker from '../gifts/QrPicker';
import { GridSkeleton } from '../Skeleton';
import { OwnerChain, ownershipChain } from '../ownership';

const nftImage = (n: NFT) => n.imageUrl || n.image || '';
/** Short, human passport number: MK-XXXX-XXXX from the NFT id. */
export const passportNo = (id: string) => {
  const clean = id.replace(/[^a-z0-9]/gi, '').toUpperCase().padEnd(8, '0');
  return `MK-${clean.slice(0, 4)}-${clean.slice(-4)}`;
};
const onChain = (n: NFT) => (n.mintAddress?.startsWith('icp:') ? n.mintAddress.split(':')[2] : null);

/** NFT passports in the user's Marki wallet. */
export default function MyNftsPage({ onJumpTo, folder }: { folder?: string; onJumpTo: (p: PageId) => void }) {
  const { user } = useAuth();
  const [wallet, setNfts] = useState<NFT[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [open, setOpen] = useState<NFT | null>(null);
  const [reserved, setReserved] = useState<Set<string>>(new Set());

  const reload = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const [n, g] = await Promise.all([apiGetNFTs(), apiMyGifts().catch(() => null)]);
      setNfts(n);
      // NFTs already waiting in an active gift link can't go into another one.
      setReserved(new Set((g?.sent ?? []).filter(x => x.status === 'active').flatMap(x => x.remainingNftIds)));
    } catch (e: any) {
      setError(e?.message ?? 'Не вдалося завантажити паспорти');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => { reload(); }, [reload]);

  const nfts = folder ? wallet.filter(n => collectionKey(n) === folder)
    .sort((a,b) => (serial(a) ?? 0) - (serial(b) ?? 0)) : wallet;
  const withNfc = nfts.filter(n => n.nfcUid).length;

  if (open) {
    // The list reloads (e.g. the collection became a gift one): show the fresh record.
    const current = nfts.find(n => n.id === open.id) ?? open;
    // Same collection (batch) as the open passport: its copies can be shared together.
    const collection = nfts.filter(n => collectionKey(n) === collectionKey(current))
      .filter(n => !(n.editionNumber === 0 && n.editionCount));
    return <Passport nft={current} collection={collection} reserved={reserved} ownerName={user?.name ?? ''} ownerId={user?.uid ?? ''} onBack={() => { setOpen(null); reload(); }} onGifted={reload} />;
  }

  return (
    <div>
      <div className="page-head">
        <div>
          {folder && <button className="btn" onClick={() => onJumpTo('profile')}>← Колекції</button>}
          <h2>{folder ? nfts[0]?.batchName || nfts[0]?.title || 'Колекція' : 'Мої паспорти'}</h2>
          <p>
            {nfts.length > 0
              ? `${nfts.length} ${plural(nfts.length, 'товар', 'товари', 'товарів')} з цифровим паспортом${withNfc ? ` · ${withNfc} з NFC` : ''}`
              : 'Цифрові паспорти твоїх товарів — доказ, що вони справжні й належать тобі.'}
          </p>
        </div>
        <button className="btn" onClick={reload} title="Оновити"><Icon.Refresh /></button>
      </div>

      {error && <div className="error-banner">{error}</div>}

      {loading ? (
        <GridSkeleton count={12} />
      ) : nfts.length === 0 ? (
        <EmptyState
          icon="🪪"
          title="Поки немає жодного паспорта"
          text="Купи товар у каталозі — його цифровий паспорт зберігатиметься тут."
          action={<button className="btn btn-primary" onClick={() => onJumpTo('home')}>До маркету</button>}
        />
      ) : (
        <div className="product-grid">
          {nfts.map(n => (
            <button key={n.id} className="card product-card passport-tile" onClick={() => setOpen(n)}>
              {nftImage(n) ? <img src={nftImage(n)} alt={n.title} /> : <div className="pc-placeholder">🪪</div>}
              <span className="pt-seal" title="Оригінал">✓</span>
              <div className="pc-body">
                <div className="pc-title">{n.title} {editionLabel(n)}</div>
                <div className="muted" style={{ fontSize: 11, fontFamily: 'monospace' }}>{passportNo(n.id)}</div>
                <div className="pc-foot">
                  {n.nfcUid ? <span className="badge badge-success">NFC</span> : <span className="badge badge-muted">паспорт</span>}
                  {onChain(n) && <span className="badge badge-info">блокчейн</span>}
                </div>
              </div>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

export function Passport({ nft, collection, reserved, ownerName, ownerId, onBack, onGifted }: {
  nft: NFT; collection: NFT[]; reserved: Set<string>; ownerName: string; ownerId: string;
  onBack: () => void; onGifted: () => void;
}) {
  const free = collection.filter(n => !n.forSale && !reserved.has(n.id));
  const [tab, setTab] = useState<'passport' | 'share'>('passport');
  const token = onChain(nft);
  const chain = ownershipChain(nft, ownerName);

  const facts = useMemo(() => [
    ['Номер паспорта', passportNo(nft.id)],
    ['Власник', ownerName || 'Ти'],
    ['Випущено', fmtDateTime(nft.createdAt)],
    nft.category ? ['Категорія', nft.category] : null,
    nft.batchName ? ['Колекція', nft.batchName] : null,
    nft.giftCollection ? ['Тип', '🎁 Подарункова'] : null,
    nft.purchase ? ['Куплено', [nft.purchase.date.split('-').reverse().join('.'), nft.purchase.place].filter(Boolean).join(' · ')] : null,
    ...(nft.attributes ?? []).map(a => [a.trait_type, a.value]),
  ].filter(Boolean) as [string, string][], [nft, ownerName]);

  return (
    <div className="passport">
      <button className="btn" onClick={onBack} style={{ marginBottom: 14 }}>← Мої паспорти</button>

      {/* Certificate-style header: the proof a buyer or resale partner looks at first. */}
      <div className="passport-hero">
        {nftImage(nft) && <img src={nftImage(nft)} alt={nft.title} />}
        <div className="ph-body">
          <div className="ph-label">Цифровий паспорт товару</div>
          <h2>{nft.title}</h2>
          {nft.description && <p>{nft.description}</p>}
          <div className="ph-seals">
            <span className="chain-badge">✓ Оригінал</span>
            {nft.nfcUid && <span className="chain-badge info">📲 NFC-мітка</span>}
            {token && <span className="chain-badge info">⛓️ № {token}</span>}
          </div>
          <strong>{editionLabel(nft)}</strong>
          <div className="ph-no">{passportNo(nft.id)}</div>
        </div>
      </div>

      <div className="mode-tabs" role="tablist" style={{ marginTop: 16 }}>
        <button className={`mode-tab ${tab === 'passport' ? 'active' : ''}`} onClick={() => setTab('passport')}>Паспорт</button>
        <button className={`mode-tab ${tab === 'share' ? 'active' : ''}`} onClick={() => setTab('share')}>Поділитися</button>
      </div>

      {tab === 'passport' && (
        <div className="card">
          {facts.map(([k, v]) => (
            <div key={k} className="md-row"><span className="muted">{k}</span><span style={{ textAlign: 'right' }}>{v}</span></div>
          ))}
          {chain.length > 1 && (
            <div style={{ marginTop: 12 }}>
              <div className="muted" style={{ fontSize: 13, marginBottom: 6 }}>Ланцюжок власників</div>
              <OwnerChain owners={chain} />
            </div>
          )}
          <div className="notice notice-info" style={{ marginTop: 14, marginBottom: 0 }}>
            {nft.nfcUid
              ? 'Щоб довести оригінальність, приклади телефон до NFC-мітки на товарі або покажи QR з вкладки «Поділитися».'
              : 'Покажи QR з вкладки «Поділитися» — за ним будь-хто побачить цей паспорт.'}
          </div>
        </div>
      )}

      {tab === 'share' && <QrPicker nft={nft} copies={free} ownerId={ownerId} gift={!!nft.giftCollection} onChanged={onGifted} />}
    </div>
  );
}
