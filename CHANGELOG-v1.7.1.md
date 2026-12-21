# OS Cobblemon Library v1.7.1

## Changes

- Minecraft 1.21.1, Java 21 and Cobblemon 1.8.2 through 1.8.4 on Fabric and NeoForge. Existing public APIs remain compatible.

## Fixes

- Fixed ambient battle weather so Showdown sets it before players enter and starting abilities activate.
- Fixed moves and abilities that match the ambient weather so they can take over with their normal source, duration and priority, including held items that extend weather.
- Fixed battle interruptions after a weather error by restoring the previous weather and event context so turns and battle startup can finish.
