# Battle helpers

The `battle` package centralizes common read-only battle inspection.

## Classification

```java
BattleKind kind = BattleInspector.kind(battle);

if (BattleInspector.isTrainer(battle)) {
    // Player versus NPC trainer battle.
}
```

The classification uses Cobblemon's own battle flags:

- `WILD`: player versus wild Pokémon
- `TRAINER`: player versus NPC
- `PVP`: player actors on both sides
- `OTHER`: mixed or custom battle layouts

## Actors

```java
List<BattleActor> players = BattleInspector.playerActors(battle);
List<BattleActor> npcs = BattleInspector.npcActors(battle);
List<BattleActor> wild = BattleInspector.wildActors(battle);
```

You can also filter with any `ActorType`.

## Player UUIDs

```java
Set<UUID> players = BattleInspector.playerIds(battle);
boolean participating = BattleInspector.containsPlayer(battle, playerId);
```

Duplicate UUIDs are removed while preserving first-seen battle order.

## Pokémon

```java
List<Pokemon> all = BattleInspector.pokemon(battle);
List<Pokemon> wildPokemon = BattleInspector.pokemon(battle, ActorType.WILD);
```

Cobblemon currently stores battle participants in an internal `BattlePokemon`
wrapper. The library keeps that wrapper behind `BattleInspector` and exposes
normal `Pokemon` objects instead, giving consuming mods a smaller migration
surface when battle internals change.

## Initial battle weather

`BattleWeatherInitializer` lets a `BattleStartedEvent.Pre` subscriber set one
initial Showdown field weather before player entry and startup abilities run:

```java
if (BattleWeatherInitializer.isAvailable()) {
    boolean queued = BattleWeatherInitializer.setInitialWeather(
            event, InitialBattleWeather.RAIN);
}
```

The initializer is available only with Cobblemon `1.8.2+1.21.1`, `1.8.3+1.21.1` and `1.8.4+1.21.1`, where the
version-specific bridge is verified. It returns `false` on other versions or
when the runtime bridge did not install. Showdown records the source-less
baseline before the separate player commands used by Cobblemon. The bridge
only dispatches WeatherChange to active Pokémon after Showdown starts the
battle. If player setup has already installed native weather, that weather
keeps control. The initializer applies the baseline once.

## Ambient weather during battle

`BattleWeatherController` can queue later world-weather changes for an active
battle. The update is applied only while the current field weather is the
library's ambient state or the battle has no weather. A weather effect started
by a battle move or ability keeps priority. When a move or ability requests
the same weather as the ambient baseline, Showdown handles the transition
through its native setter. This preserves the source, weather extenders,
ability checks and subsequent native duplicate rules. Cloud Nine and Air Lock
still suppress weather effects while the field condition remains set.

A failed ambient update or matching native takeover restores the previous
field and Showdown event context. Native refusals keep their normal battle
messages. When a callback throws, the bridge logs the error and lets the
current turn or battle startup finish without announcing the failed weather.

The caller should retry its latest ambient snapshot after Cobblemon reports
that weather has cleared. The bridge keeps no deferred ambient request.

```java
BattleWeatherController.queueAmbientWeather(
        battle,
        AmbientBattleWeather.RAIN);
```

Use `AmbientBattleWeather.CLEAR` when the sampled world no longer contributes
battle weather. Supported ambient values are clear, rain, snow and sandstorm.
The update is written into Showdown's normal battle stream, so Cobblemon sees
its resulting weather record and executes the corresponding battle mechanics.
The API is version-gated to the verified Cobblemon `1.8.2+1.21.1`, `1.8.3+1.21.1` and `1.8.4+1.21.1` runtimes and
returns whether the request was queued; the simulator may ignore it while a
move- or ability-controlled weather is active.

### Showdown regression check

Extract data/cobblemon/showdown.zip from each Cobblemon JAR, then extract that
archive to a directory. Run this command against those directories with Node.js.

```bash
node common/src/test/js/battle-weather.cjs \
  common/src/main/java/com/ourstory/oscobblemon/internal/mixin/GraalShowdownServiceMixin.java \
  /path/to/showdown-1.8.2 /path/to/showdown-1.8.3 /path/to/showdown-1.8.4
```

The check compares native weather ownership, duration and source changes with
and without a world baseline. It also exercises partial and alternative setup,
battle isolation, interruption, callback failures and ambient resubmission.

## Battle events

The inspector also unwraps common event payloads so feature code does not need
to depend directly on Cobblemon's internal `BattlePokemon` wrapper.

Fainted Pokémon:

```java
Pokemon defeated = BattleInspector.faintedPokemon(event);
```

Victory participants:

```java
Set<UUID> winners = BattleInspector.winningPlayerIds(event);
Set<UUID> losers = BattleInspector.losingPlayerIds(event);

boolean won = BattleInspector.didPlayerWin(event, playerId);
```

Cobblemon 1.8.2 also provides `BattleEndedEvent`, which fires for every battle
conclusion. Its `BattleEndResult` distinguishes `VICTORY`, `CAPTURE`,
`FORFEIT`, `FLED` and `STOPPED`. Winner and loser snapshots are available for
victory, capture and forfeit results:

```java
List<BattleActor> winners = BattleInspector.winners(endedEvent);
Set<UUID> winningPlayers = BattleInspector.winningPlayerIds(endedEvent);
boolean didWin = BattleInspector.didPlayerWin(endedEvent, playerId);
```

Fleeing and stopped battles have no winner or loser actors.

Normal `Pokemon` instances can also be extracted from any battle-actor
collection:

```java
List<Pokemon> defeatedSide =
        BattleInspector.pokemon(event.getLosers());
```

This is intended for KO chains, progression, rewards, statistics and similar
features while keeping Cobblemon battle internals behind the library.
