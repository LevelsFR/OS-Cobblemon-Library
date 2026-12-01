package com.ourstory.oscobblemon.battle;

import com.cobblemon.mod.common.api.battles.model.PokemonBattle;
import com.ourstory.oscobblemon.internal.BattleWeatherHookStatus;

import java.util.Objects;

/** Version-gated bridge for synchronizing world-derived weather with a battle. */
public final class BattleWeatherController {
    private BattleWeatherController() {
    }

    /** {@return whether the Cobblemon-version-specific bridge is installed} */
    public static boolean isAvailable() {
        return BattleWeatherHookStatus.isAvailable();
    }

    /**
     * Queues one world-weather synchronization attempt for an active battle.
     * A move or ability can take control of matching ambient weather using
     * Showdown's native rules. Retry the latest ambient state after Cobblemon
     * reports that the move- or ability-controlled weather has cleared.
     *
     * <p>Call on the Minecraft server thread. Showdown decides whether to apply
     * the queued request.</p>
     *
     * @param battle the active battle to update
     * @param weather the ambient weather to queue
     * @return {@code true} when queued, or {@code false} if the hook is
     *         unavailable or the battle has not started or has ended
     */
    public static boolean queueAmbientWeather(
            PokemonBattle battle,
            AmbientBattleWeather weather
    ) {
        Objects.requireNonNull(battle, "battle");
        Objects.requireNonNull(weather, "weather");
        if (!isAvailable() || !battle.getStarted() || battle.getEnded()) {
            return false;
        }
        battle.writeShowdownAction(">osclweather " + weather.showdownId());
        return true;
    }
}
