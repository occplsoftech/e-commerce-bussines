import { amountsPageGuard } from '@core/services/customer-name.store';
import { Routes } from '@angular/router';
import { authGuard, guestGuard } from '@core/guards/auth.guard';

export const routes: Routes = [
  // First, so that the bare address is redirected instead of matching the (empty-path) sign-in layout with no child.
  { path: '', pathMatch: 'full', redirectTo: 'dashboard' },
  {
    path: '',
    loadComponent: () => import('@layouts/auth-layout').then((m) => m.AuthLayout),
    children: [
      { path: 'login', canActivate: [guestGuard], loadComponent: () => import('@features/auth/login').then((m) => m.Login), title: 'Sign in · OCCPL Logistics Pvt Ltd' },
      { path: 'forgot-password', loadComponent: () => import('@features/auth/forgot-password').then((m) => m.ForgotPassword), title: 'Forgot password · OCCPL Logistics Pvt Ltd' },
      { path: 'reset-password', loadComponent: () => import('@features/auth/reset-password').then((m) => m.ResetPassword), title: 'Reset password · OCCPL Logistics Pvt Ltd' },
      { path: 'verify-email', loadComponent: () => import('@features/auth/verify-email').then((m) => m.VerifyEmail), title: 'Activate account · OCCPL Logistics Pvt Ltd' }
    ]
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('@layouts/portal-layout').then((m) => m.PortalLayout),
    children: [
      { path: 'dashboard', loadComponent: () => import('@features/dashboard/dashboard').then((m) => m.Dashboard), title: 'Dashboard · OCCPL Logistics Pvt Ltd' },
      { path: 'rates', loadComponent: () => import('@features/calculator/rate-calculator').then((m) => m.RateCalculator), title: 'Rate calculator · OCCPL Logistics Pvt Ltd' },
      { path: 'book', loadComponent: () => import('@features/booking/new-shipment').then((m) => m.NewShipment), title: 'Book a shipment · OCCPL Logistics Pvt Ltd' },
      { path: 'book/bulk', loadComponent: () => import('@features/booking/bulk-booking').then((m) => m.BulkBooking), title: 'Bulk booking · OCCPL Logistics Pvt Ltd' },
      { path: 'book/confirm/:quoteId/:optionId', loadComponent: () => import('@features/booking/confirm-booking').then((m) => m.ConfirmBooking), title: 'Confirm booking · OCCPL Logistics Pvt Ltd' },
      { path: 'book/result/:bookingId', loadComponent: () => import('@features/booking/booking-result').then((m) => m.BookingResult), title: 'Booking result · OCCPL Logistics Pvt Ltd' },
      { path: 'book/rates/:quoteId', loadComponent: () => import('@features/booking/compare-rates').then((m) => m.CompareRates), title: 'Compare rates · OCCPL Logistics Pvt Ltd' },
      { path: 'shipments', loadComponent: () => import('@features/shipments/shipments').then((m) => m.Shipments), title: 'Shipments · OCCPL Logistics Pvt Ltd' },
      { path: 'shipments/track/:shipmentId', loadComponent: () => import('@features/shipments/shipment-tracking').then((m) => m.ShipmentTracking), title: 'Track shipment · OCCPL Logistics Pvt Ltd' },
      { path: 'shipments/:bookingId', loadComponent: () => import('@features/shipments/booking-detail').then((m) => m.BookingDetail), title: 'Shipment · OCCPL Logistics Pvt Ltd' },
      { path: 'customers', loadComponent: () => import('@features/customers/customers').then((m) => m.Customers), title: 'My customers · OCCPL Logistics Pvt Ltd' },
      { path: 'customers/:id', loadComponent: () => import('@features/customers/customer-detail').then((m) => m.CustomerDetail), title: 'Customer · OCCPL Logistics Pvt Ltd' },
      { path: 'orders', loadComponent: () => import('@features/orders/orders-page').then((m) => m.OrdersPage), title: 'Orders to ship · OCCPL Logistics Pvt Ltd' },
      { path: 'connections/shopify', loadComponent: () => import('@features/orders/store-page').then((m) => m.StorePage), data: { platform: 'shopify' }, title: 'Shopify store · OCCPL Logistics Pvt Ltd' },
      { path: 'connections/woocommerce', loadComponent: () => import('@features/orders/store-page').then((m) => m.StorePage), data: { platform: 'woocommerce' }, title: 'WooCommerce store · OCCPL Logistics Pvt Ltd' },
      { path: 'developer', loadComponent: () => import('@features/orders/developer-page').then((m) => m.DeveloperPage), title: 'Developer API · OCCPL Logistics Pvt Ltd' },
      { path: 'invoices', canMatch: [amountsPageGuard], loadComponent: () => import('@features/invoices/invoices-page').then((m) => m.InvoicesPage), title: 'Invoices · OCCPL Logistics Pvt Ltd' },
      { path: 'wallet', canMatch: [amountsPageGuard], loadComponent: () => import('@features/wallet/wallet-page').then((m) => m.WalletPage), title: 'Wallet · OCCPL Logistics Pvt Ltd' },
      { path: 'kyc', loadComponent: () => import('@features/kyc/kyc-page').then((m) => m.KycPage), title: 'KYC · OCCPL Logistics Pvt Ltd' },
      { path: 'profile', loadComponent: () => import('@features/profile/profile').then((m) => m.Profile), title: 'Profile · OCCPL Logistics Pvt Ltd' },
    ]
  },
  { path: '**', redirectTo: 'dashboard' }
];
