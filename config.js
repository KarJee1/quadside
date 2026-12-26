// Public client settings. The Supabase publishable key is meant to be public: Row Level Security in
// supabase/schema.sql is what protects the data. Leave blank to run without the roommate board.
window.QUADSIDE_CONFIG = {
  supabaseUrl: 'https://ltgqazefprjjeqwhmvxn.supabase.co',
  supabaseAnonKey: 'sb_publishable_w4YatFH7oz-KeZB2JgBnOw_OqYT6TBV',
  // Cloudflare Turnstile site key (public). Turns on the bot check when asking for a sign-in code.
  turnstileKey: '0x4AAAAAAHB9va7sl3EnGXDE',
  // Optional: shows Google Street View photos of each building. See "Building pictures" in README.md before adding one.
  googleMapsKey: ''
};
