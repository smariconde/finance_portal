ALTER TABLE "re_portfolio" DROP CONSTRAINT "re_portfolio_kind_check";--> statement-breakpoint
ALTER TABLE "re_portfolio" ADD CONSTRAINT "re_portfolio_kind_check" CHECK (("re_portfolio"."kind" = 'stage'
        and "re_portfolio"."stage" is not null
        and "re_portfolio"."stage" in ('following', 'visited', 'negotiating', 'purchased', 'discarded')
        and "re_portfolio"."visited_on" is null and "re_portfolio"."humidity" is null
        and "re_portfolio"."structure" is null and "re_portfolio"."installations" is null
        and "re_portfolio"."orientation" is null and "re_portfolio"."noise" is null
        and "re_portfolio"."chosen_scope" is null and "re_portfolio"."notes" is null)
      or ("re_portfolio"."kind" = 'visit'
        and "re_portfolio"."stage" is null
        and "re_portfolio"."visited_on" is not null
        and ("re_portfolio"."humidity" is null or "re_portfolio"."humidity" in ('none', 'minor', 'severe'))
        and ("re_portfolio"."structure" is null or "re_portfolio"."structure" in ('sound', 'minor_cracks', 'compromised'))
        and ("re_portfolio"."installations" is null or "re_portfolio"."installations" in ('current', 'dated'))
        and ("re_portfolio"."orientation" is null or "re_portfolio"."orientation" in ('N', 'NE', 'E', 'SE', 'S', 'SW', 'W', 'NW'))
        and ("re_portfolio"."noise" is null or "re_portfolio"."noise" in ('low', 'moderate', 'high'))
        and ("re_portfolio"."chosen_scope" is null or "re_portfolio"."chosen_scope" in ('finishes', 'systems', 'full')))
      or ("re_portfolio"."kind" = 'scope'
        and "re_portfolio"."stage" is null and "re_portfolio"."visited_on" is null
        and "re_portfolio"."humidity" is null and "re_portfolio"."structure" is null
        and "re_portfolio"."installations" is null and "re_portfolio"."orientation" is null
        and "re_portfolio"."noise" is null and "re_portfolio"."notes" is null
        and ("re_portfolio"."chosen_scope" is null or "re_portfolio"."chosen_scope" in ('finishes', 'systems', 'full'))));