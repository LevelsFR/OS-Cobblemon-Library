'use strict';

function verifyBattleWeather(load, installBridge) {
    const {BattleStream} = load('./sim/battle-stream');
    let assertions = 0;
    function check(condition, message) {
        assertions++;
        if (!condition) throw new Error(message);
    }
    function equal(actual, expected, message) {
        check(JSON.stringify(actual) === JSON.stringify(expected),
            message + '\nexpected ' + JSON.stringify(expected) + '\nactual   ' + JSON.stringify(actual));
    }
    function mon(species, ability, item = '') {
        return {
            species, ability, item, level: 50, nature: 'Serious',
            moves: ['raindance', 'sunnyday', 'splash'],
            movesInfo: [{pp: 5, maxPp: 5}, {pp: 5, maxPp: 5}, {pp: 40, maxPp: 40}],
        };
    }
    function newStream() {
        return new BattleStream({keepAlive: true, noCatch: true});
    }
    function write(stream, command) {
        stream._writeLines(command);
    }
    function ambient(stream, weather) {
        write(stream, '>osclweather ' + weather);
    }
    function player(team) {
        return {team: Array.isArray(team) ? team : [team]};
    }
    function setup(stream, options = {}) {
        write(stream, '>start ' + JSON.stringify({formatid: 'cobblemonsingles', seed: [1, 2, 3, 4], ...options}));
    }
    function join(stream, side, team) {
        write(stream, '>player ' + side + ' ' + JSON.stringify(player(team)));
    }
    function start(weather, left = mon('Pikachu', 'static'), right = mon('Eevee', 'runaway')) {
        const stream = newStream();
        setup(stream);
        if (weather) ambient(stream, weather);
        join(stream, 'p1', left);
        join(stream, 'p2', right);
        check(stream.battle.started, 'Showdown battle started');
        return stream;
    }
    function choose(stream, p1 = 'move 3', p2 = 'move 3') {
        write(stream, '>p1 ' + p1 + '\n>p2 ' + p2);
    }
    function state(stream) {
        const {field} = stream.battle;
        return [field.weather, field.effectiveWeather(), field.weatherState.duration ?? null,
            field.weatherState.source?.getSlot() ?? null, !!field.weatherState.osclAmbient];
    }
    function weatherLog(stream) {
        return stream.battle.log.filter(line => line.startsWith('|-weather|'));
    }
    function nativeResult(stream, weather, duration) {
        const result = state(stream);
        equal(result, [weather, weather, duration, 'p1a', false], 'native source and duration of ' + weather);
        return result;
    }

    function nativeScenarios(seedAmbient) {
        const results = [];
        for (const [species, ability, weather, item, baseline] of [
            ['Pelipper', 'drizzle', 'raindance', 'damprock', 'raindance'],
            ['Torkoal', 'drought', 'sunnyday', 'heatrock', 'raindance'],
            ['Abomasnow', 'snowwarning', 'snow', 'icyrock', 'snow'],
            ['Tyranitar', 'sandstream', 'sandstorm', 'smoothrock', 'sandstorm'],
        ]) {
            for (const heldItem of ['', item]) {
                const stream = start(seedAmbient ? baseline : null, mon(species, ability, heldItem));
                results.push(nativeResult(stream, weather, heldItem ? 8 : 5));
                check(weatherLog(stream).at(-1).includes('[from] ability:'), 'native ability attribution for ' + ability);
                if (seedAmbient) {
                    const log = weatherLog(stream);
                    ambient(stream, 'none');
                    ambient(stream, 'snow');
                    results.push(state(stream));
                    equal(weatherLog(stream), log, 'ambient clear and replacement cannot modify native ' + ability);
                } else {
                    results.push(state(stream));
                }
            }
        }

        for (const [move, weather, item] of [
            [1, 'raindance', 'damprock'], [2, 'sunnyday', 'heatrock'],
        ]) {
            for (const heldItem of ['', item]) {
                const stream = start(seedAmbient ? 'raindance' : null, mon('Pikachu', 'static', heldItem));
                choose(stream, 'move ' + move);
                results.push(nativeResult(stream, weather, heldItem ? 7 : 4));
                choose(stream, 'move ' + move);
                check(stream.battle.log.some(line => line.startsWith('|-fail|p1a:')), 'native duplicate move still fails');
                results.push(nativeResult(stream, weather, heldItem ? 6 : 3));
                for (let turn = 0; turn < (heldItem ? 6 : 3); turn++) choose(stream);
                equal(state(stream), ['', '', null, null, false], 'native weather expires without unsolicited ambient resume');
                if (seedAmbient) {
                    ambient(stream, 'snow');
                    equal(state(stream), ['snow', 'snow', 0, null, true], 'caller can resubmit ambient after native expiry');
                }
            }
        }

        for (const [species, ability] of [
            ['Kyogre', 'primordialsea'], ['Groudon', 'desolateland'], ['Rayquaza', 'deltastream'],
        ]) {
            const stream = start(seedAmbient ? 'raindance' : null,
                [mon(species, ability), mon('Pikachu', 'static')], [mon(species, ability), mon('Eevee', 'runaway')]);
            const owner = stream.battle.field.weatherState.source.side.id;
            const other = owner === 'p1' ? 'p2' : 'p1';
            equal(state(stream), [ability, ability, null, owner + 'a', false], 'native primal condition');
            choose(stream, 'move 1');
            equal(state(stream), [ability, ability, null, owner + 'a', false], 'ordinary move cannot replace primal');
            if (seedAmbient) {
                ambient(stream, 'none');
                ambient(stream, 'sandstorm');
                equal(state(stream), [ability, ability, null, owner + 'a', false], 'ambient cannot replace primal');
            }
            choose(stream, owner === 'p1' ? 'switch 2' : 'move 3', owner === 'p2' ? 'switch 2' : 'move 3');
            results.push(state(stream));
            equal(state(stream), [ability, ability, null, other + 'a', false], 'native primal source transfers');
            choose(stream, other === 'p1' ? 'switch 2' : 'move 3', other === 'p2' ? 'switch 2' : 'move 3');
            equal(state(stream), ['', '', null, null, false], 'last primal source clears the field');
            if (seedAmbient) {
                ambient(stream, 'sandstorm');
                equal(state(stream), ['sandstorm', 'sandstorm', 0, null, true], 'ambient resumes after primal clear');
            }
        }

        const switched = start(seedAmbient ? 'raindance' : null,
            [mon('Pikachu', 'static'), mon('Pelipper', 'drizzle', 'damprock')]);
        choose(switched, 'switch 2');
        results.push(nativeResult(switched, 'raindance', 7));
        equal(switched.battle.field.weatherState.source.species.id, 'pelipper',
            'mid-battle Drizzle takes ownership of ambient rain');

        for (const [species, ability] of [['Golduck', 'cloudnine'], ['Rayquaza', 'airlock']]) {
            const stream = start(seedAmbient ? 'raindance' : null,
                [mon(species, ability), mon('Pikachu', 'static')]);
            if (seedAmbient) {
                equal(state(stream), ['raindance', '', 0, null, true], ability + ' also suppresses ambient weather');
            }
            choose(stream, 'move 1');
            const suppressed = state(stream);
            equal(suppressed, ['raindance', '', 4, 'p1a', false], ability + ' suppresses the effect, not the field');
            if (seedAmbient) {
                ambient(stream, 'none');
                equal(state(stream), suppressed, 'suppressed native weather still owns the field');
            }
            choose(stream, 'switch 2');
            equal(state(stream).slice(0, 2), ['raindance', 'raindance'], 'switching lifts ' + ability);
        }
        return results;
    }

    const native = nativeScenarios(false);
    if (installBridge) check(installBridge(), 'hook installation succeeds and can be called twice');
    check(BattleStream.prototype.__osclAmbientWeatherInstalled, 'weather hook is installed');
    equal(nativeScenarios(true), native, 'native ownership, duration and transfer match unseeded Showdown');

    const incomplete = newStream();
    ambient(incomplete, 'raindance');
    check(!incomplete.battle, 'command before >start is ignored');
    setup(incomplete);
    ambient(incomplete, 'raindance');
    equal(weatherLog(incomplete), ['|-weather|RainDance'], 'baseline before sides is recorded once');
    check(!incomplete.battle.started && incomplete.battle.field.weather === 'raindance', 'partial startup keeps the baseline');
    join(incomplete, 'p1', mon('Pikachu', 'static'));
    ambient(incomplete, 'none');
    equal(weatherLog(incomplete), ['|-weather|RainDance', '|-weather|none'], 'ambient can be cleared before the final side');
    incomplete._writeEnd();

    const inline = newStream();
    setup(inline, {p1: player(mon('Torkoal', 'drought')), p2: player(mon('Eevee', 'runaway'))});
    ambient(inline, 'raindance');
    nativeResult(inline, 'sunnyday', 5);
    const inlineClear = newStream();
    setup(inlineClear, {p1: player(mon('Pikachu', 'static')), p2: player(mon('Eevee', 'runaway'))});
    ambient(inlineClear, 'raindance');
    equal(state(inlineClear), ['raindance', 'raindance', 0, null, true], 'inline player setup can receive a baseline');

    const preview = newStream();
    setup(preview, {format: {name: 'With Preview', mod: 'cobblemon', gameType: 'singles', ruleset: ['Team Preview']}});
    ambient(preview, 'raindance');
    join(preview, 'p1', [mon('Pelipper', 'drizzle'), mon('Pikachu', 'static')]);
    join(preview, 'p2', mon('Eevee', 'runaway'));
    check(preview.battle.requestState === 'teampreview', 'fixture entered team preview');
    equal(state(preview), ['raindance', 'raindance', 0, null, true], 'ambient field is intact during preview');
    choose(preview, 'team 12', 'team 1');
    nativeResult(preview, 'raindance', 5);

    const multi = newStream();
    setup(multi, {formatid: 'cobblemonmulti'});
    ambient(multi, 'sandstorm');
    join(multi, 'p4', mon('Eevee', 'runaway'));
    join(multi, 'p2', mon('Pikachu', 'static'));
    join(multi, 'p3', mon('Abomasnow', 'snowwarning'));
    check(!multi.battle.started && multi.battle.field.weather === 'sandstorm', 'four-side setup keeps pre-start weather');
    join(multi, 'p1', mon('Eevee', 'runaway'));
    check(multi.battle.started && state(multi)[0] === 'snow' && !state(multi)[4], 'four-side native startup takeover');

    const first = start('raindance');
    const second = start('sandstorm');
    equal(state(first), ['raindance', 'raindance', 0, null, true], 'startup baseline is retained through player setup');
    ambient(first, 'snow');
    equal(weatherLog(first).slice(-2), ['|-weather|none', '|-weather|Snow'], 'ambient replacement publishes its final weather');
    ambient(first, 'invalid');
    equal(state(first), ['snow', 'snow', 0, null, true], 'unsupported weather is ignored');
    equal(state(second), ['sandstorm', 'sandstorm', 0, null, true], 'simultaneous battle is isolated');
    write(first, '>forcetie');
    ambient(first, 'raindance');
    check(first.battle.ended && first.battle.field.weather === 'snow', 'ended battle ignores ambient commands');

    function dispatcherState(battle) {
        return [battle.effect, battle.effectState, battle.event, battle.eventDepth];
    }

    function expectDispatcherState(battle, before, message) {
        check(dispatcherState(battle).every((value, i) => value === before[i]), message);
    }

    function replaceFieldCallback(battle, event, fail) {
        const singleEvent = battle.singleEvent;
        battle.singleEvent = function(...args) {
            if (args[0] === event) {
                const original = args[7] ?? args[1]['on' + event];
                args[7] = function(...callbackArgs) {
                    if (typeof original === 'function') original.apply(this, callbackArgs);
                    return fail();
                };
            }
            return singleEvent.apply(this, args);
        };
        return () => { battle.singleEvent = singleEvent; };
    }

    function injectEventCallback(battle, event, fail) {
        const findEventHandlers = battle.findEventHandlers;
        battle.findEventHandlers = function(target, name, ...args) {
            const handlers = findEventHandlers.call(this, target, name, ...args);
            if (name === event) {
                handlers.push(this.resolvePriority({
                    effect: this.dex.conditions.get('raindance'),
                    state: {}, effectHolder: target, callback: fail,
                }, 'on' + event));
            }
            return handlers;
        };
        return () => { battle.findEventHandlers = findEventHandlers; };
    }

    for (const [event, desired, veto] of [
        ['FieldEnd', 'snow', false], ['FieldStart', 'snow', false],
        ['FieldStart', 'snow', true], ['WeatherChange', 'none', false],
    ]) {
        const stream = start('raindance');
        const battle = stream.battle;
        const previous = battle.field.weatherState;
        const before = weatherLog(stream);
        const dispatcher = dispatcherState(battle);
        const fail = () => {
            if (veto) return false;
            throw new Error('injected ambient callback failure at ' + event);
        };
        const restore = event === 'WeatherChange' ? injectEventCallback(battle, event, fail)
            : replaceFieldCallback(battle, event, fail);
        ambient(stream, desired);
        check(battle.field.weatherState === previous && battle.field.weather === 'raindance',
            'field rolls back after ' + event);
        expectDispatcherState(battle, dispatcher, 'dispatcher rolls back after ambient ' + event);
        equal(weatherLog(stream), before, 'failed ambient transition emits no phantom ' + event + ' weather');
        restore();
        ambient(stream, desired);
        equal(state(stream)[0], desired === 'none' ? '' : desired, 'stream recovers after ' + event);
        const turn = battle.turn;
        choose(stream);
        equal(battle.turn, turn + 1, 'a normal turn succeeds after ambient ' + event);
    }

    const vetoed = start('raindance');
    const battle = vetoed.battle;
    const runEvent = battle.runEvent;
    const previous = battle.field.weatherState;
    const source = battle.sides[0].active[0];
    const rainDance = battle.dex.moves.get('raindance');
    battle.runEvent = function(name, ...args) {
        return name === 'SetWeather' ? false : runEvent.call(this, name, ...args);
    };
    equal(battle.field.setWeather('raindance', source, rainDance), null, 'native veto result is preserved');
    check(battle.field.weatherState === previous, 'native veto restores the ambient state instance');
    check(battle.log.some(line => line.startsWith('|-fail|')), 'native veto preserves the failure message');
    battle.runEvent = runEvent;
    const before = weatherLog(vetoed);
    const dispatcher = dispatcherState(battle);
    const restore = injectEventCallback(battle, 'WeatherChange', () => {
        throw new Error('injected native setter failure');
    });
    equal(battle.field.setWeather('raindance', source, rainDance), false, 'native setter exception returns failure');
    check(battle.field.weatherState === previous, 'native setter failure restores ambient ownership');
    expectDispatcherState(battle, dispatcher, 'dispatcher rolls back after native WeatherChange');
    equal(weatherLog(vetoed), before, 'failed native takeover emits no phantom weather');
    restore();
    check(battle.field.setWeather('raindance', source, rainDance), 'native setter works after the callback is restored');
    const turn = battle.turn;
    choose(vetoed);
    equal(battle.turn, turn + 1, 'a normal turn succeeds after the failed native takeover');

    const move = start('raindance');
    const moveLog = weatherLog(move);
    const moveDispatcher = dispatcherState(move.battle);
    const moveTurn = move.battle.turn;
    const restoreMove = injectEventCallback(move.battle, 'WeatherChange', () => {
        throw new Error('injected Rain Dance callback failure');
    });
    choose(move, 'move 1');
    restoreMove();
    equal(move.battle.turn, moveTurn + 1, 'Rain Dance failure lets the turn finish');
    equal(state(move), ['raindance', 'raindance', 0, null, true], 'failed Rain Dance preserves ambient ownership');
    expectDispatcherState(move.battle, moveDispatcher, 'failed Rain Dance leaves the outer event dispatcher clean');
    equal(weatherLog(move).filter(line => !line.endsWith('|[upkeep]')), moveLog,
        'failed Rain Dance emits no new weather announcement');
    choose(move, 'move 1');
    nativeResult(move, 'raindance', 4);

    const startup = newStream();
    setup(startup);
    ambient(startup, 'raindance');
    join(startup, 'p1', mon('Pelipper', 'drizzle'));
    const startupLog = weatherLog(startup);
    const startupDispatcher = dispatcherState(startup.battle);
    const restoreStartup = injectEventCallback(startup.battle, 'WeatherChange', () => {
        throw new Error('injected Drizzle callback failure');
    });
    join(startup, 'p2', mon('Eevee', 'runaway'));
    restoreStartup();
    equal(startup.battle.turn, 1, 'Drizzle failure lets battle startup finish');
    equal(state(startup), ['raindance', 'raindance', 0, null, true], 'failed Drizzle preserves ambient ownership');
    expectDispatcherState(startup.battle, startupDispatcher, 'failed Drizzle leaves the outer event dispatcher clean');
    equal(weatherLog(startup), startupLog, 'failed Drizzle emits no phantom weather');
    choose(startup);
    equal(startup.battle.turn, 2, 'normal choices work after a failed starting ability');

    return assertions;
}

if (typeof module !== 'undefined' && require.main === module) {
    const {readFileSync} = require('node:fs');
    const {createRequire} = require('node:module');
    const {resolve} = require('node:path');
    const [, , mixin, ...showdownRoots] = process.argv;
    if (!mixin || !showdownRoots.length) {
        throw new Error('Usage: node battle-weather.cjs <GraalShowdownServiceMixin.java> <extracted showdown dir> [...]');
    }
    const source = readFileSync(mixin, 'utf8');
    const script = source.match(/INSTALL_SCRIPT = """\r?\n([\s\S]*?)""";/)[1];
    for (const root of showdownRoots) {
        const load = createRequire(resolve(root, 'index.js'));
        const install = new Function('require', 'return (' + script.trim() + ')');
        console.log('OSCL battle weather PASS', root, verifyBattleWeather(load, () => install(load) && install(load)));
    }
}
