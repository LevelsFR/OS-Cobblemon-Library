# API overview

OS Cobblemon Library keeps its public surface intentionally small and focused on
reusable Cobblemon integration.

## Pokémon

### `PokemonIdentity`

Canonical species/form identity, aspects, marks and Alpha compatibility.

Typical uses:

- stable namespaced species IDs
- form detection
- aspect checks
- mark checks
- Alpha checks
- immutable identity snapshots

### `PokemonMatcher`

Immutable reusable matcher built on Cobblemon's native `PokemonProperties`.

Adds recurring constraints that are not already convenient in the native
property syntax:

- Alpha
- aspects
- marks
- labels
- native size categories

Implements `Predicate<Pokemon>`, so it can be passed directly to storage
queries and Java collection APIs.

### `PokemonSpeciesResolver`

Namespace-aware species lookup.

Bare IDs default to the Cobblemon namespace while addon namespaces are
preserved.

### `PokemonCreation`

Command-free creation and spawning through Cobblemon's native property API.

Use it when a mod needs to:

- parse Pokémon properties
- create a `Pokemon`
- create a `PokemonEntity`
- spawn a Pokémon directly into a server level

### `PokemonData`

Namespaced persistent data for a Pokémon.

- reads return a defensive copy
- updates replace the section and call Cobblemon's change notification
- removal also notifies Cobblemon
- codec-backed reads use defaults for missing sections and report invalid data
  through `DataResult`
- accepts either string keys or namespaced `ResourceLocation` keys

Use a key owned by the consuming mod, for example `examplemod:quest_state`:

```java
PokemonData.update(pokemon, "examplemod:quest_state", data -> {
    data.putBoolean("completed", true);
    data.putInt("attempts", data.getInt("attempts") + 1);
});

boolean completed = PokemonData.read(pokemon, "examplemod:quest_state")
        .map(data -> data.getBoolean("completed"))
        .orElse(false);
```

### `PokemonIVs`

Natural and effective IV inspection.

Includes:

- natural IV values
- Hyper Trained effective values
- perfect IV counts
- IV totals
- minimum guaranteed perfect natural IVs

### `PokemonEVs`

Reads immutable snapshots and totals from Cobblemon's registered permanent
stats. Source-aware additions delegate to Cobblemon's EV API, so its limits and
EV pre/post events remain in effect.

### `PokemonSnapshot` and `PokemonBalls`

`PokemonSnapshot` copies commonly displayed identity, aspect, name, caught-ball,
level, HP and persistent-status values. `PokemonBalls` resolves Cobblemon ball
IDs and translated item names from ball definitions or item stacks.

### `PokemonAbilities`

Classifies the active ability as:

- common
- hidden
- forced
- unknown

It uses Cobblemon's ability-pool coordinates before falling back to template
matching.

### `PokemonTypes`

Current-form type inspection and matching. `FormData` overloads read a resolved form's types without constructing a Pokémon.

### `PokemonLabels`

Generic access to data-driven Cobblemon form labels without hard-coding category
semantics.

`FormData` overloads support spawn-definition matching without creating a Pokémon.

### `PokemonSize`

Native size helpers for:

- `PokemonSizeCategory` access and matching
- Cobblemon size-category translation keys
- safe positive scale modifiers
- safe positive effective scale values
- `PokemonEntity` overloads

Invalid, non-finite or non-positive scale values fall back to `1.0F`.

## Entities

### `PokemonEntities`

Read-only bridge helpers for recurring `PokemonEntity` integrations.

Includes:

- underlying `Pokemon` access
- stable Pokémon UUID access
- immutable identity snapshots
- owner UUID inspection
- battle, busy and evolution state inspection
- alive/present checks
- `nearestPlayerDistanceSquared`, a server-thread query cached per entity for
  the current server tick
- direct `Predicate<Pokemon>` and `PokemonMatcher` matching

The entity API intentionally does not wrap movement, AI, navigation, despawning
or persistence behavior.

`nearestPlayerDistanceSquared` returns `Double.MAX_VALUE` outside a server
level or when that level has no players. Fabric and NeoForge clear the cache
automatically when the server stops. Custom lifecycle integrations can call
`clearNearestPlayerDistanceCache()` directly.

## Storage

### `PokemonStorage`

Shared Party and PC access.

Includes:

- direct Party/PC access
- UUID lookup
- party slot lookup
- immutable membership snapshots
- slot-preserving value snapshots
- store-change subscriptions
- predicate queries
- predicate counts

