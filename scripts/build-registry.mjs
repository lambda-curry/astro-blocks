// Validate registry.json against the repository, run `shadcn build`, and derive
// src/data/catalog.json: the compact, typed index Site Boulder's registry reads, usage included.
// src/data/gallery-catalog.json: the same index without usage, props or guidance, which the gallery reads;
// src/data/gallery-guidance.json: each item's useWhen and avoidWhen notes, read by block and typography pages;
// src/data/gallery-props.json: each item's props, types and slots, which only its block page reads.
// src/components/gallery/Block{Example,Sources,Usage}.astro: the gallery's explicit imports.
// `--check` fails instead of writing when committed outputs are stale.
import { execFileSync } from "node:child_process";
import { createHash } from "node:crypto";
import { existsSync, mkdtempSync, readdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, normalize, posix } from "node:path";
import { fileURLToPath } from "node:url";
import { parse as parseAstro } from "@astrojs/compiler-rs";
import ts from "typescript";
import { renderedSlots } from "./component-slots.mjs";
import { manifest as galleryManifest, maxFileBytes as gallerySyncMaxBytes, source as gallerySource } from "./gallery-sync.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const check = process.argv.includes("--check");
const read = (path) => readFileSync(join(root, path), "utf8");
const registry = JSON.parse(read("registry.json"));
const { version, name: packageName } = JSON.parse(read("package.json"));
const repository = "lambda-curry/astro-blocks";
const errors = [];
const fail = (message) => errors.push(message);

const categories = ["foundation", "primitive", "technique", "header", "hero", "walkthrough", "features", "content", "footer"];
const placements = ["inline", "page-start", "section", "page-end"];
// Mirrors Site Boulder's authorable paths: no TypeScript or JavaScript files.
const authorable = /^(?:src\/(?:components\/.+\.astro|styles\/.+\.css|data\/.+\.(?:json|md))|public\/.+\.(?:svg|txt|css))$/;
const maxFileBytes = 32 * 1024;
const sha256 = (text) => createHash("sha256").update(text).digest("hex");
// Usage is the gallery example with its imports rewritten for a file in src/pages/. BlockUsage.astro applies
// the same rewrites to the example's own source, so the gallery doesn't carry usage a second time.
const usageRewrites = [['from "../blocks/', 'from "../components/blocks/'], ['from "../ui/', 'from "../components/ui/'], ['import "../../styles/', 'import "../styles/']];
const toUsage = (example) => usageRewrites.reduce((text, [from, to]) => text.replaceAll(from, to), example);

// Canonical token defaults, resolved through var() references inside tokens.css.
const tokenSource = read("src/styles/tokens.css");
const tokenRoot = tokenSource.slice(tokenSource.indexOf(":root {"), tokenSource.indexOf("}") + 1);
const tokens = Object.fromEntries([...tokenRoot.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, key, value]) => [key, value.trim()]));
const resolveToken = (value) => value.replace(/^var\((--[\w-]+)\)$/, (_, key) => tokens[key] ?? value);
const normalizeCss = (value) => value.replace(/\s+/g, " ").replace(/\s*,\s*/g, ", ").trim();

function checkTokenFallbacks(path, source) {
  for (const match of source.matchAll(/var\((--[a-z][\w-]*)(?:,\s*((?:[^()]|\([^()]*\))*))?\)/g)) {
    const [, key, fallback] = match;
    if (!(key in tokens)) continue;
    if (fallback === undefined) {
      fail(`${path}: var(${key}) needs a fallback so the block works without tokens.css`);
      continue;
    }
    const expected = resolveToken(tokens[key]);
    // Font stacks may shorten to the stack's first generic family; everything else must match exactly.
    const font = key.startsWith("--font-") && normalizeCss(expected).startsWith(normalizeCss(fallback).split(",")[0]);
    if (!font && normalizeCss(fallback) !== normalizeCss(expected)) fail(`${path}: var(${key}, ${fallback}) should fall back to ${expected}`);
  }
}

// Props come from the frontmatter: `interface Props` (or a `type Props` built from local
// object types), defaults from destructuring Astro.props, and other local types verbatim.

