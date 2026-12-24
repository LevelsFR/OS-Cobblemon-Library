# Updating for a new Cobblemon version

OS Cobblemon Library is intended to absorb repeated Cobblemon API migrations in
one place.

When Cobblemon updates, validate the library before migrating consuming mods.

## Cobblemon 1.8.2

Cobblemon 1.8.2 adds the public `BATTLE_ENDED` event and its
`BattleEndedEvent` payload. It covers every conclusion, including capture,
forfeit, fleeing and stopping without a winner. Use this event for general
battle completion; `BATTLE_VICTORY` remains useful when only wins matter.

The event's battle winner and loser lists are populated for victory, capture
and forfeit results. `BattleInspector` now exposes immutable actor snapshots
and player UUID queries for those outcomes. The library also provides a fossil
revival hook; Cobblemon 1.8.2 fixes the event ordering that could previously
leave the revived Pokémon without its entity link.

Other 1.8.2 additions such as evolution-tree display metadata, the `negate`
evolution requirement and extra Molang struct fields are native datapack or
Molang features. They do not require another Java-facing library adapter.

## Cobblemon 1.8.4

Library version 1.5.1 extended the exact-version-gated initial and active
battle-weather bridge to `1.8.4+1.21.1`. Version 1.5.2 fixes Fabric version
detection and the initial mixin target across both loaders, and safely disables
the bridge for unknown Cobblemon versions. It remains enabled only for the
verified `1.8.2+1.21.1`, `1.8.3+1.21.1` and `1.8.4+1.21.1` builds.

OSCL 1.7.1 pins the compile dependency to Cobblemon 1.8.4 and loader metadata allows
`>=1.8.2 <1.8.5`. CI builds both loaders and runs the common tests against all
three releases. The 1.7.1 distribution JARs passed the dedicated-server Showdown
weather regression on Fabric and NeoForge for all three releases. See the
[battle guide](BATTLE.md) for the weather regression.

OSCL 1.7 adds a natural spawn-weight integration through Cobblemon's public
`SpawningInfluenceDetector` extension. The detector, `SpawningInfluence`,
`PlayerSpawner`, position-weight and `FlatSelector` source contracts are
byte-identical in the 1.8.2, 1.8.3 and 1.8.4 source artifacts. `Spawner.kt`
changes its start-position check to equivalent explicit early returns in
1.8.4; the native eligibility and selection order used by OSCL are unchanged.
See [the v1.7 source audit](COBBLEMON_1_7_SPAWNING_AUDIT.md).

### OSCL 1.7.1 consumer API audit addendum

A read-only source scan found these active consumers: OSWeather-x-Cobblemon,
CatchIndicator, CobbleCapsule, CobblemonHomeStead, CobblemonLeaderboard,
CobblemonPokeSnacksControls, CobblemonQoLSuite, CobblemonXPOverhaul, CRCORE,
InspectMC, Rustling Spots Starfall and Rustling Spots Team Rocket. Their
production sources do not import `com.ourstory.oscobblemon.internal`.
OSWeather-x-Cobblemon 1.2.0 calls the public battle weather initializer,
inspector and controller APIs (`BattleWeatherInitializer.isAvailable` and
`setInitialWeather`, `BattleInspector.playerIds` and `actors`, and
`BattleWeatherController.isAvailable` and `queueAmbientWeather`) plus the
`CobblemonEventHooks` battle-start and battle-end hooks. Spawn Modifier consumer
integrations use the public detector, influence, player UUID, spawn percentage
and Pokémon detail boundaries below.

`javap -p -s` inspection of the actual Cobblemon runtime JARs for Fabric and
NeoForge on 1.8.2, 1.8.3 and 1.8.4 confirmed these signatures in all six JARs:

```text
GraalShowdownService.boot()V
GraalShowdownService.startBattle(PokemonBattle, String[])V
SpawningInfluenceDetector.getDetectors(): Set
SpawningInfluenceDetector.detectFromInput(Spawner, SpawningZoneInput): List
SpawningInfluenceDetector.detectFromBlock(ServerLevel, BlockPos, BlockState): List
SpawningInfluence.affectWeight(SpawnDetail, SpawnablePosition, float): float
PlayerSpawner.getUuid(): UUID
SpawnDetail.getPercentage(): float
PokemonSpawnDetail.getPokemon(): PokemonProperties
PokemonHerdSpawnDetail.getHerdablePokemon(): List
```

The Minecraft type descriptor for `detectFromBlock` is loader-mapped. The
same six JARs also confirm `PokemonBattle.getBattleId(): UUID`,
`getStarted(): boolean`, `getEnded(): boolean` and
`getShowdownMessages(): List<String>`, `BattleRegistry.getBattle(UUID):
PokemonBattle`, `EntityBackedBattleActor.getEntity()` and the battle-event
`getBattle(): PokemonBattle`. `getEntity()` returns the loader-mapped
`net.minecraft.class_1309` on Fabric and `LivingEntity` on NeoForge. The
existing CI matrix builds both loaders and runs common tests against all three
versions; the ASM regression checks the exact `startBattle(PokemonBattle,
String[])V` method and its single targeted `execute` call. OSWeather's
`osweather-api-contract` is compile-only in `common`. Its available 1.2.0
Fabric and NeoForge runtime JARs omit `com/ourstory/osweather/`, and locally
inspected consumer runtime JARs omit `com/ourstory/oscobblemon/`. This audit
records JAR signature and compile-matrix evidence, not a consumer runtime or
gameplay test.

