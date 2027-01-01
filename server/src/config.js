const num = (v, d) => (v === undefined || v === '' ? d : Number(v));

export const config = Object.freeze({
  port: num(process.env.PORT, 4000),
  mongoUri: process.env.MONGODB_URI || '',
  jwtSecret: process.env.JWT_SECRET || 'dev-only-secret-change-me',
  jwtExpiresIn: process.env.JWT_EXPIRES_IN || '7d',
  corsOrigin: process.env.CORS_ORIGIN ? process.env.CORS_ORIGIN.split(',') : true,
  seedDemo: process.env.SEED_DEMO !== 'false',
  currency: process.env.CURRENCY || 'EGP',
  // Business rules agreed by the team (see docs/API.md › Fees and returns)
  platformFee: num(process.env.PLATFORM_FEE, 5), // charged to the courier per delivered order
  defaultDeliveryFee: num(process.env.DEFAULT_DELIVERY_FEE, 25), // paid by the customer
  returnCompensationCredits: num(process.env.RETURN_COMPENSATION_CREDITS, 3), // fee-free orders after a return
  slaMinutes: num(process.env.SLA_MINUTES, 35),
  trialDays: num(process.env.TRIAL_DAYS, 14),
  // Dates are stored in UTC; screens display them in this zone.
  deliveryIncludedKm: num(process.env.DELIVERY_INCLUDED_KM, 5), // covered by defaultDeliveryFee
  deliveryFeePerKm: num(process.env.DELIVERY_FEE_PER_KM, 3), // each started km after that
  timezone: process.env.TIMEZONE || 'Africa/Cairo',
  // Automatic dispatch
  maxLocationAgeSeconds: num(process.env.MAX_LOCATION_AGE_SECONDS, 120),
  acceptSeconds: num(process.env.ACCEPT_SECONDS, 60), // time a courier has to confirm an automatic offer
  maxDispatchAttempts: num(process.env.MAX_DISPATCH_ATTEMPTS, 5),
  // Cash on delivery
  maxCashOnHand: num(process.env.MAX_CASH_ON_HAND, 3000), // a courier at this limit gets no new orders until settled
  returnFee: num(process.env.RETURN_FEE, 0), // charged to the merchant when an order is RETURNED
  // When true, a courier needs the customer's 4-digit code to set DELIVERED
  requireDeliveryCode: process.env.REQUIRE_DELIVERY_CODE === 'true',
  trackingDays: num(process.env.TRACKING_DAYS, 30),
  // Vehicle jobs: the platform's share of the estimated price (a percentage, taken from the courier's side).
  vehicleCommissionPct: num(process.env.VEHICLE_COMMISSION_PCT, 10),
});

export const isProd = process.env.NODE_ENV === 'production';
