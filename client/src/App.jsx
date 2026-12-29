import { useEffect } from 'react';
import { BrowserRouter, Link, NavLink, Navigate, Route, Routes, useLocation, useNavigate } from 'react-router-dom';
import { api, session } from './shared/api.js';
import Login from './shared/Login.jsx';
import MerchantDashboard from './pages/merchant/MerchantDashboard.jsx';
import SignUp from './pages/merchant/SignUp.jsx';
import Pricing from './pages/merchant/Pricing.jsx';
import CourierApp from './pages/courier/CourierApp.jsx';
import JoinAsCourier from './pages/courier/JoinAsCourier.jsx';
import CustomerTracking from './pages/customer/CustomerTracking.jsx';
import RequestVehicle from './pages/customer/RequestVehicle.jsx';
import Complaint from './pages/customer/Complaint.jsx';
import OperationsDashboard from './pages/operations/OperationsDashboard.jsx';
import AdminQueues from './pages/operations/AdminQueues.jsx';

const ROLE = { merchant: 'التجار', courier: 'المناديب', admin: 'العمليات' };
const LINKS = {
  merchant: [['/merchant', 'bi-grid', 'لوحة التاجر'], ['/pricing', 'bi-box-seam', 'الباقات'], ['/complaints/new', 'bi-chat-left-text', 'الشكاوى']],
  admin: [['/ops', 'bi-broadcast', 'غرفة العمليات'], ['/ops/queues', 'bi-inboxes', 'طلبات محتاجة قرار']],
};

// Sends signed-out users to /login and wrong roles to their own home.
function RequireRole({ roles, children }) {
  const user = session.user;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <p className="error">الصفحة دي لحسابات {roles.map((r) => ROLE[r]).join(' و')} بس.</p>;
  return children;
}

function SignOut() {
  const nav = useNavigate();
  return <button type="button" className="btn btn-sm btn-outline-secondary" onClick={() => { api.logout(); nav('/login'); }}>خروج</button>;
}

// Merchant and operations get the navy side menu; the courier and the public pages get a phone-first top bar.
// Operations is the only dark area.
function Frame({ children }) {
  const { pathname } = useLocation();
  const user = session.user;
  const dark = pathname.startsWith('/ops');
  const links = (dark || pathname.startsWith('/merchant') || (['/pricing', '/complaints/new'].includes(pathname) && user?.role === 'merchant')) && LINKS[user?.role];

  useEffect(() => { document.documentElement.dataset.bsTheme = dark ? 'dark' : 'light'; }, [dark]);

  if (links) {
    return (
      <div className="masar-app with-side">
        <aside className="masar-side">
          <Link to={links[0][0]} className="masar-brand">مسار</Link>
          <nav className="masar-links mt-lg-3" aria-label="القائمة الرئيسية">
            {links.map(([to, icon, label]) => (
              <NavLink key={to} to={to} end className="masar-link"><i className={`bi ${icon}`} aria-hidden="true" />{label}</NavLink>
            ))}
          </nav>
          <div className="masar-user"><div className="mb-lg-2">{user.name}</div><SignOut /></div>
        </aside>
        <main className="masar-main">{children}</main>
      </div>
    );
  }
  return (
    <div className="masar-app flex-column">
      <header className="masar-top">
        <Link to="/" className="masar-brand">مسار</Link>
        <span className="ms-auto">{user?.name}</span>
        {user ? <SignOut /> : <Link to="/login" className="btn btn-sm btn-outline-secondary">دخول</Link>}
      </header>
      <main className="masar-main narrow">{children}</main>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <Frame>
        <Routes>
          <Route path="/" element={<Navigate to="/login" replace />} />
          <Route path="/login" element={<Login />} />
          {/* Public pages */}
          <Route path="/signup" element={<SignUp />} />
          <Route path="/pricing" element={<Pricing />} />
          <Route path="/join" element={<JoinAsCourier />} />
          <Route path="/track/:orderId" element={<CustomerTracking />} />
          <Route path="/vehicle" element={<RequestVehicle />} />
          <Route path="/complaints/new" element={<Complaint />} />
          {/* Signed-in pages */}
          <Route path="/merchant" element={<RequireRole roles={['merchant']}><MerchantDashboard /></RequireRole>} />
          <Route path="/courier" element={<RequireRole roles={['courier']}><CourierApp /></RequireRole>} />
          <Route path="/ops" element={<RequireRole roles={['admin']}><OperationsDashboard /></RequireRole>} />
          <Route path="/ops/queues" element={<RequireRole roles={['admin']}><AdminQueues /></RequireRole>} />
          <Route path="*" element={<p>الصفحة مش موجودة</p>} />
        </Routes>
      </Frame>
    </BrowserRouter>
  );
}
