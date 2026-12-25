// Public client settings. The Supabase anon key is meant to be public: Row Level Security in
// supabase/schema.sql is what protects the data. Leave blank to run without the roommate board.
window.QUADSIDE_CONFIG = {
  supabaseUrl: '',
  supabaseAnonKey: '',
  // Optional: shows Google Street View photos of each building. See "Building pictures" in README.md before adding one.
  googleMapsKey: ''
};
