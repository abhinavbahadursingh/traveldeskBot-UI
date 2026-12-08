import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation } from 'react-router-dom';
import { PageLoader, RouteProgress } from './components/RouteLoader';
import { ScrollFlight } from './components/ScrollFlight';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Book = lazy(() => import('./pages/Book'));
const Plan = lazy(() => import('./pages/Plan'));
const Packages = lazy(() => import('./pages/Packages'));
const Gst = lazy(() => import('./pages/Gst'));
const Admin = lazy(() => import('./pages/Admin'));
const Ids = lazy(() => import('./pages/Ids'));
const Verification = lazy(() => import('./pages/Verification'));
const Activity = lazy(() => import('./pages/Activity'));
const Trips = lazy(() => import('./pages/Trips'));
const Trip = lazy(() => import('./pages/Trip'));
const TripPreview = lazy(() => import('./pages/TripPreview'));

function AnimatedRoutes() {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="route-enter">
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/dashboard" element={<Dashboard />} />
          <Route path="/book" element={<Book />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/plan/:tripId" element={<Plan />} />
          <Route path="/packages" element={<Packages />} />
          <Route path="/gst" element={<Gst />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/admin/:tab" element={<Admin />} />
          <Route path="/ids" element={<Ids />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="/verification" element={<Verification />} />
          <Route path="/trips" element={<Trips />} />
          <Route path="/trips/:tripId" element={<Trip />} />
          <Route path="/t/:token" element={<TripPreview />} />
          {/* the travel policy moved into the admin console */}
          <Route path="/settings/policy" element={<Navigate to="/admin/policy" replace />} />
          <Route path="/settings/policy/report" element={<Navigate to="/admin/report" replace />} />
        </Routes>
      </Suspense>
    </div>
  );
}

export default function App() {
  return (
    <BrowserRouter>
      <RouteProgress />
      <ScrollFlight />
      <AnimatedRoutes />
    </BrowserRouter>
  );
}
