package com.ourstory.oscobblemon.battle;

import com.cobblemon.mod.common.api.events.battles.BattleStartedEvent;
import com.ourstory.oscobblemon.internal.BattleWeatherHookStatus;
import com.ourstory.oscobblemon.internal.BattleWeatherRequests;

import java.util.Objects;

/**
 * Queues a one-time Showdown weather baseline before player registration and
 * startup abilities. The compatibility hook targets Cobblemon 1.8.2 through 1.8.4.
 */
public final class BattleWeatherInitializer {
    private BattleWeatherInitializer() {
    }

    /** {@return whether the verified runtime hook is installed and ready} */
    public static boolean isAvailable() {
        return BattleWeatherHookStatus.isAvailable();
    }

    /**
     * Queues an initial field weather for this pre-start event. Call from a
     * {@link BattleStartedEvent.Pre} subscriber. Showdown gives weather from
     * moves and abilities priority over the baseline, including matching weather.
     *
     * @param event the pre-start event for the battle
     * @param weather the ambient weather to queue
     * @return {@code true} when queued, or {@code false} when the runtime hook
     *         is unavailable for the installed Cobblemon version
     */
    public static boolean setInitialWeather(
            BattleStartedEvent.Pre event,
            InitialBattleWeather weather
    ) {
        Objects.requireNonNull(event, "event");
        Objects.requireNonNull(weather, "weather");
        if (!isAvailable()) {
            return false;
        }
        BattleWeatherRequests.queue(event.getBattle(), weather);
        return true;
    }
}
