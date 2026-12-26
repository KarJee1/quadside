// Public client settings. The Supabase publishable key is meant to be public: Row Level Security in
// supabase/schema.sql is what protects the data. Leave blank to run without the roommate board.
window.QUADSIDE_CONFIG = {
  supabaseUrl: 'https://ltgqazefprjjeqwhmvxn.supabase.co',
  supabaseAnonKey: 'sb_publishable_w4YatFH7oz-KeZB2JgBnOw_OqYT6TBV',
  // Cloudflare Turnstile site key (public). Turns on the bot check when asking for a sign-in code.
  turnstileKey: '0x4AAAAAAHB9va7sl3EnGXDE',
  // Shows a Google Street View of the open listing. Public by design: it only works on quadmere.com. See "Building pictures" in README.md.
  googleMapsKey: 'AIzaSyCQlE6hvggkAd2aug9SDMfmk-z6hAXDaOM',
  // Street View pictures in the list too. Google bills these above 10,000 a month, so the Google project has a limit of 300 a day; past it the list shows satellite.
  streetThumbs: true
};
