-- Migration v69: Bank accounts per business (tenants.bank_accounts)
-- Allows each business to store one or more bank accounts (Banreservas, Popular, BHD, Qik, etc.)
-- so staff can copy or share payment details via WhatsApp directly during checkout.
-- Idempotent and safe to run multiple times.

ALTER TABLE public.tenants
  ADD COLUMN IF NOT EXISTS bank_accounts JSONB DEFAULT '[]'::jsonb;
