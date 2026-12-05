ALTER TABLE public.payment_settings ADD COLUMN usdt_wallet text, ADD COLUMN usdt_network text;
COMMENT ON COLUMN public.payment_settings.usdt_wallet IS 'Public receiving wallet address only; never store private keys or seed phrases.';
COMMENT ON COLUMN public.payment_settings.usdt_network IS 'Network for manual USDT transfers; does not enable automatic payment verification.';