function describeComponent(source) {
  const frontmatter = source.match(/^---\n([\s\S]*?)\n---/)?.[1] ?? "";
  const file = ts.createSourceFile("frontmatter.ts", frontmatter, ts.ScriptTarget.Latest, true);
  const local = new Map();
  const defaults = new Map();
  file.forEachChild((node) => {
    if ((ts.isInterfaceDeclaration(node) || ts.isTypeAliasDeclaration(node)) && node.name) local.set(node.name.text, node);
    if (ts.isVariableStatement(node)) {
      for (const declaration of node.declarationList.declarations) {
        if (!ts.isObjectBindingPattern(declaration.name) || declaration.initializer?.getText() !== "Astro.props") continue;
        for (const element of declaration.name.elements) {
          const key = (element.propertyName ?? element.name).getText();
          if (element.initializer) defaults.set(key, element.initializer.getText());
        }
      }
    }
  });
  const props = [];
  const passthrough = [];
  const seen = new Set();
  const doc = (member) =>
    ts
      .getJSDocCommentsAndTags(member)
      .map((comment) => (typeof comment.comment === "string" ? comment.comment : ""))
      .join(" ")
      .trim();
  // A named type: a local one is collected; HTMLAttributes, or an Omit of it, records the element its attributes pass through to.
  const reference = (name, text, optional) => {
    if (local.has(name)) return collect(local.get(name), optional);
    if (name === "Omit" || name === "HTMLAttributes") {
      const element = text.match(/HTMLAttributes<"(\w+)">/)?.[1];
      if (element && !passthrough.includes(element)) passthrough.push(element);
    }
  };
  const collect = (node, optional = false) => {
    if (!node) return;
    // `interface Props extends HTMLAttributes<"section">` passes attributes through without listing them as props.
    if (ts.isInterfaceDeclaration(node))
      for (const clause of node.heritageClauses ?? []) for (const type of clause.types) reference(type.expression.getText(), type.getText(), optional);
    if (ts.isInterfaceDeclaration(node) || ts.isTypeLiteralNode(node)) {
      for (const member of node.members) {
        if (!ts.isPropertySignature(member) || seen.has(member.name.getText())) continue;
        const name = member.name.getText();
        if (member.type?.getText() === "undefined") continue;
        seen.add(name);
        props.push({
          name,
          type: member.type?.getText().replace(/\s+/g, " ") ?? "unknown",
          required: !optional && !member.questionToken,
          ...(defaults.has(name) && { default: defaults.get(name) }),
          ...(doc(member) && { description: doc(member) }),
        });
      }
      return;
    }
    if (ts.isTypeAliasDeclaration(node)) return collect(node.type, optional);
    if (ts.isParenthesizedTypeNode(node)) return collect(node.type, optional);
    // A prop collected from one branch of a union is only required if every branch requires it; treat it as optional.
    if (ts.isUnionTypeNode(node)) return node.types.forEach((type) => collect(type, true));
    if (ts.isIntersectionTypeNode(node)) return node.types.forEach((type) => collect(type, optional));
    if (ts.isTypeReferenceNode(node)) reference(node.typeName.getText(), node.getText(), optional);
  };
  collect(local.get("Props"));
  // Local interfaces a prop names, and those they name in turn, such as Fact inside Group.
  const interfaces = [...local.entries()].filter(([name, node]) => name !== "Props" && ts.isInterfaceDeclaration(node));
  const named = new Set(interfaces.filter(([name]) => seenType(name, props)).map(([name]) => name));
  for (let grew = true; grew; ) {
    grew = false;
    for (const [name] of interfaces) {
      if (named.has(name)) continue;
      if ([...named].some((user) => new RegExp(`\\b${name}\\b`).test(local.get(user).getText()))) named.add(name), (grew = true);
    }
  }
  // An interface's members, including those it inherits from local interfaces (Action extends Link).
  const membersOf = (node) => [
    ...(node.heritageClauses ?? []).flatMap((clause) =>
      clause.types.flatMap((type) => {
        const parent = local.get(type.expression.getText());
        return parent && ts.isInterfaceDeclaration(parent) ? membersOf(parent) : [];
      }),
    ),
    ...node.members.map((member) => member.getText().replace(/\/\*\*[\s\S]*?\*\/\s*/g, "").replace(/;$/, "")),
  ];
  const types = Object.fromEntries(interfaces.filter(([name]) => named.has(name)).map(([name, node]) => [name, `{ ${membersOf(node).join("; ")} }`]));
  // A slot is either rendered in place (<slot name="x" />) or rendered first through Astro.slots.render("x").
  const slots = [
    ...new Set([
      ...[...source.matchAll(/<slot(?:\s+name="([\w-]+)")?/g)].map(([, slot]) => slot ?? "default"),
      ...renderedSlots(file),
    ]),
  ];
  return { props, ...(passthrough.length && { passthrough }), ...(Object.keys(types).length && { types }), slots, clientScript: /<script\b/.test(source) };
}
// The text inside a summary's last balanced parenthesised group, or undefined.
function trailingGroup(text) {
  const trimmed = text.trimEnd();
  if (!trimmed.endsWith(")")) return undefined;
  let depth = 0;
  for (let index = trimmed.length - 1; index >= 0; index--) {
    if (trimmed[index] === ")") depth++;
    if (trimmed[index] === "(" && --depth === 0) return trimmed.slice(index + 1, -1);
  }
  return undefined;
}
// Split on a separator outside brackets and braces.
function splitTop(text, separator) {
  const parts = [];
  let depth = 0;
  let current = "";
  for (const char of text) {
    if ("[{(<".includes(char)) depth++;
    if ("]})>".includes(char)) depth--;
    if (char === separator && depth === 0) {
      parts.push(current.trim());
      current = "";
    } else current += char;
  }
  parts.push(current.trim());
  return parts.filter(Boolean);
}
// The fields of an object type written as "{ a: string; b?: Thing[] }", keyed by name.
function fieldsOf(typeText) {
  const body = typeText.trim().replace(/^\{|\}$/g, "");
  return new Map(
    splitTop(body, ";").flatMap((member) => {
      const match = member.match(/^(\w+)\??\s*:\s*([^]*)$/);
      return match ? [[match[1], match[2].trim()]] : [];
    }),
  );
}
// Each object shape a type can be: Item[] → Item's fields, (A | B)[] → A's and B's, an inline object literal.
function shapesOf(typeText, types) {
  const bare = typeText.trim().replace(/\[\]$/, "").replace(/^\((.*)\)$/, "$1");
  return splitTop(bare, "|").flatMap((alternative) => {
    const plain = alternative.trim().replace(/\[\]$/, "");
    // A tuple such as [Figure, Figure] has the shapes of its members.
    if (plain.startsWith("[") && plain.endsWith("]")) return splitTop(plain.slice(1, -1), ",").flatMap((member) => shapesOf(member, types));
    if (types[plain]) return [fieldsOf(types[plain])];
    if (plain.startsWith("{")) return [fieldsOf(plain)];
    return [];
  });
}
// Check "name?{a,b}" or "name[{a,b?,c[{d}]}|{e}]" entries against props, slots and types.
function summaryProblems(hint, component) {
  const problems = [];
  const types = component.types ?? {};
  const checkFields = (written, shapes, path) => {
    if (!shapes.length) return;
    for (const alternative of splitTop(written, "|")) {
      const inner = alternative.replace(/^\[|\]$/g, "").replace(/^\{|\}$/g, "");
      for (const field of splitTop(inner, ",")) {
        const match = field.match(/^(\w+)\??\s*([^]*)$/);
        if (!match) continue;
        const [, key, nested] = match;
        const owner = shapes.find((shape) => shape.has(key));
        if (!owner) problems.push(`names "${path}.${key}", which no ${path} shape has`);
        else if (nested) checkFields(nested, shapesOf(owner.get(key), types), `${path}.${key}`);
      }
    }
  };
  for (const segment of splitTop(hint, ",")) {
    const slot = segment.match(/^(\w+) slot$/)?.[1];
    if (slot) {
      if (!component.slots.includes(slot === "body" ? "default" : slot)) problems.push(`names a ${slot} slot the component doesn't have`);
      continue;
    }
    const match = segment.match(/^([A-Za-z]\w*)\??\s*([^]*)$/);
    const prop = match && component.props.find(({ name: propName }) => propName === match[1]);
    if (!prop) problems.push(`names "${segment}", which is not a prop`);
    else if (match[2]) checkFields(match[2], shapesOf(prop.type, types), prop.name);
  }
  return problems;
}
const seenType = (name, props) => props.some(({ type }) => new RegExp(`\\b${name}\\b`).test(type));

