package com.ourstory.oscobblemon.internal.mixin;

import com.ourstory.oscobblemon.internal.BattleWeatherHookStatus;
import com.cobblemon.mod.common.battles.runner.graal.GraalShowdownService;
import com.ourstory.oscobblemon.internal.BattleWeatherRequests;
import org.spongepowered.asm.mixin.Mixin;
import org.spongepowered.asm.mixin.injection.At;
import org.spongepowered.asm.mixin.injection.Inject;
import org.spongepowered.asm.mixin.injection.ModifyArgs;
import org.spongepowered.asm.mixin.injection.callback.CallbackInfo;
import org.spongepowered.asm.mixin.injection.invoke.arg.Args;

import java.lang.reflect.Field;
import java.lang.reflect.Method;
import java.util.Arrays;
import java.util.UUID;

/** Cobblemon 1.8.2–1.8.4-only adapter for its bundled Showdown stream. */
@Mixin(value = GraalShowdownService.class, remap = false)
public abstract class GraalShowdownServiceMixin {
    private static final String INSTALL_SCRIPT = """
            (() => {
              const BattleStream = require('./sim/battle-stream').BattleStream;
              const Field = require('./sim/field').Field;
              if (!BattleStream?.prototype || !Field?.prototype ||
                  typeof BattleStream.prototype._writeLine !== 'function' ||
                  typeof Field.prototype.setWeather !== 'function') return false;
              const prototype = BattleStream.prototype;
              if (prototype.__osclAmbientWeatherInstalled) return true;

              const saveEventContext = battle => {
                // Showdown restores its parent event only when its callbacks return.
                const {effect, effectState, event, eventDepth} = battle;
                return () => {
                  battle.effect = effect;
                  battle.effectState = effectState;
                  battle.event = event;
                  battle.eventDepth = eventDepth;
                };
              };

              const nativeSetWeather = Field.prototype.setWeather;
              Field.prototype.setWeather = function(...args) {
                if (!this.weatherState?.osclAmbient || this.weather !== this.battle.dex.conditions.get(args[0]).id) {
                  return nativeSetWeather.apply(this, args);
                }

                // Yield an ambient duplicate to the native setter, including its source, duration and event checks.
                const previousWeather = this.weather;
                const previousState = this.weatherState;
                const battle = this.battle;
                const logLength = battle.log.length;
                const restoreEventContext = saveEventContext(battle);
                this.weather = '';
                this.weatherState = {id: ''};
                let applied = false;
                try {
                  const result = nativeSetWeather.apply(this, args);
                  applied = !!result;
                  return result;
                } catch (error) {
                  battle.log.length = logLength;
                  // A thrown error would bypass cleanup in the calling move or ability event.
                  console.error('OSCL could not apply matching native battle weather:', error);
                  return false;
                } finally {
                  if (!applied) {
                    this.weather = previousWeather;
                    this.weatherState = previousState;
                    restoreEventContext();
                  }
                }
              };

              const originalWriteLine = prototype._writeLine;
              prototype._writeLine = function(type, message) {
                if (type !== 'osclweather') {
                  return originalWriteLine.call(this, type, message);
                }
                const battle = this.battle;
                if (!battle || battle.ended || !battle.field) return;
                const field = battle.field;
                if (!field.weatherState || (field.weather && !field.weatherState.osclAmbient)) return;

                const weatherId = String(message || '').trim().toLowerCase();
                const clearing = weatherId === 'none';
                const condition = clearing ? null : battle.dex.conditions.get(weatherId);
                if (clearing ? !field.weather : condition.effectType !== 'Weather' || field.weather === condition.id) {
                  return;
                }

                const previousWeather = field.weather;
                const previousState = field.weatherState;
                const logLength = battle.log.length;
                const restoreEventContext = saveEventContext(battle);
                let applied = false;
                try {
                  if (previousWeather) {
                    battle.singleEvent('FieldEnd', field.getWeather(), previousState, field);
                  }
                  field.weather = clearing ? '' : condition.id;
                  field.weatherState = clearing ? {id: ''} : {id: condition.id, duration: 0, osclAmbient: true};
                  if (!clearing && !battle.singleEvent('FieldStart', condition, field.weatherState, field, null, battle.effect)) {
                    return;
                  }
                  // Showdown's event traversal requires all sides, even if none has an active Pokémon yet.
                  if (battle.started) battle.eachEvent('WeatherChange');
                  applied = true;
                } catch (error) {
                  console.error('OSCL could not apply ambient battle weather:', error);
                } finally {
                  if (!applied) {
                    field.weather = previousWeather;
                    field.weatherState = previousState;
                    battle.log.length = logLength;
                    restoreEventContext();
                  }
                }
              };
              Object.defineProperty(prototype, '__osclAmbientWeatherInstalled', {value: true});
              return true;
            })()
            """;

