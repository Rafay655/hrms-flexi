# Shared UI theme conventions

Use these global tokens for every new or revised screen. Keep existing product behavior unchanged when applying a visual update.

- Font family: `font-sidebar`, mapped to the global Poppins variable in `app/globals.css`. Do not name fonts in component inline styles.
- Brand palette: `brand-*` utilities backed by `--brand-*` in globals.css. Prefer semantic `primary`, `accent`, `background`, `foreground`, `muted`, `border`, `popover`, and `destructive` pairs for normal UI surfaces and states.
- Destructive actions use `bg-destructive text-destructive-foreground`; soft errors use destructive opacity utilities rather than hardcoded reds.
- Shared listing typography: `--data-table-body-size`, `--data-table-detail-size`, and `--ui-control-size` in `app/table-theme.css`.
- Use ListingPage, ListingToolbar, ListingTable, ListingPagination, ListingActions and AppLoader. They inherit global font/color tokens.
- Avoid raw hex/RGB colors in touched screens. For charts needing a string, use CSS variable references instead of duplicated palette constants.

The sessions listing and its confirmation/details dialogs follow this convention. The shared listing component now uses global semantic colors and size variables; existing module-specific styling elsewhere has not been bulk rewritten.
