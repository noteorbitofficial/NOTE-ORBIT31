import React, { useMemo } from 'react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { ArrowRight } from 'lucide-react';
import { useNoteOrbit } from '../../context/NoteOrbitContext';
import { formatInr } from '../../services/paymentAdapter';

const MONTH_LABELS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];

export const AdminDashboardHome: React.FC = () => {
  const { ebooks, orders, customers, gateways, setAdminSection } = useNoteOrbit();

  const verifiedOrders = useMemo(
    () => orders.filter((o) => o.paymentStatus === 'verified'),
    [orders]
  );

  const verifiedRevenue = useMemo(
    () => verifiedOrders.reduce((sum, o) => sum + o.totalInr, 0),
    [verifiedOrders]
  );

  const monthlyRevenueData = useMemo(() => {
    const buckets = new Map<string, { label: string; revenue: number; orderKey: string }>();
    for (const order of verifiedOrders) {
      const dateStr = order.createdAt?.slice(0, 7); // YYYY-MM
      if (!dateStr || !/^\d{4}-\d{2}$/.test(dateStr)) continue;
      const monthIdx = Number(dateStr.slice(5, 7)) - 1;
      const label = `${MONTH_LABELS[monthIdx] ?? dateStr.slice(5, 7)} ${dateStr.slice(2, 4)}`;
      const existing = buckets.get(dateStr) ?? { label, revenue: 0, orderKey: dateStr };
      existing.revenue += order.totalInr;
      buckets.set(dateStr, existing);
    }
    const sorted = Array.from(buckets.values()).sort((a, b) => a.orderKey.localeCompare(b.orderKey));
    if (sorted.length > 0) {
      return sorted.slice(-6).map((b) => ({ month: b.label, revenue: b.revenue }));
    }
    const now = new Date();
    return [{ month: `${MONTH_LABELS[now.getMonth()]} ${String(now.getFullYear()).slice(2)}`, revenue: 0 }];
  }, [verifiedOrders]);

  const pendingOrders = orders.filter((o) => o.paymentStatus === 'pending_verification').length;
  const publishedCount = ebooks.filter((b) => b.status === 'published').length;
  const activeGateways = gateways.filter((g) => g.enabled).length;

  const popularBooks = [...ebooks]
    .sort((a, b) => b.salesCount - a.salesCount)
    .slice(0, 4);

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-end">
        <div>
          <h1 className="text-2xl font-extrabold tracking-tight text-[#1C172B]">
            Marketplace Overview
          </h1>
          <p className="text-sm text-[#554E63]">
            Live metrics aggregated directly from your database records.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setAdminSection('gateways')}
          className="inline-flex items-center gap-1.5 rounded-lg bg-[#5D4B8A] px-4 py-2 text-xs font-semibold text-white hover:bg-[#4E3D7A]"
        >
          <span>Manage Payment Gateways ({activeGateways} Active)</span>
          <ArrowRight className="h-3.5 w-3.5" />
        </button>
      </div>

      {/* 4 KPI Strip */}
      <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-5">
          <p className="text-xs font-semibold text-[#787085]">Verified Revenue</p>
          <p className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-[#1C172B]">
            {formatInr(verifiedRevenue)}
          </p>
          <p className="mt-1 text-xs font-medium text-[#1FAA7F]">
            {verifiedOrders.length} verified order{verifiedOrders.length === 1 ? '' : 's'}
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-5">
          <p className="text-xs font-semibold text-[#787085]">Total Orders</p>
          <p className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-[#1C172B]">
            {orders.length}
          </p>
          <p className="mt-1 text-xs font-medium text-amber-700">
            {pendingOrders} pending verification
          </p>
        </div>
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-5">
          <p className="text-xs font-semibold text-[#787085]">Customers</p>
          <p className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-[#1C172B]">
            {customers.length}
          </p>
          <p className="mt-1 text-xs text-[#554E63]">Active reader accounts</p>
        </div>
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-5">
          <p className="text-xs font-semibold text-[#787085]">Catalog eBooks</p>
          <p className="mt-2 font-mono text-2xl font-extrabold tabular-nums text-[#1C172B]">
            {ebooks.length}
          </p>
          <p className="mt-1 text-xs text-[#554E63]">
            {publishedCount} published · {ebooks.length - publishedCount} draft
          </p>
        </div>
      </div>

      {/* Sales Analytics Chart & Payment Stats */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-6 lg:col-span-8">
          <div className="flex items-center justify-between">
            <div>
              <h2 className="text-base font-extrabold text-[#1C172B]">
                Monthly Verified Revenue (INR)
              </h2>
              <p className="text-xs text-[#787085]">Aggregated from verified orders</p>
            </div>
          </div>
          <div className="mt-5 h-64 w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={monthlyRevenueData}>
                <CartesianGrid strokeDasharray="3 3" stroke="#E5D4C2" vertical={false} />
                <XAxis dataKey="month" tick={{ fill: '#554E63', fontSize: 12 }} axisLine={false} tickLine={false} />
                <YAxis
                  tick={{ fill: '#554E63', fontSize: 11 }}
                  axisLine={false}
                  tickLine={false}
                  tickFormatter={(v) => (v >= 1000 ? `₹${Math.round(v / 1000)}k` : `₹${v}`)}
                />
                <Tooltip
                  formatter={(value) => [formatInr(Number(value ?? 0)), 'Revenue']}
                  contentStyle={{
                    borderRadius: '12px',
                    border: '1px solid #E5D4C2',
                    fontSize: '12px',
                  }}
                />
                <Bar dataKey="revenue" fill="#5D4B8A" radius={[8, 8, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-6 lg:col-span-4">
          <h2 className="text-base font-extrabold text-[#1C172B]">Payment Statistics</h2>
          <p className="text-xs text-[#787085]">Live gateway totals</p>
          <div className="mt-5 space-y-4">
            {gateways.map((gw) => (
              <div key={gw.id} className="space-y-1.5">
                <div className="flex items-center justify-between text-xs font-semibold">
                  <span className="text-[#1C172B]">
                    {gw.displayName} {gw.enabled ? '' : '(Disabled)'}
                  </span>
                  <span className="font-mono tabular-nums text-[#554E63]">
                    {gw.successfulCount}/{gw.transactionCount} ok
                  </span>
                </div>
                <div className="h-2 w-full overflow-hidden rounded-full bg-[#F5E8D9]">
                  <div
                    className="h-full rounded-full"
                    style={{
                      width:
                        gw.transactionCount > 0
                          ? `${Math.round((gw.successfulCount / gw.transactionCount) * 100)}%`
                          : '0%',
                      backgroundColor: gw.enabled ? '#1FAA7F' : '#B5ABC8',
                    }}
                  />
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>

      {/* Recent Orders & Popular Products */}
      <div className="grid gap-6 lg:grid-cols-12">
        <div className="overflow-x-auto rounded-2xl border border-[#E5D4C2] bg-white lg:col-span-8">
          <div className="flex items-center justify-between border-b border-[#E5D4C2] px-6 py-4">
            <h2 className="text-base font-extrabold text-[#1C172B]">Recent Orders</h2>
            <button
              type="button"
              onClick={() => setAdminSection('orders')}
              className="text-xs font-semibold text-[#5D4B8A] hover:underline"
            >
              View all
            </button>
          </div>
          <table className="w-full min-w-[560px] text-left text-sm">
            <thead className="bg-[#FAF6F0] text-xs font-semibold text-[#554E63]">
              <tr>
                <th className="px-6 py-3">Order</th>
                <th className="px-4 py-3">Customer</th>
                <th className="px-4 py-3">Gateway</th>
                <th className="px-4 py-3 text-right">Amount</th>
                <th className="px-6 py-3">Status</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-[#E5D4C2]">
              {orders.slice(0, 5).map((o) => (
                <tr key={o.id} className="hover:bg-[#FAF6F0]/60">
                  <td className="px-6 py-3 font-mono text-xs font-semibold">{o.orderRef}</td>
                  <td className="px-4 py-3 text-xs">{o.customerName}</td>
                  <td className="px-4 py-3 text-xs text-[#554E63]">{o.gatewayName}</td>
                  <td className="px-4 py-3 text-right font-mono text-xs font-semibold tabular-nums">
                    {formatInr(o.totalInr)}
                  </td>
                  <td className="px-6 py-3 text-xs font-semibold capitalize">
                    <span
                      className={
                        o.paymentStatus === 'verified'
                          ? 'text-[#1FAA7F]'
                          : o.paymentStatus === 'pending_verification'
                          ? 'text-amber-700'
                          : 'text-rose-700'
                      }
                    >
                      {o.paymentStatus.replace('_', ' ')}
                    </span>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        <div className="rounded-2xl border border-[#E5D4C2] bg-white p-6 lg:col-span-4">
          <h2 className="text-base font-extrabold text-[#1C172B]">Popular Products</h2>
          <div className="mt-4 space-y-3.5">
            {popularBooks.map((book) => (
              <div key={book.id} className="flex items-center justify-between gap-3 border-b border-[#E5D4C2]/60 pb-3 last:border-b-0">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-[#1C172B]">{book.title}</p>
                  <p className="text-xs text-[#787085]">{book.author}</p>
                </div>
                <div className="shrink-0 text-right">
                  <p className="font-mono text-xs font-bold tabular-nums text-[#1C172B]">
                    {formatInr(book.discountPriceInr ?? book.priceInr)}
                  </p>
                  <p className="font-mono text-[11px] tabular-nums text-[#1FAA7F]">
                    {book.salesCount} sales
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </div>
    </div>
  );
};
