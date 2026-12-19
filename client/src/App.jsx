import { BrowserRouter, NavLink, Navigate, Route, Routes } from 'react-router-dom';
import MerchantDashboard from './pages/merchant/MerchantDashboard.jsx';
import CourierApp from './pages/courier/CourierApp.jsx';
import CustomerTracking from './pages/customer/CustomerTracking.jsx';
import OperationsDashboard from './pages/operations/OperationsDashboard.jsx';

export default function App() {
  return (
    <BrowserRouter>
      <nav className="nav">
        <strong>Delivery Platform</strong>
        <NavLink to="/merchant">Merchant</NavLink>
        <NavLink to="/courier">Courier</NavLink>
        <NavLink to="/track/ord-1001">Customer (demo)</NavLink>
        <NavLink to="/ops">Operations</NavLink>
      </nav>
      <main>
        <Routes>
          <Route path="/" element={<Navigate to="/merchant" replace />} />
          <Route path="/merchant" element={<MerchantDashboard />} />
          <Route path="/courier" element={<CourierApp />} />
          <Route path="/track/:orderId" element={<CustomerTracking />} />
          <Route path="/ops" element={<OperationsDashboard />} />
          <Route path="*" element={<p>Page not found</p>} />
        </Routes>
      </main>
    </BrowserRouter>
  );
}
