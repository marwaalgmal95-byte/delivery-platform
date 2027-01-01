import { useEffect } from 'react';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, session } from './shared/api.js';
import Login from './shared/Login.jsx';
import MerchantDashboard from './pages/merchant/MerchantDashboard.jsx';
import CheckoutPage from './pages/merchant/CheckoutPage.jsx';
import ProductsPage from './pages/merchant/ProductsPage.jsx';
import SignUp from './pages/merchant/SignUp.jsx';
import Pricing from './pages/merchant/Pricing.jsx';
import CourierApp from './pages/courier/CourierApp.jsx';
import JoinAsCourier from './pages/courier/JoinAsCourier.jsx';
import CustomerTracking from './pages/customer/CustomerTracking.jsx';
import RequestVehicle from './pages/customer/RequestVehicle.jsx';
import VehicleTracking from './pages/customer/VehicleTracking.jsx';
import Complaint from './pages/customer/Complaint.jsx';
import OperationsDashboard from './pages/operations/OperationsDashboard.jsx';
import SupportInbox from './pages/operations/SupportInbox.jsx';
import AdminQueues from './pages/operations/AdminQueues.jsx';

const ROLE = { merchant: 'التجار', courier: 'المناديب', admin: 'العمليات' };
const LOGIN = { merchant: 'merchant', courier: 'courier', admin: 'ops' };
const LINKS = {
  merchant: [['/merchant', 'bi-grid', 'لوحة التاجر'], ['/pricing', 'bi-box-seam', 'الباقات'], ['/merchant/products', 'bi-shop', 'المنتجات']],
  admin: [['/ops', 'bi-broadcast', 'غرفة العمليات'], ['/ops/queues', 'bi-inboxes', 'طلبات محتاجة قرار'], ['/ops/messages', 'bi-chat-dots', 'الرسايل والشكاوى']],
};

// Pages laid out for the whole screen on a computer. The other public pages stay one readable column.
const WIDE = { '/courier': 'max-w-[1600px] p-4 md:p-2', '/join': 'max-w-5xl p-4', '/vehicle': 'max-w-6xl p-4' };

// Sends signed-out users to /login and wrong roles to their own home.
function RequireRole({ roles, children }) {
  const user = session.user;
  const { pathname } = useLocation();
  if (!user) return <Navigate to={`/login/${LOGIN[roles[0]]}`} replace state={{ from: pathname }} />;
  if (!roles.includes(user.role)) return <p className="error">الصفحة دي لحسابات {roles.map((r) => ROLE[r]).join(' و')} بس.</p>;
  return children;
}

function SignOut() {
  const nav = useNavigate();
  return <button type="button" className="btn min-h-8 border border-slate-600 px-3 text-xs text-slate-50 hover:border-slate-400" onClick={() => { const page = LOGIN[session.user?.role] || 'merchant'; api.logout(); nav(`/login/${page}`); }}>خروج</button>;
}

// Merchant and operations get the navy side menu; the courier and the public pages get a phone-first top bar.
// Operations is the only dark area.
function Frame({ children }) {
  const { pathname } = useLocation();
  const user = session.user;
  const dark = pathname.startsWith('/ops');
  const links = (dark || pathname.startsWith('/merchant') || (['/pricing', '/complaints/new'].includes(pathname) && user?.role === 'merchant')) && LINKS[user?.role];

  useEffect(() => { document.documentElement.dataset.theme = dark ? 'dark' : 'light'; }, [dark]);

  if (pathname === '/signup' || pathname.startsWith('/login')) return children; // full-page design of their own
  if (links) {
    return (
      <div className="flex min-h-screen flex-col lg:flex-row">
        <aside className="flex flex-wrap items-center gap-x-2 bg-navy px-3 py-2.5 text-slate-50 lg:w-58 lg:flex-none lg:flex-col lg:flex-nowrap lg:items-stretch lg:px-3.5 lg:py-5">
          <Link to={links[0][0]} className="px-2.5 text-2xl font-extrabold text-white">مسار</Link>
          <nav className="order-3 flex w-full gap-1 overflow-x-auto pt-2 lg:order-none lg:mt-4 lg:flex-col lg:pt-0" aria-label="القائمة الرئيسية">
            {links.map(([to, icon, label]) => (
              <NavLink key={to} to={to} end className="masar-link"><i className={`bi ${icon}`} aria-hidden="true" />{label}</NavLink>
            ))}
          </nav>
          <div className="ms-auto flex items-center gap-2.5 text-slate-300 lg:ms-0 lg:mt-auto lg:justify-between lg:px-3">{user.name}<SignOut /></div>
        </aside>
        <main className="min-w-0 flex-1 p-4 lg:p-6">{children}</main>
      </div>
    );
  }
  return (
    <div className="flex min-h-screen flex-col">
      <header className="flex items-center gap-3 bg-navy px-4 py-3 text-slate-50">
        <Link to="/" className="px-2.5 text-2xl font-extrabold text-white">مسار</Link>
        <span className="ms-auto">{user?.name}</span>
        {user ? <SignOut /> : <Link to="/login" className="btn min-h-8 border border-slate-600 px-3 text-xs text-slate-50 hover:border-slate-400">دخول</Link>}
      </header>
      <main className={`mx-auto w-full flex-1 ${WIDE[pathname] || 'max-w-xl p-4'}`}>{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Frame>
        <Routes>
          <Route path="/" element={<Navigate to="/login/merchant" replace />} />
          <Route path="/login" element={<Navigate to="/login/merchant" replace />} />
          <Route path="/login/:page" element={<Login />} />
          {/* Public pages */}
          <Route path="/signup" element={<SignUp />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/join" element={<JoinAsCourier />} />
          <Route path="/track/:orderId" element={<CustomerTracking />} />
          <Route path="/vehicle" element={<RequestVehicle />} />
          {/* The customer's own page for a vehicle job: the link from the request, not the request id. */}
          <Route path="/vehicle/track/:token" element={<VehicleTracking />} />
          <Route path="/complaints/new" element={<Complaint />} />
          {/* Signed-in pages */}
          <Route path="/merchant" element={<RequireRole roles={['merchant']}><MerchantDashboard /></RequireRole>} />
          <Route path="/merchant/products" element={<RequireRole roles={['merchant']}><ProductsPage /></RequireRole>} />
          <Route path="/merchant/checkout" element={<RequireRole roles={['merchant']}><CheckoutPage /></RequireRole>} />
          <Route path="/courier" element={<RequireRole roles={['courier']}><CourierApp /></RequireRole>} />
          <Route path="/ops" element={<RequireRole roles={['admin']}><OperationsDashboard /></RequireRole>} />
          <Route path="/ops/queues" element={<RequireRole roles={['admin']}><AdminQueues /></RequireRole>} />
          <Route path="/ops/messages" element={<RequireRole roles={['admin']}><SupportInbox /></RequireRole>} />
          <Route path="*" element={<p>الصفحة مش موجودة</p>} />
        </Routes>
      </Frame>
    </BrowserRouter>
  );
}
