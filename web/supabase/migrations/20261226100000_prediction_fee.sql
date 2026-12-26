ALTER TABLE public.markets
  ADD COLUMN platform_fee_cents bigint NOT NULL DEFAULT 0 CHECK (platform_fee_cents >= 0);

CREATE OR REPLACE FUNCTION public.settle_market(p_market uuid, p_result int) RETURNS void
LANGUAGE plpgsql SECURITY DEFINER SET search_path = public AS $$
DECLARE v_uid uuid := auth.uid(); v_m markets%ROWTYPE; v_pool bigint; v_win bigint; v_p record; v_pay bigint; v_fee bigint;
BEGIN
  IF v_uid IS NULL OR NOT has_role(v_uid, 'staff') THEN RAISE EXCEPTION 'NOT_STAFF'; END IF;
  SELECT * INTO v_m FROM markets WHERE id = p_market FOR UPDATE;
  IF NOT FOUND THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  IF v_m.status <> 'open' THEN RAISE EXCEPTION 'NOT_CURRENT'; END IF;
  IF p_result >= jsonb_array_length(v_m.options) THEN RAISE EXCEPTION 'NOT_FOUND'; END IF;
  SELECT coalesce(sum(stake_cents), 0), coalesce(sum(stake_cents) FILTER (WHERE option_index = p_result), 0)
    INTO v_pool, v_win FROM market_positions WHERE market_id = p_market;
  IF p_result < 0 OR v_win = 0 THEN
    FOR v_p IN SELECT id, user_id, stake_cents FROM market_positions WHERE market_id = p_market LOOP
      PERFORM wallet_move(v_p.user_id, v_p.stake_cents, 'refund', left(v_m.question, 80));
    END LOOP;
    UPDATE markets SET status = 'void', result_index = CASE WHEN p_result >= 0 THEN p_result END, settled_at = now() WHERE id = p_market;
  ELSE
    -- Round down once per pool. Refunds never incur a fee.
    v_fee := v_pool / 20;
    FOR v_p IN SELECT id, user_id, stake_cents FROM market_positions WHERE market_id = p_market AND option_index = p_result LOOP
      v_pay := floor(v_p.stake_cents::numeric * (v_pool - v_fee) / v_win);
      PERFORM wallet_move(v_p.user_id, v_pay, 'market_win', left(v_m.question, 80));
      UPDATE market_positions SET payout_cents = v_pay WHERE id = v_p.id;
    END LOOP;
    UPDATE markets SET status = 'settled', platform_fee_cents = v_fee, result_index = p_result, settled_at = now() WHERE id = p_market;
  END IF;
END $$;