## Cobblemon 1.8.3 (historical 1.4.1 compatibility notes)

The following version pins and range describe the 1.4.1 release.

Library version 1.4.1 keeps compatibility with Cobblemon 1.8.2 and adds the
verified `1.8.3+1.21.1` runtime to the initial and active battle-weather
bridge. The mixin plugin enables that integration only for the exact verified
versions `1.8.2+1.21.1` and `1.8.3+1.21.1`; other versions fail closed.

The Gradle dependency is pinned to Cobblemon 1.8.3 while loader metadata allows
the supported range `>=1.8.2 <1.8.4`. Recheck both the runtime compatibility
gate and the Fabric and NeoForge builds when changing this range.
CI builds both loaders against Cobblemon 1.8.2 and 1.8.3 and runs the common
module's regression tests for each dependency version.
The EV helper delegates additions to Cobblemon's source-aware `EVs.add` API,
and the evolution hook wraps `EVOLUTION_TESTED`; both APIs are present in the
1.8.2 and 1.8.3 source artifacts.

## 1. Update dependency versions

Start with `gradle.properties`:

- Cobblemon
- Fabric loader
- Fabric API
- Fabric Language Kotlin
- NeoForge
- Kotlin for Forge when needed

Keep Java and Minecraft versions aligned with the targeted Cobblemon release.

## 2. Build the full multi-loader project

```powershell
.\gradlew.bat clean build
```

On Windows, if an Architectury transform JAR becomes locked:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\rebuild-windows.ps1
```

Both Fabric and NeoForge must compile before a compatibility line is considered
valid.

## 3. Verify compatibility boundaries

Review these areas first because they intentionally sit close to Cobblemon API
surfaces.

### Pokémon properties and spawning

Check:

- `PokemonProperties`
- property parsing
- `PokemonEntity` creation
- direct world spawning
- spawn bounds and initialization behavior

Relevant library class:

```text
PokemonCreation
```

### Species and forms

Check:

- species registry lookup
- resource identifiers
- standard form behavior
- form-only identifiers
- labels

Relevant classes:

```text
PokemonIdentity
PokemonSpeciesResolver
PokemonLabels
```

### Storage

Check:

- `PlayerPartyStore`
- `PCStore`
- UUID lookup
- party slot access
- storage manager entry points

Relevant class:

```text
PokemonStorage
```

### Events

Compare `CobblemonEvents` names and event payload types.

Relevant classes:

```text
CobblemonEventHooks
EventSubscriptionGroup
```

Do not automatically wrap every newly added Cobblemon event. Add convenience
hooks only when they are reused or provide a useful compatibility boundary.

### Battles

Check:

- `PokemonBattle`
- PvW / PvN / PvP flags
- actor types
- `BattlePokemon`
- faint and victory event payloads

Relevant classes:

```text
BattleInspector
BattleKind
```

### Pokédex

Check:

- `PokedexManager`
- `PokedexEntryProgress`
- species/form records
- Pokédex value calculators

Relevant class:

```text
PokedexQueries
```

Pay particular attention to enum renames. For example, Cobblemon 1.8 uses
`UNREGISTERED`, `SEEN` and `OWNED` for Pokédex progress.

Client Pokédex and party data are separate read paths from the server stores.
The library's client helpers target `ClientPokedexManager` and `ClientParty`;
keep those classes in client-only call paths. In the 1.8.2 source, incremental
Pokédex packets update the client manager directly and do not expose a public
client update observable. Server `PokemonStore` exposes
`getAnyChangeObservable()`, which signals save-worthy store and Pokémon
changes; it does not include the changed Pokémon UUID. `ClientParty` has no
matching observable, so do not infer client invalidation from server gain or
release events.

Poké Ball IDs come from Cobblemon's `PokeBall.name`; item display names come
from the ball item's translated name component. Keep rendering in consumers.

### IVs and abilities

Check:

- IV and Hyper Training storage
- permanent stat provider
- ability pool priority/index behavior
- hidden ability type representation

Relevant classes:

```text
PokemonIVs
PokemonAbilities
```

### Persistent Pokémon data

When changing the Cobblemon version, re-check `Pokemon.persistentData` and
`Pokemon.onChange(...)`. Codec-backed values use Minecraft `DynamicOps<Tag>`;
registry-aware codecs need registry-aware operations rather than the default
`NbtOps`.

## 4. Re-run local Maven publishing

After the library builds:

```powershell
powershell -ExecutionPolicy Bypass -File .\scripts\publish-local.ps1
```

Then validate one or two consuming mods against the updated snapshot before
migrating the rest.

## 5. Create a new Minecraft compatibility line when needed

A Cobblemon patch or minor update on the same Minecraft version does not
automatically require a new branch.

Create a new compatibility line when the Minecraft version changes or when
maintaining both targets in one branch would require excessive version-specific
conditionals.
