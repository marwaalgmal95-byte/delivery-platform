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
});

export const isProd = process.env.NODE_ENV === 'production';
