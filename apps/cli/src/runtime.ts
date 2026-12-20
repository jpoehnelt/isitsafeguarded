import type * as Effect from 'effect/Effect';
import * as Layer from 'effect/Layer';
import * as ManagedRuntime from 'effect/ManagedRuntime';

const cliRuntime = ManagedRuntime.make(Layer.empty);

export function runCliEffect(effect: Effect.Effect<number>): Promise<number> {
	return cliRuntime.runPromise(effect);
}
