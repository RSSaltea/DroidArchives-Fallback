# Super Rebirth cycle data

Each Super Rebirth cycle has its own JSON file. Every rebirth entry contains:

- `to`: the rebirth number.
- `creditsCost`: the credits required for that rebirth.
- `requiredDroids`: the three required droids and their variants.

Use the variant names in [droid-rules.js](../../droid-rules.js). For rebirth requirements, `KYBER` means any active colour or Scourge. A named colour accepts that colour or higher, excluding Scourge.

All six paths contain 55 ranks. The site shows ranks 51 through 55 from the Red Kyber release time in [release-gate.js](../../release-gate.js). Update the corresponding credit bonuses in [base-progression.json](../base-progression.json) and rewards in [nova-shop.json](../nova-shop.json) when adding ranks.

To add another cycle:

1. Copy an existing cycle file and rename it, such as `cycle-5.json`.
2. Edit its rebirth requirements.
3. Add the filename to the end of the `cycles` array in `index.json`.

The website builds its cycle selector from `index.json`. Super Rebirth automatically advances through every listed cycle and wraps from the final cycle back to Cycle 1.
