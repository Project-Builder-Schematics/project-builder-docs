const cache = new Map<string, Promise<string>>();

/** Resolves the `latest` dist-tag of an npm package at build time. Fails the build when the registry is unreachable. */
export function latestVersion(pkg: 'cli' | 'sdk'): Promise<string> {
	const name = `@pbuilder/${pkg}`;
	let version = cache.get(name);
	if (!version) {
		version = fetchLatest(name);
		cache.set(name, version);
	}
	return version;
}

async function fetchLatest(name: string): Promise<string> {
	const url = `https://registry.npmjs.org/-/package/${name}/dist-tags`;
	let latest: unknown;
	try {
		const res = await fetch(url);
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		latest = ((await res.json()) as { latest?: unknown }).latest;
	} catch (error) {
		throw new Error(`Cannot read the latest version of ${name} from ${url}: ${error}`);
	}
	if (typeof latest !== 'string') throw new Error(`${url} has no "latest" dist-tag`);
	return latest;
}