Queries accept any `Predicate<Pokemon>`, including `PokemonMatcher`.

### `ClientPokemonStorage`

Client-only lookup and immutable membership snapshots for Cobblemon's local
party.

## Events

### `CobblemonEventHooks`

Java-friendly subscriptions for frequently reused Cobblemon events.

Convenience hooks cover:

- capture rate, calculated capture and completed capture
- evolution eligibility checks, accepted evolution and completed evolution
- battle start, victory, end, faint, flee and gimmick instructions
- Pokémon send, recall, healing and fainting
- Pokémon aspects and Pokédex pre/post changes
- Pokémon held-item and cosmetic-item swaps (pre/post)
- Pokémon entity save/load/save-to-world and Cobblemon Pokémon spawning
- hatching, fossil revival, trade, release, nickname, level-up and experience changes

The class intentionally does not mirror every event in `CobblemonEvents`.

### `EventSubscriptionGroup`

Tracks multiple Cobblemon subscriptions and unsubscribes them together.

Useful for reloadable systems, optional features and lifecycle-safe event
registration.

## Battles

### `BattleInspector`

Read-only battle helpers for:

- wild / trainer / PvP classification
- actor filtering
- player UUIDs
- underlying Pokémon
- fainted Pokémon events
- victory winners and losers
- battle-end outcomes, including captures and forfeits

The library hides `BattlePokemon` from common consumer use where practical.

### `BattleKind`

High-level battle classification:

- `WILD`
- `TRAINER`
- `PVP`
- `OTHER`

### Battle weather support

`BattleWeatherInitializer` accepts a `BattleStartedEvent.Pre` event and an
`InitialBattleWeather` value. It is available on the verified Cobblemon
`1.8.2+1.21.1`, `1.8.3+1.21.1` and `1.8.4+1.21.1` runtimes and reports whether the hook is
ready through `isAvailable()`. Unsupported runtime versions fail closed.
Showdown applies the baseline before player entry and startup abilities.

`BattleWeatherController.queueAmbientWeather` queues one world-derived
weather synchronization attempt during an active battle. Moves and abilities
can take over matching ambient weather with Showdown's native source and
duration. Requeue the latest ambient state after native weather clears. Use
`AmbientBattleWeather` for clear, rain, snow or sandstorm. The request return
value confirms queuing, not simulator application. This bridge is verified
for Cobblemon `1.8.2+1.21.1`, `1.8.3+1.21.1` and `1.8.4+1.21.1`.

## Pokédex

### `PokedexQueries` and `ClientPokedexQueries`

Read-only Pokédex helpers for:

- species seen/caught progress
- form progress
- aspects
- shiny-state knowledge
- global counts and percentages
- individual Pokédex counts and percentages
- immutable snapshots of species, known aspects, registered form progress and
  shiny states

`ClientPokedexQueries` reads the Pokédex synchronized to the local player and
is client-only.

## Spawning

### `SpawnModifiers` and `SpawnModifier`

Register immutable, server-local modifiers for the weight of Cobblemon natural
spawn details. A modifier combines a namespaced ID and source, a global,
dimension or player scope, a declarative `SpawnFilter`, a finite positive
multiplier, a stacking policy and an optional server-tick duration.

### `SpawnFilter` and `SpawnCandidate`

Filter by types, species, exact forms, resolved spawn-property aspects, native
form labels and buckets; exclusions are available for species, forms, aspects
and labels. `SpawnCandidate` contains a read-only profile of the spawn
definition's known attributes and possible forms. If the form is ambiguous,
form-sensitive criteria must match every possible form.

### Stacking, lifecycle and capabilities

`SpawnStackingPolicy` provides default `MAX` and explicit `multiplicativeCapped`
rules. `SpawnModifierHandle` is generation-safe and `SpawnModifierSnapshot` is
immutable. `SpawnModifiers.capabilities()` reports whether the Cobblemon
detector was installed, the loaded Cobblemon version, whether form data is
available and which scopes this runtime supports.

The detector changes only candidate weights after native eligibility checks.
It does not affect bucket weights, inject candidates, create Pokémon or alter
Poké Snacks. See [SPAWNING.md](SPAWNING.md) for Java examples and selection
semantics.

## Internal package

Anything under:

```text
com.ourstory.oscobblemon.internal
```

is not part of the supported public API and should not be used by consuming
mods.
