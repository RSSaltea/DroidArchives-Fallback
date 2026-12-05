# Shared information and components

Read this before adding game data or repeating a droid description. Prefer a shared source and a renderer over copying a value or sentence into another page.

## Source ownership

| Information | Canonical source | How features consume it |
| --- | --- | --- |
| Droid name, class, rarity, variant income/cost/build time, portrait paths | data/droids.json | Use the loaded catalogue record passed by app.js; do not create page-specific droid records. |
| Name compatibility aliases, Iconic classification and perk summaries | droid-rules.js | canonicalDroidName, isIconic, ICONIC_EFFECTS, iconicIncome |
| Variant lists, order, active Kyber forms, rebirth eligibility | droid-rules.js | ALL_VARIANTS, OWNED_VARIANTS, baseVariant, variantRank, rebirthVariantReady |
| Upgrade chip prices, station rates, sell values, lucky upgrade chances | droid-rules.js | CHIP_COSTS, upgradeChipRate, baseChipSellValue, luckyChance |
| Kyber activation alternatives and trade colour charges | droid-rules.js | KYBER_ACTIVATION and KYBER_TRADE_COLOUR are deliberately separate rules. |
| Droid portrait selection, fallback and image markup | droid-display.js | imageFor and droidPicture; existing feature contexts receive the shared picture callback. |
| Trade costs and payer difference | trade-values.js | tradeValue and tradeDifference use the catalogue and shared chip table. |
| Rarity average and blueprint targets | blueprint-calc.js | Uses BLUEPRINT_RARITY_POINTS from droid-rules.js. |
| Companion comparison goals and eligible trait choices | companion-trait-comparison.js | Reads traits.js; app.js supplies existing Base credit, scrap and critical-hit calculations. |
| Traits, eligibility and bonuses | traits.js and trait-badges.js | Use trait helpers and badges; do not repeat trait calculations in cards. |
| Production, scrap, crafting and mission calculations | economy.js, crafting.js, mission-economy.js | Pass the current profile and catalogue into the existing pure calculators. |
| Iconic Protocol station adaptation | droid-rules.js: protocolBonusDetails / placedProtocolBonus | Same-role active non-Iconic Protocol slots only; use 1.2 times the best bonus when it exceeds the Iconic baseline. protocol-guidance.js explains the source; protocol-credit-plan.js compares scrap companion opportunity costs. Companion perks do not inherit this bonus. |
| Fusion recipes | data/fusion.json and the existing fusion resolver in app.js | Fusion Target calls the resolver supplied by the app; never invent a second recipe evaluator. |
| Fusion input protection | fusion-inputs.js | No sell, locked copies and unfinished builds are excluded from fusion inputs across suggestions and Optimise. No sell still permits movement and upgrading the owned copy. |
| Fusion rebirth coverage and ownership | fusion-rebirth.js | Hide owned results which cover the selected requirements. The per-profile coverageOwnedUpgrades toggle optionally shows lower owned variants with an upgrade action. |
| Sell / fuse only Optimise mode | optimise-sell-fuse.js and optimise-route.js | Keep existing positions and current earners while reusing normal sale/fusion protections. Only fusion participants and finished tank occupants needed for space may move; temporary companions return to their seats. Saved per profile as optimiseSellFuseOnly, default off. |
| Optional rebirth fusion reserves | rebirth-fusion-plan.js | Select exact ingredient copies from remaining cycle requirements, using the app's fusion resolver. Optimise protects incomplete batches and checks coverage before consuming a ready recipe. The per-profile Fusion setting defaults off. |
| Available fusion guidance and Base notice | fusion-opportunities.js, fusion-target.js and fusion-opportunities-ui.js | Use actual eligible copies, the canonical fusion resolver and shared upgrade costs. Rebirth cards distinguish guaranteed recipes, upgrades and random chances. Base uses the same rebirth reserves plus existing spare-fusion planning; its independent per-profile alert defaults on. |
| Nova levels/cost totals | nova-levels.js and loaded shop data | Use the shared level and cost helpers. |
| Crit and Echo expected hit, upgrade value and budget suggestions | app.js: critProfile, echoRollBreakdown, critUpgradeOptions, critBudgetPlan | Crit Calc and companion comparisons share the hit model; ordinary Echoes use one independent crit, never Multi Crit. Charge thresholds and prices come from the Nova catalogue. Charge adds a maximum-crit hit per threshold of successful Echoes, across one or three active depots, never Fusion Tanks. Unavailable Charge levels are separate per-profile browser previews and cannot enter owned levels or purchase budgets. |
| Event banner and title artwork | event-artwork.js | Home and Events use eventArtwork to combine separately supplied banner and title layers. |
| Event timing and rewards | event-schedule.js, event-data.js and event data files | Reuse event helpers across countdowns and pages. |
| HTML text/attribute escaping | ui-text.js | escapeHtml; this is not a URL sanitizer. |
| Black-backed UI icon appearance | ui-icons.css | Nova and trait asset paths receive the shared screen treatment automatically, including SVG map badges. Use game-icon-screen for other black-backed glyphs; do not apply it to portraits or event artwork. |
| Spacing and appearance | style.md and shared CSS | Use established tokens and component rules. |