    @Inject(method = "boot()V", at = @At("TAIL"), remap = false)
    private void oscl$installWeatherCommand(CallbackInfo callbackInfo) {
        boolean installed = installShowdownPatch(this);
        BattleWeatherHookStatus.markBootPatchInstalled(installed);
        System.getLogger("os_cobblemon_library").log(
                installed ? System.Logger.Level.INFO : System.Logger.Level.ERROR,
                installed
                        ? "Installed the Cobblemon 1.8.2–1.8.4 ambient battle weather hook"
                        : "Cobblemon 1.8.2–1.8.4 ambient battle weather hook is unavailable"
        );
    }

    @ModifyArgs(
            method = "startBattle(Lcom/cobblemon/mod/common/api/battles/model/PokemonBattle;[Ljava/lang/String;)V",
            at = @At(
                    value = "INVOKE",
                    // NeoForge relocates Graal; Fabric keeps its original package.
                    target = "execute",
                    remap = false
            ),
            remap = false,
            allow = 1
    )
    private void oscl$addInitialWeather(Args call) {
        Object[] invocation = call.get(0);
        if (invocation == null || invocation.length < 3
                || !(invocation[1] instanceof String battleId)
                || !(invocation[2] instanceof String[] messages)) {
            return;
        }

        String weatherId = BattleWeatherRequests.consume(UUID.fromString(battleId));
        if (weatherId == null) {
            return;
        }
        int startIndex = -1;
        for (int index = 0; index < messages.length; index++) {
            if (messages[index].startsWith(">start ")) {
                startIndex = index;
                break;
            }
        }
        if (startIndex < 0) {
            return;
        }

        String[] updatedMessages = new String[messages.length + 1];
        System.arraycopy(messages, 0, updatedMessages, 0, startIndex + 1);
        updatedMessages[startIndex + 1] = ">osclweather " + weatherId;
        System.arraycopy(
                messages, startIndex + 1,
                updatedMessages, startIndex + 2,
                messages.length - startIndex - 1
        );
        Object[] updatedInvocation = Arrays.copyOf(invocation, invocation.length);
        updatedInvocation[2] = updatedMessages;
        call.set(0, updatedInvocation);
    }

    private static boolean installShowdownPatch(Object service) {
        try {
            Field contextField = service.getClass().getDeclaredField("context");
            contextField.setAccessible(true);
            Object context = contextField.get(service);
            Method eval = context.getClass().getMethod("eval", String.class, CharSequence.class);
            Object result = eval.invoke(context, "js", INSTALL_SCRIPT);
            Method asBoolean = result.getClass().getMethod("asBoolean");
            return Boolean.TRUE.equals(asBoolean.invoke(result));
        } catch (ReflectiveOperationException | RuntimeException exception) {
            System.getLogger("os_cobblemon_library").log(
                    System.Logger.Level.ERROR,
                    "Unable to install the Cobblemon 1.8.2–1.8.4 ambient battle weather hook",
                    exception
            );
            return false;
        }
    }
}