// Relative imports must resolve to files the install itself delivers.
function relativeImports(target, source) {
  return [...source.matchAll(/^import\s+(?:[\s\S]*?\sfrom\s+)?["'](\.{1,2}\/[^"']+)["'];?$/gm)].map(([, specifier]) =>
    normalize(posix.join(posix.dirname(target), specifier)).split("\\").join("/"),
  );
}

const items = new Map(registry.items.map((item) => [item.name, item]));
const approvedNpmDependencies = new Set([
  "@ui-sdk/core@0.1.0-beta.23",
  "@ui-sdk/web@0.1.0-beta.23",
]);
const dependencyPattern = new RegExp(`^${repository}/([a-z0-9-]+)#v${version.replace(/\./g, "\\.")}$`);
const dependencyNames = (item) =>
  (item.registryDependencies ?? []).map((address) => {
    const name = address.match(dependencyPattern)?.[1];
    if (!name || !items.has(name)) fail(`${item.name}: dependency ${address} must be ${repository}/<item>#v${version} for an item in this registry`);
    return name;
  });
const closure = (name, found = new Set()) => {
  if (found.has(name) || !items.has(name)) return found;
  found.add(name);
  for (const dependency of dependencyNames(items.get(name))) if (dependency) closure(dependency, found);
  return found;
};

// Extract real JS/TS module specifiers from the parsed Astro AST (frontmatter + real <script> nodes),
// so comments, HTML comments, and string literals containing "<script>" never trigger false positives.
function moduleSpecifiers(filePath, source) {
  if (!filePath.endsWith(".astro")) return [];
  const { ast } = parseAstro(source);
  const found = [];
  const walk = (node) => {
    if (!node || typeof node !== "object") return;
    if (Array.isArray(node)) {
      for (const item of node) walk(item);
      return;
    }
    if (
      (node.type === "ImportDeclaration" || node.type === "ExportNamedDeclaration" || node.type === "ExportAllDeclaration") &&
      node.source?.type === "Literal" &&
      typeof node.source.value === "string"
    ) {
      found.push(node.source.value);
    }
    if (node.type === "ImportExpression") {
      if (node.source?.type === "Literal" && typeof node.source.value === "string") found.push(node.source.value);
      else if (
        node.source?.type === "TemplateLiteral" &&
        (!node.source.expressions || node.source.expressions.length === 0) &&
        typeof node.source.quasis?.[0]?.value?.cooked === "string"
      ) {
        found.push(node.source.quasis[0].value.cooked);
      }
    }
    if (node.type === "TSImportType") {
      const spec = node.source?.value ?? node.argument?.literal?.value;
      if (typeof spec === "string") found.push(spec);
    }
    if (
      node.type === "TSImportEqualsDeclaration" &&
      node.moduleReference?.type === "TSExternalModuleReference" &&
      node.moduleReference.expression?.type === "Literal" &&
      typeof node.moduleReference.expression.value === "string"
    ) {
      found.push(node.moduleReference.expression.value);
    }
    for (const value of Object.values(node)) walk(value);
  };
  walk(ast);
  return found;
}