## Rules for future changes

- Resolve a mentioned droid against the current catalogue. Render its name, portrait, rarity, class and variant stats from that record. Pass the record/helper to components instead of maintaining another list.
- Keep player-owned copies separate from catalogue definitions. Slot, trait, traded status, lock and build progress belong to the exact owned copy; they must never be written onto the shared droid definition.
- The main app loads/updates the catalogue and passes it into features. Do not fetch competing copies from individual cards or keep a stale module-global name index after a catalogue refresh.
- Shared rule tables are frozen. Copy arrays before sorting. Add new facts to their canonical module and update its consumers, rather than adding a page-local fallback table.
- Similar-looking concepts are not automatically equivalent: blueprint rarity points give Mythic 5, rarity display order gives it index 4; active Kyber colours share a rebirth tier but have different trade charges; activation prices differ from trade charges. Keep those distinctions explicit.
- Keep pure rules independent of DOM, localStorage, network and mutable profile state. Browser UI and the Optimise worker must import the same rules.
- Generated optimise-layout-context.js is an output, not a second source. Regenerate it with node tools/build-optimise-layout.cjs after app changes; never hand-edit it.
- When changing a shared module, update versioned imports through its browser consumers. Run cross-feature regression tests, not just the new page.
- Source-inspection tests that evaluate app declarations also read droid-rules.js; tests for public modules should import the modules directly.

## Current boundaries

This consolidation covers shared droid rules and rendering plus common formatting across the existing features. It does not replace every page's layout or rewrite the whole application. Catalogue loading, fusion resolution and some profile-specific orchestration remain in app.js; extend their existing interfaces rather than creating a parallel implementation.

- Hive Mind credit bonus applies before matching-station, player and Protocol multipliers. Iconics receive the ordinary Protocol boost but no Hive Mind bonus. Keep Base totals, individual droid estimates and optimiser scoring consistent with `workingIncome` in `economy.js`.

- `event-artwork.js` owns event banner composition. The `winter` artwork style uses the full title texture and galaxy layers; Life Day retains its own title crop. Event schedules and asset paths belong in `data/events/`, never in page-specific countdowns.

- `fusion-shopping.js` aggregates exact recipe ingredient quantities across selected result droids; one finished result can be reused across rebirths. Availability excludes protected/unfinished inputs; variant planning remains in the shared fusion target resolver.
- Coloured Kyber rebirth requirements use `rebirthVariantReady`: higher active colours satisfy lower colours. Scourge can cover generic Kyber requirements, but never an explicit Kyber colour. Keep readiness checks over all owned copies rather than only the highest variant rank.
- Event reward tables and cosmetic images belong in each `data/events/` entry (`rewardGroups`, `rewardImages`); `event-page.js` renders them. Cantina `novaUnlocks` grants missing Nova upgrades through the existing pack synchronization.

- Per-profile fusion keep rules are normalized by `normaliseFusionKeepRules` in app.js. Optional `rebirthRanges` stores inclusive `[from, to]` pairs for the current rebirth, repeated each cycle; absent ranges mean all rebirths. `fusionKeepRuleActive` gates both sale/hand-in protection and same-droid upgrade reservations, including the generated planner. Inactive rules do not override other protections.
