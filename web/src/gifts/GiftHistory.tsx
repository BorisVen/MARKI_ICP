import { useMemo, useRef, useState } from 'react';
import type { Gift, GiftRequest } from '../api';
import { fmtDateTime } from '../format';
import { Icon } from '../icons';
import './history.css';

const filters = ['Усі', 'Очікують', 'Отримано', 'Відмови й скасування'];
type Entry = {
  id: string; title: string; name: string; username?: string;
  time: string; start: string; kind: number; status: string; link?: boolean;
};

function history(requests: GiftRequest[], links: Gift[]) {
  const rows: Entry[] = requests.map(r => ({
    id: r.id, title: r.nftTitle, name: r.requesterName, username: r.requesterUsername,
    time: r.decidedAt || r.createdAt, start: r.createdAt,
    kind: r.status === 'pending' ? 1 : r.status === 'approved' ? 2 : 3,
    status: r.status === 'pending' ? 'Очікує рішення' : r.status === 'approved' ? 'NFT отримано' : 'Відхилено',
  }));
  for (const g of links) {
    const base = { title: g.title, start: g.createdAt, link: true };
    for (const c of g.claims) rows.push({
      ...base, id: g.id + ':' + c.nftId, name: c.name, username: c.username,
      time: c.claimedAt, kind: 2, status: 'NFT отримано',
    });
    if (g.status !== 'completed') {
      const active = g.status === 'active';
      rows.push({ ...base, id: g.id, name: 'Подарункове посилання',
        time: active ? g.createdAt : g.updatedAt, kind: active ? 1 : 3,
        status: active ? 'Не отримано · ' + g.remainingNftIds.length : 'Скасовано' });
    }
  }
  return rows.sort((a,b) => Date.parse(b.time) - Date.parse(a.time));
}

export default function GiftHistory({ requests, links, error, loading }: {
  requests: GiftRequest[]; links: Gift[]; error: boolean; loading: boolean;
}) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [filter, setFilter] = useState(0);
  const rows = useMemo(() => history(requests, links), [requests, links]);
  const shown = rows.filter(r => !filter || r.kind === filter);
  return <>
    <button className="btn gh-open" aria-haspopup="dialog" onClick={() => dialog.current?.showModal()}>
      <Icon.Gift size={21} /> Мої подарунки <Icon.ChevronRight />
    </button>
    <dialog ref={dialog} className="gh" aria-labelledby="gh-title"
      onClick={e => { if (e.target === e.currentTarget) dialog.current?.close(); }}>
      <section>
        <header><h2 id="gh-title">Мої подарунки</h2>
          <button className="btn" aria-label="Закрити" onClick={() => dialog.current?.close()}><Icon.Close /></button>
        </header>
        <div className="gh-tabs">{filters.map((label,i) =>
          <button key={label} aria-pressed={i === filter} onClick={() => setFilter(i)}>{label}</button>)}</div>
        <div className="gh-list" key={filter}>
          {error && <p role="alert">Частину історії не завантажено. Оновіть сповіщення.</p>}
          {loading ? <p>Завантаження…</p> : !shown.length && !error && <p>{filter ? 'У цій категорії поки немає подарунків.' : 'Тут з’являться запити й передані подарунки.'}</p>}
          {!loading && shown.map(r => <article key={r.id}>
            <strong>{r.name || 'Користувач Marki'}</strong> {r.username && <small>@{r.username}</small>}
            <div>{r.title}</div>
            <small>{r.link ? 'Посилання створено' : 'Запит'} · {fmtDateTime(r.start)}</small>
            <footer><b className={'gh-state-' + r.kind}>{r.status}</b>
              {r.kind !== 1 && <small>{fmtDateTime(r.time)}</small>}
            </footer>
          </article>)}
        </div>
      </section>
    </dialog>
  </>;
}
