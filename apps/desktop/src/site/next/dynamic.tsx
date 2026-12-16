// `next/dynamic` for the website's components drawn in the launcher (#677):
// the same chunk of its own, loaded on first render. There is no server
// render here, so `ssr` has nothing to switch off.
import {
	type ComponentType,
	createElement,
	lazy,
	type ReactNode,
	Suspense,
} from "react";

type Loader<P> = () => Promise<
	ComponentType<P> | { default: ComponentType<P> }
>;

interface Options {
	loading?: () => ReactNode;
	ssr?: boolean;
}

export default function dynamic<P extends object>(
	load: Loader<P>,
	options: Options = {}
): ComponentType<P> {
	const Lazy = lazy(async () => {
		const loaded = await load();
		return "default" in loaded ? loaded : { default: loaded };
	});
	function Dynamic(props: P) {
		return (
			<Suspense fallback={options.loading?.() ?? null}>
				{createElement(Lazy as ComponentType<P>, props)}
			</Suspense>
		);
	}
	return Dynamic;
}
