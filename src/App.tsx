import { lazy, Suspense } from 'react';
import { BrowserRouter, Navigate, Route, Routes, useLocation, useSearchParams } from 'react-router-dom';
import { PageLoader, RouteProgress } from './components/RouteLoader';
import { ScrollFlight } from './components/ScrollFlight';

const Dashboard = lazy(() => import('./pages/Dashboard'));
const Book = lazy(() => import('./pages/Book'));
const Plan = lazy(() => import('./pages/Plan'));
const Hotels = lazy(() => import('./pages/Hotels'));
const Packages = lazy(() => import('./pages/Packages'));
const Gst = lazy(() => import('./pages/Gst'));
const Admin = lazy(() => import('./pages/Admin'));
const Ids = lazy(() => import('./pages/Ids'));
const Activity = lazy(() => import('./pages/Activity'));
const Trips = lazy(() => import('./pages/Trips'));
const Trip = lazy(() => import('./pages/Trip'));
const TripPreview = lazy(() => import('./pages/TripPreview'));

/** My Trips: Trips (saved & shared) by default; Flight bookings at ?view=bookings, or when ?booking=<id> opens one. */
function MyTrips() {
  const [params] = useSearchParams();
  return params.get('view') === 'bookings' || params.has('booking') ? <Dashboard /> : <Trips />;
}

/** Verification merged into ID's: keeps ?digilocker=… (DigiLocker's callback still lands on /verification). */
function VerificationRedirect() {
  return <Navigate to={'/ids' + useLocation().search} replace />;
}

/** Old address of the bookings page: keeps ?booking=<id> (Slack links) and opens My Trips → Flight bookings. */
function DashboardRedirect() {
  const params = new URLSearchParams(useLocation().search);
  params.set('view', 'bookings');
  return <Navigate to={'/trips?' + params.toString()} replace />;
}

function AnimatedRoutes() {
  const { pathname } = useLocation();
  return (
    <div key={pathname} className="route-enter">
      <Suspense fallback={<PageLoader />}>
        <Routes>
          <Route path="/dashboard" element={<DashboardRedirect />} />
          <Route path="/book" element={<Book />} />
          <Route path="/hotels" element={<Hotels />} />
          <Route path="/plan" element={<Plan />} />
          <Route path="/plan/:tripId" element={<Plan />} />
          <Route path="/packages" element={<Packages />} />
          <Route path="/gst" element={<Gst />} />
          <Route path="/admin" element={<Admin />} />
          <Route path="/admin/:tab" element={<Admin />} />
          <Route path="/ids" element={<Ids />} />
          <Route path="/activity" element={<Activity />} />
          <Route path="/verification" element={<VerificationRedirect />} />
          <Route path="/trips" element={<MyTrips />} />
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
