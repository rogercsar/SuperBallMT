import { createClient } from '@supabase/supabase-js';

const supabaseUrl =
  import.meta.env.VITE_SUPABASE_URL || 'https://ffkyvxsjgkzelzsammkx.supabase.co';
const supabaseKey =
  import.meta.env.VITE_SUPABASE_ANON_KEY ||
  'sb_publishable_inptsWt_dWb4ZBHqioWaIg_0nhZmJKj';

export const supabase = createClient(supabaseUrl, supabaseKey);
