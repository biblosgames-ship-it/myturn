-- ==============================================================================
-- Migration v68: Service Price Ranges (price_max) & Favorite Quick Prices
-- Allows businesses to set a price range (e.g. $400 - $500) and save favorite
-- quick-charge prices per service for 1-tap checkout.
-- ==============================================================================

ALTER TABLE public.services
  ADD COLUMN IF NOT EXISTS price_max NUMERIC DEFAULT NULL,
  ADD COLUMN IF NOT EXISTS favorite_prices JSONB DEFAULT '[]'::jsonb;

NOTIFY pgrst, 'reload schema';