const catalog = [];
for (const item of registry.items) {
  const { name, title, description, categories: itemCategories = [], meta = {} } = item;
  if (!/^[a-z][a-z0-9-]*$/.test(name)) fail(`${name}: names are kebab-case`);
  if (item.type !== "registry:item") fail(`${name}: use type registry:item so any Astro project can install it without components.json`);
  if (!title || !description) fail(`${name}: needs a title and description`);
  if (itemCategories.length !== 1 || !categories.includes(itemCategories[0])) fail(`${name}: needs exactly one category from ${categories.join(", ")}`);
  if (!/^\d+\.\d+\.\d+$/.test(meta.version ?? "")) fail(`${name}: meta.version must be semver`);
  if (!meta.useWhen || !meta.avoidWhen || !Array.isArray(meta.tags)) fail(`${name}: meta needs useWhen, avoidWhen and tags`);
  const category = itemCategories[0];
  const placement = meta.placement ?? (category === "foundation" ? undefined : "section");
  if (placement && !placements.includes(placement)) fail(`${name}: meta.placement must be one of ${placements.join(", ")}`);
  // A style's character is how an agent's shortlist tells styles apart without rendering them.
  const character = meta.character;
  if (name.startsWith("style-") && !character) fail(`${name}: a style needs meta.character (mood, temperature, scheme, contrast, jobs)`);
  if (character) {
    const words = (list) => Array.isArray(list) && list.length > 0 && list.every((word) => typeof word === "string" && word.trim());
    if (!words(character.mood) || !words(character.jobs)) fail(`${name}: meta.character needs mood and jobs as non-empty lists of words`);
    if (!["cool", "warm", "neutral"].includes(character.temperature)) fail(`${name}: meta.character.temperature must be cool, warm or neutral`);
    if (!["light", "dark"].includes(character.scheme)) fail(`${name}: meta.character.scheme must be light or dark`);
    if (typeof character.contrast !== "string" || !character.contrast.trim()) fail(`${name}: meta.character.contrast must state the measured text and muted ratios`);
  }

  const files = [];
  const delivered = new Set([...closure(name)].flatMap((member) => items.get(member).files.map(({ target }) => target.replace(/^~\//, ""))));
  for (const file of item.files) {
    const target = file.target?.replace(/^~\//, "");
    if (file.type !== "registry:file" || file.target !== `~/${file.path}`) fail(`${name}: ${file.path} must be a registry:file whose target is ~/${file.path}`);
    if (!authorable.test(file.path)) fail(`${name}: ${file.path} is not an authorable Site Boulder path`);
    if (!existsSync(join(root, file.path))) {
      fail(`${name}: ${file.path} does not exist`);
      continue;
    }
    const content = read(file.path);
    const bytes = Buffer.byteLength(content);
    if (bytes > maxFileBytes) fail(`${name}: ${file.path} is ${bytes} bytes; keep files under ${maxFileBytes}`);
    // Font binaries live in the pinned pack (src/data/font-pack.json), never inside a source file.
    if (/;base64,|data:font\//.test(content)) fail(`${name}: ${file.path} embeds base64 data; reference a pack binary by its /_astro/sbo-fonts/<sha256>.woff2 URL instead`);
    // Generic registry components stay CMS-agnostic; CMS bindings live in the consuming site's pages/slots.
    if (file.path.endsWith(".astro") && moduleSpecifiers(file.path, content).some((spec) => spec === "emdash" || spec.startsWith("emdash/")))
      fail(`${name}: ${file.path} imports emdash directly; keep registry components CMS-agnostic and pass CMS edit attrs/media through props and slots`);
    const banner = file.path.endsWith(".astro") ? `---\n// Astro Blocks — ${name} — MIT — https://github.com/${repository}\n` : `/* Astro Blocks — ${name} — MIT — https://github.com/${repository}`;
    if (!content.startsWith(banner)) fail(`${name}: ${file.path} must start with the attribution line "${banner.trim()}"`);
    if (file.path !== "src/styles/tokens.css") checkTokenFallbacks(file.path, content);
    for (const imported of file.path.endsWith(".astro") ? relativeImports(target, content) : [])
      if (!delivered.has(imported)) fail(`${name}: ${file.path} imports ${imported}, which neither it nor its dependencies install`);
    files.push({ target, bytes, sha256: sha256(content), ...(file.path.endsWith(".astro") && { component: describeComponent(content) }) });
  }

  const examplePath = `src/components/examples/${name}.astro`;
  const hasExample = existsSync(join(root, examplePath));
  if (category !== "foundation" && !hasExample) fail(`${name}: add a usage example at ${examplePath}`);
  // The usage must work after installing only this item; page context belongs in <item>.stage.astro.
  if (hasExample)
    for (const imported of relativeImports(examplePath, read(examplePath)))
      if (!delivered.has(imported)) fail(`${name}: its usage example imports ${imported}, which installing ${name} does not deliver. Move page context into ${name}.stage.astro.`);
  const npmDependencies = Array.isArray(item.dependencies) ? item.dependencies : [];
  for (const dep of npmDependencies) {
    if (!approvedNpmDependencies.has(dep)) fail(`${name}: npm dependency ${dep} must be an exact-pinned approved package`);
  }
  const main = files.find(({ component }) => component);
  // The one line Site Boulder shows agents before they search: a job, then the props that matter in
  // parentheses, with the fields of object props in braces. Every name in them must exist in the
  // component's props, slots or types, so the line can't drift from the source.
  if (name !== "tokens") {
    const summary = meta.summary;
    if (typeof summary !== "string" || !summary.trim()) fail(`${name}: meta needs a summary, a job and its key props such as "portfolio or posts index (title?, items[{title,href?}])"`);
    else if (summary.length > 160) fail(`${name}: meta.summary is ${summary.length} characters; keep it to 160`);
    else if (main) {
      const hint = trailingGroup(summary);
      if (hint === undefined) fail(`${name}: meta.summary must end with its key props in parentheses`);
      else for (const problem of summaryProblems(hint, main.component)) fail(`${name}: meta.summary ${problem}`);
    }
  }
  catalog.push({
    name,
    title,
    description,
    category,
    version: meta.version,
    tags: meta.tags,
    useWhen: meta.useWhen,
    avoidWhen: meta.avoidWhen,
    ...(meta.summary && { summary: meta.summary }),
    ...(placement && { placement }),
    ...(meta.font && { font: meta.font }),
    ...(character && { character }),
    dependencies: dependencyNames(item).filter(Boolean),
    ...(npmDependencies.length && { npmDependencies }),
    files: files.map(({ target, bytes, sha256: hash }) => ({ target, bytes, sha256: hash })),
    ...(main && {
      import: main.target.replace(/^src\//, "../"),
      props: main.component.props,
      ...(main.component.passthrough && { passthrough: main.component.passthrough }),
      ...(main.component.types && { types: main.component.types }),
      slots: main.component.slots,
      clientScript: files.some(({ component }) => component?.clientScript),
    }),
    ...(hasExample && { usage: toUsage(read(examplePath)) }),
    install: `npx shadcn@latest add ${repository}/${name}#v${version}`,
  });
}

// Font items install one stylesheet each, public/fonts/<slug>.css, whose faces name pinned binaries by content
// address. Every URL must resolve to a face in src/data/font-pack.json, or the face 404s in every lane, and every
// pack face must be used by its family's stylesheet, or Site Boulder hydrates bytes nothing loads.
const pack = JSON.parse(read("src/data/font-pack.json"));
if (pack.schemaVersion !== 1) fail("src/data/font-pack.json: schemaVersion must be 1");
const packFaces = new Map();
for (const face of pack.fonts ?? []) {
  const label = `font-pack ${face.pkg}@${face.version}/files/${face.file}`;
  if (!/^[0-9a-f]{64}$/.test(face.sha256 ?? "")) fail(`${label}: sha256 must be 64 lowercase hex characters`);
  if (face.path !== `/_astro/sbo-fonts/${face.sha256}.woff2`) fail(`${label}: path must be /_astro/sbo-fonts/<sha256>.woff2`);
  if (!pack.licenses?.[face.licenseFile]) fail(`${label}: license file ${face.licenseFile} is missing from licenses`);
  if (!items.has(`font-${face.slug}`)) fail(`${label}: no font-${face.slug} item installs it`);
  if (packFaces.has(face.sha256)) fail(`${label}: duplicates sha256 ${face.sha256}`);
  packFaces.set(face.sha256, face);
}
const stylesheets = new Map(
  registry.items.filter(({ name }) => name.startsWith("font-")).map((item) => {
    const slug = item.name.slice("font-".length);
    const path = `public/fonts/${slug}.css`;
    if (item.files.length !== 1 || item.files[0].path !== path) fail(`${item.name}: install exactly one file, ${path}`);
    if (item.meta?.font?.stylesheet !== `/fonts/${slug}.css`) fail(`${item.name}: meta.font.stylesheet must be /fonts/${slug}.css`);
    return [path, slug];
  }),
);
for (const entry of existsSync(join(root, "public/fonts")) ? readdirSync(join(root, "public/fonts")) : [])
  if (!stylesheets.has(`public/fonts/${entry}`)) fail(`public/fonts/${entry}: no font-* item installs it`);
for (const [path, slug] of stylesheets) {
  if (!existsSync(join(root, path))) continue;
  const css = read(path);
  const used = new Set();
  for (const face of css.match(/@font-face\s*\{[^}]*\}/g) ?? []) {
    const urls = [...face.matchAll(/url\(([^)]*)\)/g)].map(([, url]) => url);
    const hash = urls.length === 1 && urls[0].match(/^"\.\.\/_astro\/sbo-fonts\/([0-9a-f]{64})\.woff2"$/)?.[1];
    // A subset face needs its unicode-range so a page downloads only the subsets its text uses; a whole upstream
    // font (pack subset "all") is one face per style.
    const whole = hash && packFaces.get(hash)?.subset === "all";
    if (!/font-display:\s*swap;/.test(face) || (!whole && !/unicode-range:/.test(face))) fail(`${path}: every @font-face needs font-display: swap, and a subset face needs its unicode-range`);
    if (!hash) fail(`${path}: each @font-face has one src, url("../_astro/sbo-fonts/<sha256>.woff2"), relative so it resolves inside a release; found ${urls.join(", ")}`);
    else if (packFaces.get(hash)?.slug !== slug) fail(`${path}: ${hash} is not a ${slug} face in src/data/font-pack.json`);
    else used.add(hash);
  }
  for (const face of packFaces.values()) if (face.slug === slug && !used.has(face.sha256)) fail(`${path}: never loads pack face ${face.file}`);
}

// Named examples (examples.json): runnable compositions of registry items, one model whether they adapt one block or
// combine several. The file the gallery renders is the usage agents receive, with only its import depth rewritten,
// and sourceRef pins that exact text, so a catalog that drifts from its source fails --check.
const exampleRewrites = ["\"", "'"].flatMap((quote) => [[`from ${quote}../../blocks/`, `from ${quote}../components/blocks/`], [`from ${quote}../../ui/`, `from ${quote}../components/ui/`]]);
const toExampleUsage = (source) => exampleRewrites.reduce((text, [from, to]) => text.replaceAll(from, to), source);
// Site Boulder's registry_view returns example source up to 48 KiB; a multi-section recipe stays well under it.
const maxExampleBytes = 24 * 1024;
const previewThemes = new Set(JSON.parse(read("src/data/gallery-themes.json")).map(({ id }) => id));
// A photo-free example draws with inline SVG and CSS. It loads a photo if it has an <img> or <picture>, a poster
// attribute, or any image resource (in SVG <image>, <source>, url() or an image-set() candidate) that is remote,
// a raster file or a non-SVG data URI. Links (<a href>), url(#gradient) and data:image/svg+xml diagrams are fine.
const isPhotoResource = (resource) => {
  const value = resource.trim().replace(/^&quot;|&quot;$/g, "");
  return value.startsWith("{") || /^(?:https?:)?\/\//i.test(value) || /\.(?:jpe?g|png|webp|avif|gif|heic)(?:[?#\s]|$)/i.test(value) || /^data:image\/(?!svg\+xml)/i.test(value);
};
function loadsPhoto(source) {
  if (/<(?:img|picture)\b/i.test(source) || /<[a-z][^<>]*\sposter\s*=/i.test(source)) return true;
  const resources = [
    ...[...source.matchAll(/<(?:image|source)\b[^<>]*>/gi)].flatMap(([tag]) =>
      [...tag.matchAll(/\s(?:src|srcset|href|xlink:href)\s*=\s*(?:"([^"]*)"|'([^']*)'|(\{[^}]*\}))/gi)].flatMap(([, a, b, c]) => (a ?? b ?? c).split(",").map((entry) => entry.trim().split(/\s+/)[0])),
    ),
    ...[...source.matchAll(/url\(\s*(?:"([^"]*)"|'([^']*)'|&quot;(.*?)&quot;|([^)]*))\s*\)/gi)].map(([, a, b, c, d]) => a ?? b ?? c ?? d),
    ...[...source.matchAll(/image-set\(([^;{}]*)/gi)].flatMap(([, list]) => [...list.matchAll(/"([^"]*)"|'([^']*)'|&quot;(.*?)&quot;/g)].map(([, a, b, c]) => a ?? b ?? c)),
  ];
  return resources.some(isPhotoResource);
}
const exampleSpecs = existsSync(join(root, "examples.json")) ? JSON.parse(read("examples.json")).examples : [];
const exampleIds = new Set();
const namedExamples = exampleSpecs.flatMap((spec) => {
  const { id, dependencies = [], customize = [], pairsWith = [], themes = [] } = spec;
  const label = `example ${id}`;
  if (!/^[a-z][a-z0-9-]*$/.test(id ?? "")) fail(`${label}: ids are kebab-case`);
  if (exampleIds.has(id)) fail(`${label}: duplicate id`);
  if (items.has(id)) fail(`${label}: an example id must not reuse an item name`);
  exampleIds.add(id);
  for (const field of ["title", "description", "visitorJob", "useWhen", "avoidWhen", "placement", "responsiveNotes"])
    if (typeof spec[field] !== "string" || !spec[field].trim()) fail(`${label}: needs ${field}`);
  for (const field of ["visualIntent", "tags", "customize", "dependencies", "pairsWith", "themes"])
    if (!Array.isArray(spec[field]) || !spec[field].length) fail(`${label}: ${field} must be a non-empty list`);
  if (!placements.includes(spec.section)) fail(`${label}: section must be one of ${placements.join(", ")}`);
  if (!["column", "own"].includes(spec.rail)) fail(`${label}: rail must be column or own`);
  if (typeof spec.assets?.requiresPhotos !== "boolean" || !Array.isArray(spec.assets?.accepts)) fail(`${label}: assets needs requiresPhotos and accepts`);
  for (const theme of themes) if (!previewThemes.has(theme)) fail(`${label}: preview theme ${theme} is not a gallery theme`);
  for (const name of pairsWith) if (!items.has(name)) fail(`${label}: pairsWith ${name} is not a registry item`);
  const sourcePath = `src/components/examples/recipes/${id}.astro`;
  if (!existsSync(join(root, sourcePath))) {
    fail(`${label}: add its source at ${sourcePath}`);
    return [];
  }
  const source = read(sourcePath);
  if (!source.startsWith(`---\n// Example: ${id} — `)) fail(`${label}: ${sourcePath} must start with "// Example: ${id} — <what it is>"`);
  // The usage may import only what installing its dependencies delivers, and every dependency must be imported.
  const delivered = new Set(dependencies.flatMap((dependency) => [...closure(dependency)]).flatMap((member) => items.get(member).files.map(({ target }) => target.replace(/^~\//, ""))));
  const imported = new Set();
  for (const [, specifier] of source.matchAll(/^import\s+(?:[\s\S]*?\sfrom\s+)?["']([^"']+)["'];?\s*(?:\/\/.*|\/\*.*\*\/\s*)?$/gm)) {
    if (!specifier.startsWith("../../")) {
      fail(`${label}: imports ${specifier}; an example imports only registry files`);
      continue;
    }
    const target = normalize(posix.join(posix.dirname(sourcePath), specifier)).split("\\").join("/");
    if (!delivered.has(target)) fail(`${label}: imports ${target}, which installing ${dependencies.join(", ")} does not deliver`);
    for (const dependency of dependencies) if (items.get(dependency)?.files.some(({ path }) => path === target)) imported.add(dependency);
  }
  for (const dependency of dependencies) {
    if (!items.has(dependency)) fail(`${label}: dependency ${dependency} is not a registry item`);
    else if (!imported.has(dependency)) fail(`${label}: lists ${dependency} but never imports it`);
  }
  // Customize knobs are real: every custom property it names is set in the source, and every --ex- knob the source sets is named.
  const named = new Set(customize.flatMap((entry) => entry.match(/^(--[\w-]+):/)?.[1] ?? []));
  for (const token of named) if (!new RegExp(`^\\s*${token}\\s*:`, "m").test(source)) fail(`${label}: customize names ${token}, which ${sourcePath} never sets`);
  for (const [, token] of source.matchAll(/^\s*(--ex-[\w-]+)\s*:/gm)) if (!named.has(token)) fail(`${label}: sets ${token} but customize doesn't list it`);
  if (!spec.assets?.requiresPhotos && loadsPhoto(source)) fail(`${label}: says it needs no photos but loads an image`);
  const usage = toExampleUsage(source);
  const bytes = Buffer.byteLength(usage);
  if (bytes > maxExampleBytes) fail(`${label}: usage is ${bytes} bytes; keep examples under ${maxExampleBytes}`);
  const sourceSha256 = sha256(usage);
  const { id: _id, themes: _themes, ...described } = spec;
  return [{
    id,
    ...described,
    sourceRef: `${registry.name}@${version}#example/${id}@${sourceSha256.slice(0, 12)}`,
    sourcePath,
    sourceSha256,
    fileSha256: sha256(source),
    bytes,
    usage,
    preview: { galleryRoute: `/examples/${id}`, canvasRoute: `/canvas/example/${id}`, themes, viewports: ["1440x900", "390x844"] },
  }];
});

const output = `${JSON.stringify({ name: registry.name, version, repository, items: catalog, examples: namedExamples }, null, 2)}\n`;

// Site Boulder's draft preview compiles pages without Vite's import.meta.glob, so the gallery reaches
// examples and installed sources through explicit imports generated from the registry.
const pascal = (name) => name.replace(/(^|-)([a-z0-9])/g, (_, __, letter) => letter.toUpperCase());
const fromGallery = (path) => posix.relative("src/components/gallery", path);
const generatedNote = "// Generated by scripts/build-registry.mjs from registry.json; do not edit.";
// A style set on a wrapper inside another style must inherit none of the outer one's settings, so every
// style-* file sets the same properties in its [data-style] rule: its own value, or tokens.css's.
const styleProperties = registry.items
  .filter(({ name }) => name.startsWith("style-"))
  .map(({ name, files }) => {
    const rule = read(files[0].path).match(/\[data-style="[^"]+"\] \{([^}]*)\}/)?.[1] ?? "";
    return [name, new Set([...rule.matchAll(/^\s*(--[\w-]+|color-scheme|font-synthesis-style)\s*:/gm)].map(([, property]) => property))];
  });
const anyStyleProperty = new Set(styleProperties.flatMap(([, properties]) => [...properties]));
for (const [name, properties] of styleProperties) {
  const missing = [...anyStyleProperty].filter((property) => !properties.has(property));
  if (missing.length) fail(`${name}: set ${missing.join(", ")} in its [data-style] rule (another style sets them, so a nested ${name} would inherit them)`);
}

const examples = catalog.filter(({ usage }) => usage).map(({ name }) => {
  const stage = `src/components/examples/${name}.stage.astro`;
  return { name, path: existsSync(join(root, stage)) ? stage : `src/components/examples/${name}.astro` };
});
// Only items with a gallery page (a usage example) show their source there; pairings and tokens have none.
const sourceTargets = [...new Set(catalog.filter(({ usage }) => usage).flatMap(({ files }) => files.map(({ target }) => target)))].sort();
const withUsage = catalog.filter(({ usage }) => usage).map(({ name }) => name);
// One item per line keeps diffs readable; `example` marks the items that have a gallery page. Only what the gallery
// reads ships: no usage, summary, import, hashes or install line (pages derive it), so the file stays under
// gallery-sync's 128 KiB per-file limit as the registry grows.
// The props table's fields go to their own file: the gallery sync refuses any file over 128 KiB, and they are the bulk.
const propsFields = ["props", "types", "slots", "passthrough"];
const galleryProps = `{\n${catalog
  .filter((item) => propsFields.some((field) => item[field] !== undefined))
  .map((item) => `${JSON.stringify(item.name)}:${JSON.stringify(Object.fromEntries(propsFields.map((field) => [field, item[field]])))}`)
  .join(",\n")}\n}\n`;
const galleryGuidance = `{\n${catalog
  .map((item) => `${JSON.stringify(item.name)}:${JSON.stringify({ useWhen: item.useWhen, avoidWhen: item.avoidWhen })}`)
  .join(",\n")}\n}\n`;
// `authored` marks an item whose stage art-directs its no-theme canvas, so that view is the stage's own design, not
// what installs. A stage does it by reading the theme query in its frontmatter, which stages do only to switch their own
// look on, or with CSS in a <style> block under the no-theme guard (either :not() order). Both are read from parsed
// code, so a string or comment that merely mentions either never counts. The gallery opens such an item on that view
// and labels it Authored.
const readsThemeQuery = (code) => {
  const file = ts.createSourceFile("stage.ts", code, ts.ScriptTarget.Latest, true);
  const visit = (node) =>
    (ts.isCallExpression(node) &&
      ts.isPropertyAccessExpression(node.expression) &&
      node.expression.name.text === "get" &&
      /(^|\.)searchParams$/.test(node.expression.expression.getText(file).replace(/\s+/g, "")) &&
      node.arguments.length > 0 &&
      ts.isStringLiteralLike(node.arguments[0]) &&
      node.arguments[0].text === "theme") ||
    ts.forEachChild(node, visit) === true;
  return visit(file);
};
const notAttr = (name) => String.raw`:not\(\s*\[\s*data-${name}\s*\]\s*\)`;
const noThemeGuard = new RegExp(String.raw`:root(?:${notAttr("theme")}${notAttr("style")}|${notAttr("style")}${notAttr("theme")})`);
const guardsNoTheme = (template) =>
  [...template.replace(/<!--[\s\S]*?-->/g, "").matchAll(/<style\b[^>]*>([\s\S]*?)<\/style>/g)].some(([, css]) =>
    noThemeGuard.test(css.replace(/\/\*[\s\S]*?\*\//g, "").replace(/"(?:[^"\\\n]|\\.)*"|'(?:[^'\\\n]|\\.)*'/g, '""')),
  );
const stageAuthored = (source) => {
  const fence = source.match(/^---\r?\n([\s\S]*?)\r?\n---(?:\r?\n|$)/);
  return readsThemeQuery(fence?.[1] ?? "") || guardsNoTheme(fence ? source.slice(fence[0].length) : source);
};
const authored = new Set(examples.filter(({ path }) => path.endsWith(".stage.astro") && stageAuthored(read(path))).map(({ name }) => name));
const galleryItems = catalog.map(({ usage, summary: _summary, import: _import, version: _version, clientScript: _clientScript, npmDependencies: _npm, install: _install, props: _props, types: _types, slots: _slots, passthrough: _passthrough, useWhen: _useWhen, avoidWhen: _avoidWhen, files, ...item }) => ({
  ...item,
  files: files.map(({ target }) => ({ target })),
  ...(usage && { example: true }),
  ...(authored.has(item.name) && { authored: true }),
}));
// Stages and composed scenes add gallery-only example links. Keep these alongside the catalog usage paths.
const demoSources = [
  ...catalog.flatMap(({ usage }) => usage ? [usage] : []),
  ...examples.filter(({ path }) => path.endsWith(".stage.astro")).map(({ path }) => read(path)),
  read("src/pages/compositions.astro"),
  read("src/pages/techniques.astro"),
  read("src/components/gallery/CutEdgesLantern.astro"),
  read("src/components/gallery/CutEdgesPrintRoom.astro"),
  ...namedExamples.map(({ usage }) => usage),
];
const siteHref = /(?:^|[\s,{])["']?href["']?\s*[:=]\s*(?:{\s*)?(["'`])(\/(?!\/)[^\s"'`{}\\]*)\1/g;
const exampleDestinations = [...new Set(demoSources.flatMap((source) =>
  [...source.matchAll(siteHref)]
    .map(([, , href]) => href.split(/[?#]/, 1)[0].replace(/\/+$/, ""))
    .filter((path) => path && !/^\/(?:blocks|canvas|compositions|fonts|techniques|typography)(?:\/|$)/.test(path) && !/\.css$/i.test(path)),
))].sort();
const galleryCatalog = `{"name":${JSON.stringify(registry.name)},"version":${JSON.stringify(version)},"repository":${JSON.stringify(repository)},"exampleDestinations":${JSON.stringify(exampleDestinations)},"items":[\n${galleryItems.map((item) => JSON.stringify(item)).join(",\n")}\n]}\n`;
// Named examples' descriptions for the gallery, without usage (pages read the source itself), in their own file so
// gallery-catalog.json stays under the sync's per-file limit.
const galleryExamples = `[\n${namedExamples.map(({ usage: _usage, ...example }) => JSON.stringify(example)).join(",\n")}\n]\n`;
const generated = {
  "src/data/gallery-catalog.json": galleryCatalog,
  "src/data/gallery-guidance.json": galleryGuidance,
  "src/data/gallery-props.json": galleryProps,
  "src/data/gallery-examples.json": galleryExamples,
  "src/components/gallery/BlockExample.astro": [
    "---",
    generatedNote,
    "// Renders one item's usage example; a stage file shows it in page context and wins when present.",
    ...examples.map(({ name, path }) => `import ${pascal(name)} from "${fromGallery(path)}";`),
    "",
    "interface Props {",
    "  name: string;",
    "}",
    "",
    "const examples: Record<string, (props: Record<string, never>) => unknown> = {",
    ...examples.map(({ name }) => `  "${name}": ${pascal(name)},`),
    "};",
    "const Example = examples[Astro.props.name];",
    "---",
    "",
    "{Example && <Example />}",
    "",
  ].join("\n"),
  "src/components/gallery/BlockSources.astro": [
    "---",
    generatedNote,
    "// The exact installed files, read as text, so the source shown is the source rendered.",
    'import CodeBlock from "./CodeBlock.astro";',
    ...sourceTargets.map((target, index) => `import source${index} from "${fromGallery(target)}?raw";`),
    "",
    "interface Props {",
    "  targets: string[];",
    "}",
    "",
    "const sources: Record<string, string> = {",
    ...sourceTargets.map((target, index) => `  "${target}": source${index},`),
    "};",
    "---",
    "",
    "{Astro.props.targets.map((target) => sources[target] && <CodeBlock code={sources[target]} label={target} collapsed />)}",
    "",
  ].join("\n"),
  "src/components/gallery/ExampleRecipe.astro": [
    "---",
    generatedNote,
    "// Renders one named example from its exact source file, the file its usage is derived from.",
    ...namedExamples.map(({ id, sourcePath }) => `import ${pascal(id)} from "${fromGallery(sourcePath)}";`),
    "",
    "interface Props {",
    "  id: string;",
    "}",
    "",
    "const examples: Record<string, (props: Record<string, never>) => unknown> = {",
    ...namedExamples.map(({ id }) => `  "${id}": ${pascal(id)},`),
    "};",
    "const Example = examples[Astro.props.id];",
    "---",
    "",
    "{Example && <Example />}",
    "",
  ].join("\n"),
  "src/components/gallery/ExampleUsage.astro": [
    "---",
    generatedNote,
    "// Each named example's usage: its source read as text, imports rewritten for a file in src/pages/, exactly as catalog.examples carries it.",
    'import CodeBlock from "./CodeBlock.astro";',
    ...namedExamples.map(({ sourcePath }, index) => `import source${index} from "${fromGallery(sourcePath)}?raw";`),
    "",
    "interface Props {",
    "  id: string;",
    "}",
    "",
    "const sources: Record<string, string> = {",
    ...namedExamples.map(({ id }, index) => `  "${id}": source${index},`),
    "};",
    `const rewrites: [string, string][] = ${JSON.stringify(exampleRewrites)};`,
    "const source = sources[Astro.props.id];",
    "const usage = source && rewrites.reduce((text, [from, to]) => text.replaceAll(from, to), source);",
    "---",
    "",
    '{usage && <CodeBlock code={usage} label="src/pages/index.astro" />}',
    "",
  ].join("\n"),
  "src/components/gallery/BlockUsage.astro": [
    "---",
    generatedNote,
    "// Each item's usage: its example read as text, with imports rewritten for a file in src/pages/.",
    'import CodeBlock from "./CodeBlock.astro";',
    ...withUsage.map((name, index) => `import example${index} from "${fromGallery(`src/components/examples/${name}.astro`)}?raw";`),
    "",
    "interface Props {",
    "  name: string;",
    "}",
    "",
    "const examples: Record<string, string> = {",
    ...withUsage.map((name, index) => `  "${name}": example${index},`),
    "};",
    `const rewrites: [string, string][] = ${JSON.stringify(usageRewrites)};`,
    "const example = examples[Astro.props.name];",
    "const usage = example && rewrites.reduce((text, [from, to]) => text.replaceAll(from, to), example);",
    "---",
    "",
    '{usage && <CodeBlock code={usage} label="src/pages/index.astro" />}',
    "",
  ].join("\n"),
};
if (packageName !== registry.name) fail(`package.json name ${packageName} must match registry.json name ${registry.name}`);
// Every file the gallery sync ships must fit the platform's per-file limit, measured as it will be written.
const shipped = (await galleryManifest()).map((path) => {
  const file = gallerySource(path);
  const content = generated[path] ?? (existsSync(join(root, file)) ? readFileSync(join(root, file), "utf8") : "");
  return { path, bytes: Buffer.byteLength(content) };
});
for (const { path, bytes } of shipped) if (bytes > gallerySyncMaxBytes) fail(`${path} is ${bytes} bytes; the gallery sync refuses files over ${gallerySyncMaxBytes} bytes`);
const largest = shipped.reduce((top, file) => (file.bytes > top.bytes ? file : top), { path: "", bytes: 0 });
const sizes = `largest synced gallery file ${largest.path} at ${largest.bytes} of ${gallerySyncMaxBytes} bytes`;
if (errors.length) {
  console.error(`Registry check failed:\n- ${errors.join("\n- ")}`);
  process.exit(1);
}

// shadcn build writes public/r; compare in a scratch directory when checking.
const scratch = check ? mkdtempSync(join(tmpdir(), "astro-blocks-")) : null;
const outputDir = scratch ?? join(root, "public/r");
execFileSync(join(root, "node_modules/.bin/shadcn"), ["build", "registry.json", "--output", outputDir], { cwd: root, stdio: check ? "ignore" : "inherit" });
if (check) {
  const stale = [];
  for (const entry of readdirSync(outputDir)) {
    const committed = join(root, "public/r", entry);
    if (!existsSync(committed) || readFileSync(committed, "utf8") !== readFileSync(join(outputDir, entry), "utf8")) stale.push(`public/r/${entry}`);
  }
  rmSync(outputDir, { recursive: true, force: true });
  if (!existsSync(join(root, "src/data/catalog.json")) || read("src/data/catalog.json") !== output) stale.push("src/data/catalog.json");
  for (const [path, content] of Object.entries(generated)) if (!existsSync(join(root, path)) || read(path) !== content) stale.push(path);
  if (stale.length) {
    console.error(`Stale generated files; run npm run registry:\n- ${stale.join("\n- ")}`);
    process.exit(1);
  }
  console.log(`Registry OK: ${catalog.length} items, generated files current; ${sizes}.`);
} else {
  writeFileSync(join(root, "src/data/catalog.json"), output);
  for (const [path, content] of Object.entries(generated)) writeFileSync(join(root, path), content);
  console.log(`Wrote src/data/catalog.json (${catalog.length} items), ${Object.keys(generated).join(", ")} and public/r/; ${sizes}.`);
}
