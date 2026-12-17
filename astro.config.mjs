// @ts-check
import { execFileSync } from 'node:child_process';
import { existsSync } from 'node:fs';
import { defineConfig } from 'astro/config';
import sitemap from '@astrojs/sitemap';
import starlight from '@astrojs/starlight';
import starlightLlmsTxt from 'starlight-llms-txt';
import favicons from 'astro-favicons';

const locales = {
	root: { label: 'English', lang: 'en' },
	es: { label: 'Español', lang: 'es' },
};

/** @param {string} url */
function lastCommitDate(url) {
	const slug = new URL(url).pathname.replace(/^\/|\/$/g, '');
	// Untranslated pages are served from the root-locale file, so fall back to it.
	const slugs = [slug, slug.replace(/^es(\/|$)/, '')];
	const file = slugs
		.map((s) => `src/content/docs/${s || 'index'}`)
		.flatMap((base) => [`${base}.mdx`, `${base}.md`, `${base}/index.mdx`, `${base}/index.md`])
		.find(existsSync);
	if (!file) return undefined;
	const date = execFileSync('git', ['log', '-1', '--format=%cI', '--', file], { encoding: 'utf8' }).trim();
	return date || undefined;
}

// https://astro.build/config
export default defineConfig({
	site: 'https://schematics.pbuilder.dev',
	redirects: Object.fromEntries(
		Object.entries({
			'/guides/dry-run': '/guides/pending-directives/',
			'/guides/modify': '/concepts/dialects/',
			'/guides/json-dialect': '/reference/dialects/json/',
			'/guides/yaml-dialect': '/reference/dialects/yaml/',
			'/guides/css-dialect': '/reference/dialects/css/',
			'/guides/nestjs-dialect': '/reference/dialects/nestjs/',
			'/guides/angular-dialect': '/reference/dialects/angular/',
			'/guides/csharp-dialect': '/reference/dialects/csharp/',
			'/guides/aspnet-dialect': '/reference/dialects/aspnet/',
			'/guides/msbuild-dialect': '/reference/dialects/msbuild/',
			'/guides/mutation-verbs': '/reference/mutation-verbs/',
			'/getting-started/testing': '/guides/testing/',
			'/getting-started/how-it-works': '/concepts/how-it-works/',
		}).flatMap(([from, to]) => [
			[from, to],
			[`/es${from}`, `/es${to}`],
		]),
	),
	integrations: [
		starlight({
			title: 'Project Builder',
			description:
				'Documentation for Project Builder — build, extend, and automate project scaffolding with schematics.',
			defaultLocale: 'root',
			locales,
			logo: {
				src: './src/assets/logo.svg',
			},
			social: [
				{
					icon: 'github',
					label: 'GitHub',
					href: 'https://github.com/Project-Builder-Schematics/project-builder-docs',
				},
			],
			expressiveCode: {
				styleOverrides: {
					borderRadius: '0.75rem',
					borderColor: ({ theme }) =>
						theme.type === 'dark' ? 'rgb(255 255 255 / 0.08)' : 'rgb(10 10 20 / 0.1)',
					codeBackground: ({ theme }) => (theme.type === 'dark' ? '#0f0f12' : '#f6f6f8'),
					codeFontFamily: "'JetBrains Mono Variable', ui-monospace, 'SF Mono', Menlo, monospace",
					codeFontSize: '0.8125rem',
					codeLineHeight: '1.7',
					uiFontFamily: "'Inter Variable', system-ui, sans-serif",
					frames: {
						shadowColor: 'transparent',
						editorTabBarBackground: ({ theme }) => (theme.type === 'dark' ? '#0f0f12' : '#f6f6f8'),
						editorActiveTabBackground: ({ theme }) => (theme.type === 'dark' ? '#0f0f12' : '#f6f6f8'),
						terminalTitlebarBackground: ({ theme }) => (theme.type === 'dark' ? '#0f0f12' : '#f6f6f8'),
						terminalBackground: ({ theme }) => (theme.type === 'dark' ? '#0f0f12' : '#f6f6f8'),
						editorActiveTabForeground: ({ theme }) => (theme.type === 'dark' ? '#a1a6b0' : '#555a66'),
						terminalTitlebarForeground: ({ theme }) => (theme.type === 'dark' ? '#a1a6b0' : '#555a66'),
					},
				},
			},
			head: [
				{ tag: 'meta', attrs: { name: 'robots', content: 'index, follow' } },
				{
					tag: 'meta',
					attrs: {
						name: 'google-site-verification',
						content: '-OlG3l1BfQuKpnSEE8eYLs9xbqFBoZxt2cPpiFUMMoo',
					},
				},
			],
			plugins: [
				starlightLlmsTxt({
					projectName: 'Project Builder',
					description:
						'Deterministic guardrails for AI-written code. Evaluators turn architecture and security rules into checks that return the same verdict on every run and fail CI with exit code 6 when code breaks them. Generators write the repeatable code. An AI coding agent picks the schematics and their inputs, and the schematics decide the result. Now in beta.',
					details:
						'There are two kinds of schematic. An evaluator reads the workspace and returns findings, each with a rule, a severity, a file, a line and optionally the schematic that fixes it; `builder validate` runs evaluators, never changes the code and exits with code 6 on an error finding. A generator is a typed file-mutation program: seven mutation verbs, Go text/template templating with {= =} delimiters, AST-aware dialects for TypeScript, React, Angular, NestJS, CSS, JSON, YAML, C#, ASP.NET, MSBuild, Python, PHP and Go, and an in-memory testing harness. `builder init` installs an agent skill and an AGENTS.md or CLAUDE.md reference block; `builder execute` writes NDJSON when stdout is not a terminal and returns typed exit codes. See /guides/agents-follow-architecture-rules/ for enforcing architecture rules on code an agent writes, and /guides/ai-agents/ for how an agent uses Project Builder.',
				}),
			],
			components: {
				Head: './src/components/Head.astro',
				TableOfContents: './src/components/TableOfContents.astro',
				SocialIcons: './src/components/SocialIcons.astro',
			},
			customCss: [
				'@fontsource-variable/inter/opsz.css',
				'@fontsource-variable/jetbrains-mono',
				'./src/styles/pb-tokens.css',
				'./src/styles/theme.css',
			],
			sidebar: [
				{
					label: 'Start Here',
					translations: { es: 'Primeros pasos' },
					collapsed: false,
					items: [
						'getting-started/overview',
						'getting-started/installation',
						'getting-started/your-first-schematic',
						'guides/evaluate-without-sdk',
						'guides/ai-agents',
					],
				},
				{
					label: 'Check code',
					translations: { es: 'Comprobar el código' },
					collapsed: false,
					items: ['guides/agents-follow-architecture-rules', 'guides/evaluations', 'guides/validate'],
				},
				{
					label: 'Tutorials',
					translations: { es: 'Tutoriales' },
					collapsed: false,
					items: ['tutorials/first-schematic-to-ci'],
				},
				{
					label: 'Author schematics',
					translations: { es: 'Escribir schematics' },
					collapsed: false,
					items: [
						'guides/templates',
						'guides/scaffolding',
						'guides/try-a-factory-inline',
						'guides/invoke',
						'guides/testing',
						'guides/type-generation',
						'guides/pending-directives',
						'guides/error-handling',
						'guides/dialect-settings',
						'guides/dialect-requirements',
						'guides/collection-definition-schema',
						'guides/local-dialect',
						'guides/published-dialect',
					],
				},
				{
					label: 'Run & operate',
					translations: { es: 'Ejecutar y operar' },
					collapsed: false,
					items: [
						'guides/library-schematics',
						'guides/add-and-remove-libraries',
						'guides/run-a-library-once',
						'guides/external-collections',
						'guides/external-sdk-root',
						'guides/sync-and-the-lock',
						'guides/report-a-problem',
					],
				},
				{
					label: 'Concepts',
					translations: { es: 'Conceptos' },
					collapsed: false,
					items: ['concepts/how-it-works', 'concepts/life-of-a-run', 'concepts/dialects'],
				},
				{
					label: 'Reference',
					translations: { es: 'Referencia' },
					collapsed: false,
					items: [
						{
							label: 'CLI',
							translations: { es: 'CLI' },
							collapsed: false,
							items: [
								'reference/cli-commands',
								'reference/cli-output-and-errors',
								'reference/project-builder-json',
							],
						},
						{
							label: 'SDK',
							translations: { es: 'SDK' },
							collapsed: false,
							items: [
								'reference/mutation-verbs',
								'reference/authoring-error',
								'reference/template-language',
								'reference/ast-libraries',
							],
						},
						{
							label: 'Dialects',
							translations: { es: 'Dialectos' },
							collapsed: true,
							items: [{ autogenerate: { directory: 'reference/dialects' } }],
						},
					],
				},
				{
					label: 'Roadmap',
					translations: { es: 'Roadmap' },
					link: '/roadmap/',
				},
				{
					label: 'Experiments ↗',
					translations: { es: 'Experimentos ↗' },
					link: 'https://experiments.pbuilder.dev/',
					attrs: { target: '_blank' },
				},
				{
					label: 'Blog ↗',
					link: 'https://blog.pbuilder.dev/',
					attrs: { target: '_blank' },
				},
			],
		}),
		// Registering sitemap here replaces Starlight's built-in one, so the i18n mapping is repeated.
		sitemap({
			i18n: {
				defaultLocale: 'root',
				locales: Object.fromEntries(Object.entries(locales).map(([key, { lang }]) => [key, lang])),
			},
			serialize: (item) => ({ ...item, lastmod: lastCommitDate(item.url) }),
		}),
		favicons(),
	],
});
