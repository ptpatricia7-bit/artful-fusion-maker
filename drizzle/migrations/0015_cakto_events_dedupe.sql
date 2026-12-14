-- Cakto retries/manual resends deliver the same order + event more than
-- once. Keep one row per (provider_order_id, event) so a redelivery can
-- never extend a subscription twice. Existing duplicates are collapsed
-- first, preferring an already-processed row, then the earliest delivery.
DELETE FROM public.cakto_events AS duplicate
USING public.cakto_events AS keeper
WHERE duplicate.provider_order_id IS NOT NULL
  AND duplicate.provider_order_id = keeper.provider_order_id
  AND duplicate.event = keeper.event
  AND (
    (keeper.processed AND NOT duplicate.processed)
    OR (
      keeper.processed = duplicate.processed
      AND (duplicate.received_at, duplicate.id) > (keeper.received_at, keeper.id)
    )
  );

CREATE UNIQUE INDEX IF NOT EXISTS cakto_events_order_event_unique_idx
  ON public.cakto_events (provider_order_id, event)
  WHERE provider_order_id IS NOT NULL;
