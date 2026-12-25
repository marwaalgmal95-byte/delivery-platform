import { BrowserRouter, NavLink, Navigate, Route, Routes, useNavigate } from 'react-router-dom';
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

// Sends signed-out users to /login and wrong roles to their own home.
function RequireRole({ roles, children }) {
  const user = session.user;
  if (!user) return <Navigate to="/login" replace />;
  if (!roles.includes(user.role)) return <p className="error">This page is for {roles.join(' / ')} accounts.</p>;
  return children;
}

function SessionBar() {
  const nav = useNavigate();
  const user = session.user;
  if (!user) return <NavLink to="/login" style={{ marginLeft: 'auto' }}>Sign in</NavLink>;
  return (
    <span style={{ marginLeft: 'auto', display: 'flex', gap: 12, alignItems: 'center' }}>
      <span>{user.name} · {user.role}</span>
      <button type="button" onClick={() => { api.logout(); nav('/login'); }}>Sign out</button>
    </span>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <nav className="nav">
        <strong>Delivery Platform</strong>
        <NavLink to="/merchant">Merchant</NavLink>
        <NavLink to="/courier">Courier</NavLink>
        <NavLink to="/track/ord-1001">Customer (demo)</NavLink>
        <NavLink to="/ops">Operations</NavLink>
        <SessionBar />
      </nav>
      <main>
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
          <Route path="*" element={<p>Page not found</p>} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
