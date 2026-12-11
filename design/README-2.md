# Plan a trip: design reference

Source of the approved "Plan a trip" design, exported from the design canvas.
These are REFERENCE files, not code to copy as-is.

- `plan-desktop.dc.html`: desktop page, all 4 states (idle, listening, clarify, planning to plan view)
- `plan-mobile.dc.html`: phone layout (390 px) with the bottom-sheet composer

How to read them:
- Markup inside `<x-dc>` is the layout. `{{ name }}` = a value computed in the script at the bottom.
- `<sc-if value="{{ x }}">` = show when x is true. `<sc-for list="{{ items }}" as="it">` = repeat per item.
- The `class Component` script holds the sample data, state machine and click handlers. Read it to see the behaviour.
- All prices, flights, hotels and weather are SAMPLE data.

Structure and behaviour come from these files.
Theme, components, micro-interactions and animations come from the EXISTING site, not from these files.
