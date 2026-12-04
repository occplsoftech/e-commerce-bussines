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
      { path: 'login', canActivate: [guestGuard], loadComponent: () => import('@features/auth/login').then((m) => m.Login), title: 'Sign in · OCCPL SOFTECH' },
      { path: 'forgot-password', loadComponent: () => import('@features/auth/forgot-password').then((m) => m.ForgotPassword), title: 'Forgot password · OCCPL SOFTECH' },
      { path: 'reset-password', loadComponent: () => import('@features/auth/reset-password').then((m) => m.ResetPassword), title: 'Reset password · OCCPL SOFTECH' },
      { path: 'verify-email', loadComponent: () => import('@features/auth/verify-email').then((m) => m.VerifyEmail), title: 'Activate account · OCCPL SOFTECH' }
    ]
  },
  {
    path: '',
    canActivate: [authGuard],
    loadComponent: () => import('@layouts/portal-layout').then((m) => m.PortalLayout),
    children: [
      { path: 'dashboard', loadComponent: () => import('@features/dashboard/dashboard').then((m) => m.Dashboard), title: 'Dashboard · OCCPL SOFTECH' },
      { path: 'rates', loadComponent: () => import('@features/calculator/rate-calculator').then((m) => m.RateCalculator), title: 'Rate calculator · OCCPL SOFTECH' },
      { path: 'book', loadComponent: () => import('@features/booking/new-shipment').then((m) => m.NewShipment), title: 'Book a shipment · OCCPL SOFTECH' },
      { path: 'book/bulk', loadComponent: () => import('@features/booking/bulk-booking').then((m) => m.BulkBooking), title: 'Bulk booking · OCCPL SOFTECH' },
      { path: 'book/confirm/:quoteId/:optionId', loadComponent: () => import('@features/booking/confirm-booking').then((m) => m.ConfirmBooking), title: 'Confirm booking · OCCPL SOFTECH' },
      { path: 'book/result/:bookingId', loadComponent: () => import('@features/booking/booking-result').then((m) => m.BookingResult), title: 'Booking result · OCCPL SOFTECH' },
      { path: 'book/rates/:quoteId', loadComponent: () => import('@features/booking/compare-rates').then((m) => m.CompareRates), title: 'Compare rates · OCCPL SOFTECH' },
      { path: 'shipments', loadComponent: () => import('@features/shipments/shipments').then((m) => m.Shipments), title: 'Shipments · OCCPL SOFTECH' },
      { path: 'shipments/track/:shipmentId', loadComponent: () => import('@features/shipments/shipment-tracking').then((m) => m.ShipmentTracking), title: 'Track shipment · OCCPL SOFTECH' },
      { path: 'shipments/:bookingId', loadComponent: () => import('@features/shipments/booking-detail').then((m) => m.BookingDetail), title: 'Shipment · OCCPL SOFTECH' },
      { path: 'customers', loadComponent: () => import('@features/customers/customers').then((m) => m.Customers), title: 'My customers · OCCPL SOFTECH' },
      { path: 'customers/:id', loadComponent: () => import('@features/customers/customer-detail').then((m) => m.CustomerDetail), title: 'Customer · OCCPL SOFTECH' },
      { path: 'orders', loadComponent: () => import('@features/orders/orders-page').then((m) => m.OrdersPage), title: 'Orders to ship · OCCPL SOFTECH' },
      { path: 'connections/shopify', loadComponent: () => import('@features/orders/store-page').then((m) => m.StorePage), data: { platform: 'shopify' }, title: 'Shopify store · OCCPL SOFTECH' },
      { path: 'connections/woocommerce', loadComponent: () => import('@features/orders/store-page').then((m) => m.StorePage), data: { platform: 'woocommerce' }, title: 'WooCommerce store · OCCPL SOFTECH' },
      { path: 'developer', loadComponent: () => import('@features/orders/developer-page').then((m) => m.DeveloperPage), title: 'Developer API · OCCPL SOFTECH' },
      { path: 'invoices', canMatch: [amountsPageGuard], loadComponent: () => import('@features/invoices/invoices-page').then((m) => m.InvoicesPage), title: 'Invoices · OCCPL SOFTECH' },
      { path: 'wallet', canMatch: [amountsPageGuard], loadComponent: () => import('@features/wallet/wallet-page').then((m) => m.WalletPage), title: 'Wallet · OCCPL SOFTECH' },
      { path: 'kyc', loadComponent: () => import('@features/kyc/kyc-page').then((m) => m.KycPage), title: 'KYC · OCCPL SOFTECH' },
      { path: 'profile', loadComponent: () => import('@features/profile/profile').then((m) => m.Profile), title: 'Profile · OCCPL SOFTECH' },
    ]
  },
  { path: '**', redirectTo: 'dashboard' }
];
