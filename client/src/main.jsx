import React, { useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import './styles.css';

const currency = new Intl.NumberFormat('en-IN', { style: 'currency', currency: 'INR' });
const count = new Intl.NumberFormat('en-IN');
const emptyFilters = { search: '', from: '', to: '', status: '', payment: '' };
const amount = value => currency.format(value ?? 0);

function App() {
  const [draft, setDraft] = useState(emptyFilters);
  const [filters, setFilters] = useState(emptyFilters);
  const [page, setPage] = useState(1);
  const [data, setData] = useState(null);
  const [error, setError] = useState('');
  const [loading, setLoading] = useState(true);
  const [refresh, setRefresh] = useState(0);
  useEffect(() => {
    const controller = new AbortController();
    const params = new URLSearchParams({ page: String(page), limit: '25' });
    Object.entries(filters).forEach(([key, value]) => { if (value) params.set(key, value); });
    setLoading(true); setError('');
    fetch('/api/sales?' + params, { signal: controller.signal })
      .then(async response => {
        const body = await response.json();
        if (!response.ok) throw new Error(body.error || 'Unable to load sales');
        return body;
      })
      .then(body => { if (!controller.signal.aborted) setData(body); })
      .catch(e => { if (!controller.signal.aborted) setError(e.message); })
      .finally(() => { if (!controller.signal.aborted) setLoading(false); });
    return () => controller.abort();
  }, [filters, page, refresh]);

  function update(e) { setDraft(previous => ({ ...previous, [e.target.name]: e.target.value })); }
  function apply(e) { e.preventDefault(); setPage(1); setFilters({ ...draft }); setRefresh(value => value + 1); }
  function reset() { setDraft(emptyFilters); setPage(1); setFilters(emptyFilters); setRefresh(value => value + 1); }
  const summary = data?.summary;
  const cards = [
    ['Transactions', summary ? count.format(summary.total) : '—'],
    ['Net sale', summary ? amount(summary.net_sale) : '—'],
    ['Tax amount', summary ? amount(summary.tax_amount) : '—'],
    ['Discount amount', summary ? amount(summary.discount_amount) : '—']
  ];
  return (
    <main className="shell">
      <header className="topbar">
        <div className="brand"><span className="mark" aria-hidden="true">S</span><span>Sales Ledger</span></div>
        <span className="local"><span aria-hidden="true" className="dot"/> Local SQLite</span>
      </header>
      <section className="heading">
        <div><h1>Sales overview</h1><p>Browse sales records imported from Petpooja.</p></div>
        <button className="secondary" onClick={() => setRefresh(value => value + 1)} disabled={loading}>Refresh view</button>
      </section>
      {error && <div role="alert" className="notice">{error}</div>}
      <div className="metrics" aria-busy={loading}>
        {cards.map(([label, value]) => <article className="metric" key={label}><span>{label}</span><strong>{value}</strong></article>)}
      </div>
      <section className="panel">
        <div className="panel-head"><h2>Transactions</h2><span>{loading ? 'Loading…' : summary ? count.format(summary.total) + ' records' : '—'}</span></div>
        <form className="filters" onSubmit={apply}>
          <label className="search">Receipt number<input name="search" placeholder="Search receipts" value={draft.search} onChange={update}/></label>
          <label>From<input name="from" type="date" value={draft.from} onChange={update}/></label>
          <label>To<input name="to" type="date" value={draft.to} onChange={update}/></label>
          <label>Status<select name="status" value={draft.status} onChange={update}><option value="">All statuses</option><option>SALE</option><option>RETURN</option></select></label>
          <label>Payment<input name="payment" placeholder="Any method" value={draft.payment} onChange={update}/></label>
          <div className="actions"><button type="submit">Apply</button><button type="button" className="secondary" onClick={reset}>Clear</button></div>
        </form>
        <div className="table-scroll" aria-busy={loading}>
          <table>
            <thead><tr>{['Receipt','Date / time','Invoice','Discount','Tax','Round off','Net sale','Payment','Order type','Status'].map(x => <th key={x}>{x}</th>)}</tr></thead>
            <tbody>
              {!loading && !error && data?.records.length === 0 && <tr><td colSpan="10" className="empty">No transactions match the current filters.</td></tr>}
              {data?.records.map(row => <tr key={row.id}>
                <td className="receipt">{row.receipt_number}</td><td>{row.sale_date}<small>{row.transaction_time}</small></td>
                <td>{amount(row.sale_amount)}</td><td>{amount(row.discount_amount)}</td><td>{amount(row.tax_amount)}</td><td>{amount(row.round_off)}</td><td className="net">{amount(row.net_sale)}</td>
                <td>{row.payment_mode}</td><td>{row.order_type}</td><td><span className={'status ' + (row.transaction_status === 'RETURN' ? 'return' : '')}>{row.transaction_status}</span></td>
              </tr>)}
            </tbody>
          </table>
        </div>
        <footer className="pagination"><span>{data && summary?.total > 0 ? 'Page ' + data.page + ' of ' + data.totalPages : 'No pages'}</span><div><button className="secondary" disabled={loading || page <= 1} onClick={() => setPage(value => value - 1)}>Previous</button><button className="secondary" disabled={loading || !data || page >= data.totalPages} onClick={() => setPage(value => value + 1)}>Next</button></div></footer>
      </section>
      <p className="footnote">Amounts reflect the API values as stored; returns retain the source sign. Use the command-line sync to import new sales.</p>
    </main>
  );
}
createRoot(document.getElementById('root')).render(<App />);
