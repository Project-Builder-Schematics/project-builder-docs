// Fails when a docs page writes the current `latest` version of the CLI or the SDK as literal text.
// A line that must keep one carries the marker `current-version-ok`, inside a comment.
import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

const MARKER = 'current-version-ok';
const DOCS = 'src/content/docs';
const PACKAGES = ['@pbuilder/cli', '@pbuilder/sdk'];

async function fetchLatest(name) {
	const url = `https://registry.npmjs.org/-/package/${name}/dist-tags`;
	try {
		const res = await fetch(url);
		if (!res.ok) throw new Error(`HTTP ${res.status}`);
		const { latest } = await res.json();
		if (typeof latest !== 'string') throw new Error('no "latest" dist-tag');
		return latest;
	} catch (error) {
		throw new Error(`Cannot read the latest version of ${name} from ${url}: ${error}`);
	}
}

function* docFiles(dir) {
	for (const entry of readdirSync(dir, { withFileTypes: true })) {
		const path = join(dir, entry.name);
		if (entry.isDirectory()) yield* docFiles(path);
		else if (/\.mdx?$/.test(path)) yield path;
	}
}

const latest = new Map(await Promise.all(PACKAGES.map(async (name) => [name, await fetchLatest(name)])));
const escape = (s) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const patterns = [...latest].map(([name, version]) => ({
	name,
	version,
	re: new RegExp(`(?<![\\w.])${escape(version)}(?![\\w]|\\.\\d)`),
}));

const hits = [];
for (const file of docFiles(DOCS)) {
	readFileSync(file, 'utf8')
		.split('\n')
		.forEach((line, i) => {
			if (line.includes(MARKER)) return;
			for (const { name, version, re } of patterns) {
				if (re.test(line)) hits.push(`${file}:${i + 1}: ${version} (latest ${name})`);
			}
		});
}

if (hits.length > 0) {
	console.error(
		`Pages must not write the current version as literal text. Reword the sentence, use <Version pkg="cli" /> from src/components/Version.astro, or add ${MARKER} in a comment on the line.\n` +
			hits.map((h) => `  ${h}`).join('\n'),
	);
	process.exit(1);
}
console.log(`No literal current version: ${[...latest].map(([n, v]) => `${n}@${v}`).join(', ')}`);
