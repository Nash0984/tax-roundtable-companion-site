import fs from "node:fs";
import path from "node:path";
import Ajv2020 from "ajv/dist/2020.js";
import addFormats from "ajv-formats";
import yaml from "js-yaml";
import { fromMarkdown } from "mdast-util-from-markdown";
import type { Nodes as MdastNode, Root as MdastRoot } from "mdast";

export const OFFICIAL_GITBOOK_SCHEMA_URL =
  "https://api.gitbook.com/gitbook-docs.yaml";

export interface ValidationIssue {
  category:
    | "schema"
    | "filesystem"
    | "structure"
    | "openapi"
    | "summary"
    | "links";
  path: string;
  message: string;
}

export interface ValidationResult {
  valid: boolean;
  configPath: string;
  schemaSource: string;
  issues: ValidationIssue[];
  summary: {
    sections: number;
    sectionGroups: number;
    spaces: number;
    externalLinks: number;
    openapiSpecs: number;
    summaryFiles: number;
    markdownPages: number;
    relativeLinks: number;
  };
}

interface SpaceNode {
  type: "space";
  key: string;
  title: string;
  path: string;
  default?: boolean;
  content: {
    directory: string | null;
    language?: string;
  };
}

interface SectionNode {
  type: "section";
  key: string;
  title: string;
  path: string;
  default?: boolean;
  children?: SpaceNode[];
}

interface ExternalLinkNode {
  type: "external-link";
  key: string;
  title: string;
  url: string;
}

interface SectionGroupNode {
  type: "section-group";
  key: string;
  title: string;
  children?: Array<SectionGroupNode | SectionNode | ExternalLinkNode>;
}

type StructureNode =
  | SpaceNode
  | SectionNode
  | SectionGroupNode
  | ExternalLinkNode;

interface GitBookDocsConfig {
  $schema?: string;
  version?: number;
  site: {
    title: string;
    structure: StructureNode[];
  };
  openapi?: Record<string, string>;
}

export async function loadSchema(
  schemaSource: string = OFFICIAL_GITBOOK_SCHEMA_URL,
  timeoutMs: number = 15_000,
): Promise<Record<string, unknown>> {
  let rawText: string;

  if (/^https?:\/\//i.test(schemaSource)) {
    const controller = new AbortController();
    const timer = setTimeout(() => controller.abort(), timeoutMs);
    try {
      const response = await fetch(schemaSource, {
        signal: controller.signal,
        headers: {
          Accept: "application/yaml, text/yaml, application/json, */*",
        },
      });
      if (!response.ok) {
        throw new Error(
          `Failed to fetch GitBook schema from ${schemaSource}: HTTP ${response.status} ${response.statusText}`,
        );
      }
      rawText = await response.text();
    } catch (err) {
      if (err instanceof Error && err.name === "AbortError") {
        throw new Error(
          `Timed out after ${timeoutMs}ms fetching GitBook schema from ${schemaSource}`,
        );
      }
      throw err;
    } finally {
      clearTimeout(timer);
    }
  } else {
    rawText = fs.readFileSync(schemaSource, "utf8");
  }

  const parsed = yaml.load(rawText);
  if (!parsed || typeof parsed !== "object" || Array.isArray(parsed)) {
    throw new Error(
      `GitBook schema loaded from ${schemaSource} did not parse into a JSON Schema object`,
    );
  }
  return parsed as Record<string, unknown>;
}

function createSchemaValidator(schema: Record<string, unknown>) {
  // Ajv2020 CJS/ESM interop: under bundler moduleResolution, default export is the constructor
  const AjvCtor =
    (Ajv2020 as unknown as { default?: typeof Ajv2020 }).default ?? Ajv2020;
  const applyFormats =
    (addFormats as unknown as { default?: typeof addFormats }).default ??
    addFormats;

  const ajv = new AjvCtor({
    allErrors: true,
    strict: false,
    validateFormats: true,
  });

  applyFormats(ajv);
  // GitBook's official schema defines `format: icon` on $defs/Icon
  ajv.addFormat("icon", /^[a-z0-9][a-z0-9-]{0,49}$/i);

  return ajv.compile(schema);
}

function isWithinDirectory(baseDir: string, targetPath: string): boolean {
  const relative = path.relative(baseDir, targetPath);
  return (
    relative === "" ||
    (!relative.startsWith("..") && !path.isAbsolute(relative))
  );
}

function hasParentTraversalSegment(rawPath: string): boolean {
  return rawPath.split(/[\\/]/).includes("..");
}

function normalizeRoutePath(rawPath: string): string {
  let start = 0;
  let end = rawPath.length;
  while (start < end && rawPath.charCodeAt(start) === 47) start += 1;
  while (end > start && rawPath.charCodeAt(end - 1) === 47) end -= 1;
  return rawPath.slice(start, end);
}

function resolveContentDirectory(
  rawDirectory: string,
  configDir: string,
  repoRoot: string,
): string {
  if (rawDirectory.startsWith("/")) {
    return path.resolve(repoRoot, rawDirectory.slice(1));
  }
  return path.resolve(configDir, rawDirectory);
}

const MARKDOWN_EXTENSION_RE = /\.(?:md|markdown)$/i;
const URI_SCHEME_RE = /^[a-zA-Z][a-zA-Z0-9+.-]*:/;
const HTML_COMMENT_RE = /<!--[\s\S]*?-->/g;
const HTML_LINK_ATTR_RE =
  /\b(?:href|src)\s*=\s*(?:"([^"]*)"|'([^']*)'|([^\s"'=<>`]+))/gi;

interface ExtractedMarkdownLink {
  url: string;
  line: number;
}

function toPosixRelativePath(baseDir: string, targetPath: string): string {
  const rel = path.relative(baseDir, targetPath);
  return rel ? rel.split(path.sep).join("/") : path.basename(targetPath);
}

function isMarkdownFile(filePath: string): boolean {
  return MARKDOWN_EXTENSION_RE.test(filePath);
}

function isExternalOrNonFileUrl(rawUrl: string): boolean {
  const trimmed = rawUrl.trim();
  return (
    trimmed.length === 0 ||
    trimmed.startsWith("#") ||
    trimmed.startsWith("//") ||
    URI_SCHEME_RE.test(trimmed)
  );
}

function stripQueryAndFragment(rawUrl: string): string {
  const withoutHash = rawUrl.split("#", 1)[0] ?? "";
  return withoutHash.split("?", 1)[0] ?? "";
}

function decodeLinkPath(rawPath: string): string {
  try {
    return decodeURIComponent(rawPath);
  } catch {
    return rawPath;
  }
}

export function extractMarkdownLinks(markdown: string): ExtractedMarkdownLink[] {
  const tree: MdastRoot = fromMarkdown(markdown);
  const links: ExtractedMarkdownLink[] = [];

  const visit = (node: MdastNode) => {
    if (
      node.type === "link" ||
      node.type === "image" ||
      node.type === "definition"
    ) {
      if (typeof node.url === "string") {
        links.push({
          url: node.url.trim(),
          line: node.position?.start?.line ?? 1,
        });
      }
    } else if (node.type === "html" && typeof node.value === "string") {
      const baseLine = node.position?.start?.line ?? 1;
      const sanitized = node.value.replace(HTML_COMMENT_RE, (match) =>
        match.replace(/[^\n]/g, " "),
      );
      HTML_LINK_ATTR_RE.lastIndex = 0;
      let match: RegExpExecArray | null;
      while ((match = HTML_LINK_ATTR_RE.exec(sanitized)) !== null) {
        const rawValue = (match[1] ?? match[2] ?? match[3] ?? "").trim();
        if (rawValue.length > 0) {
          const lineOffset =
            sanitized.slice(0, match.index).split("\n").length - 1;
          links.push({
            url: rawValue,
            line: baseLine + lineOffset,
          });
        }
      }
    }

    if ("children" in node && Array.isArray(node.children)) {
      for (const child of node.children) {
        visit(child);
      }
    }
  };

  visit(tree);
  return links;
}

function collectMarkdownFiles(dirPath: string): string[] {
  const files: string[] = [];
  const entries = fs.readdirSync(dirPath, { withFileTypes: true });
  entries.sort((a, b) => a.name.localeCompare(b.name));

  for (const entry of entries) {
    if (entry.name === ".git" || entry.name === "node_modules") {
      continue;
    }
    const fullPath = path.join(dirPath, entry.name);
    if (entry.isDirectory()) {
      files.push(...collectMarkdownFiles(fullPath));
    } else if (entry.isFile() && isMarkdownFile(entry.name)) {
      files.push(fullPath);
    }
  }

  return files;
}

function validateSpaceSummary(options: {
  spaceDir: string;
  repoRoot: string;
  issues: ValidationIssue[];
  summary: ValidationResult["summary"];
}): void {
  const { spaceDir, repoRoot, issues, summary } = options;
  const summaryPath = path.join(spaceDir, "SUMMARY.md");
  if (!fs.existsSync(summaryPath)) {
    return;
  }

  const stat = fs.statSync(summaryPath);
  const relSummaryPath = toPosixRelativePath(repoRoot, summaryPath);
  if (!stat.isFile()) {
    issues.push({
      category: "summary",
      path: relSummaryPath,
      message: "SUMMARY.md exists in space directory but is not a regular file",
    });
    return;
  }

  summary.summaryFiles += 1;
  const rawSummary = fs.readFileSync(summaryPath, "utf8");
  const links = extractMarkdownLinks(rawSummary);

  for (const link of links) {
    const trimmedUrl = link.url.trim();
    if (
      trimmedUrl.length === 0 ||
      trimmedUrl.startsWith("//") ||
      URI_SCHEME_RE.test(trimmedUrl)
    ) {
      continue;
    }

    const issuePath = `${relSummaryPath}:${link.line}`;
    const rawPathPart = stripQueryAndFragment(trimmedUrl);
    if (rawPathPart.length === 0) {
      issues.push({
        category: "summary",
        path: issuePath,
        message: `SUMMARY.md entry "${trimmedUrl}" does not reference a Markdown file`,
      });
      continue;
    }

    const decodedPath = decodeLinkPath(rawPathPart);
    const resolvedTarget = decodedPath.startsWith("/")
      ? path.resolve(spaceDir, decodedPath.slice(1))
      : path.resolve(spaceDir, decodedPath);

    if (!isWithinDirectory(spaceDir, resolvedTarget)) {
      issues.push({
        category: "summary",
        path: issuePath,
        message: `SUMMARY.md entry "${trimmedUrl}" resolves outside space directory "${toPosixRelativePath(repoRoot, spaceDir)}"`,
      });
      continue;
    }

    if (!fs.existsSync(resolvedTarget)) {
      issues.push({
        category: "summary",
        path: issuePath,
        message: `SUMMARY.md entry "${trimmedUrl}" does not exist on disk (resolved to ${toPosixRelativePath(repoRoot, resolvedTarget)})`,
      });
      continue;
    }

    const targetStat = fs.statSync(resolvedTarget);
    if (!targetStat.isFile()) {
      issues.push({
        category: "summary",
        path: issuePath,
        message: `SUMMARY.md entry "${trimmedUrl}" exists but is not a regular file`,
      });
      continue;
    }

    if (!isMarkdownFile(resolvedTarget)) {
      issues.push({
        category: "summary",
        path: issuePath,
        message: `SUMMARY.md entry "${trimmedUrl}" must point to a Markdown file (.md or .markdown)`,
      });
    }
  }
}

function validateSpaceMarkdownLinks(options: {
  spaceDir: string;
  repoRoot: string;
  issues: ValidationIssue[];
  summary: ValidationResult["summary"];
}): void {
  const { spaceDir, repoRoot, issues, summary } = options;
  const summaryPath = path.join(spaceDir, "SUMMARY.md");
  const markdownFiles = collectMarkdownFiles(spaceDir);

  for (const pagePath of markdownFiles) {
    if (pagePath === summaryPath) {
      continue;
    }

    summary.markdownPages += 1;
    const relPagePath = toPosixRelativePath(repoRoot, pagePath);
    const pageDir = path.dirname(pagePath);
    const rawPage = fs.readFileSync(pagePath, "utf8");
    const links = extractMarkdownLinks(rawPage);

    for (const link of links) {
      if (isExternalOrNonFileUrl(link.url)) {
        continue;
      }

      const rawPathPart = stripQueryAndFragment(link.url);
      if (rawPathPart.length === 0) {
        continue;
      }

      summary.relativeLinks += 1;
      const issuePath = `${relPagePath}:${link.line}`;
      const decodedPath = decodeLinkPath(rawPathPart);

      let resolvedTarget: string;
      if (decodedPath.startsWith("/")) {
        const spaceCandidate = path.resolve(spaceDir, decodedPath.slice(1));
        const repoCandidate = path.resolve(repoRoot, decodedPath.slice(1));
        resolvedTarget = fs.existsSync(spaceCandidate)
          ? spaceCandidate
          : repoCandidate;
      } else {
        resolvedTarget = path.resolve(pageDir, decodedPath);
      }

      if (!isWithinDirectory(repoRoot, resolvedTarget)) {
        issues.push({
          category: "links",
          path: issuePath,
          message: `Relative link "${link.url}" resolves outside the repository root`,
        });
        continue;
      }

      if (!fs.existsSync(resolvedTarget)) {
        issues.push({
          category: "links",
          path: issuePath,
          message: `Broken relative link "${link.url}" (target not found at ${toPosixRelativePath(repoRoot, resolvedTarget)})`,
        });
        continue;
      }

      const targetStat = fs.statSync(resolvedTarget);
      if (targetStat.isDirectory()) {
        const readmeUpper = path.join(resolvedTarget, "README.md");
        const readmeLower = path.join(resolvedTarget, "readme.md");
        const hasReadme =
          (fs.existsSync(readmeUpper) && fs.statSync(readmeUpper).isFile()) ||
          (fs.existsSync(readmeLower) && fs.statSync(readmeLower).isFile());
        if (!hasReadme) {
          issues.push({
            category: "links",
            path: issuePath,
            message: `Relative link "${link.url}" points to directory "${toPosixRelativePath(repoRoot, resolvedTarget)}" without a README.md`,
          });
        }
      }
    }
  }
}

export function validateGitBookDocsObject(options: {
  config: unknown;
  configPath: string;
  repoRoot: string;
  schema: Record<string, unknown>;
  schemaSource: string;
}): ValidationResult {
  const { config, configPath, repoRoot, schema, schemaSource } = options;
  const configDir = path.dirname(path.resolve(configPath));
  const resolvedRepoRoot = path.resolve(repoRoot);
  const issues: ValidationIssue[] = [];
  const summary = {
    sections: 0,
    sectionGroups: 0,
    spaces: 0,
    externalLinks: 0,
    openapiSpecs: 0,
    summaryFiles: 0,
    markdownPages: 0,
    relativeLinks: 0,
  };

  // 1. Draft 2020-12 JSON Schema validation
  const validate = createSchemaValidator(schema);
  const schemaValid = validate(config);
  if (!schemaValid && validate.errors) {
    for (const err of validate.errors) {
      issues.push({
        category: "schema",
        path: err.instancePath || "/",
        message: `${err.message ?? "Schema validation failed"}${
          err.params && Object.keys(err.params).length > 0
            ? ` (${JSON.stringify(err.params)})`
            : ""
        }`,
      });
    }
  }

  if (!config || typeof config !== "object" || Array.isArray(config)) {
    return {
      valid: false,
      configPath,
      schemaSource,
      issues,
      summary,
    };
  }

  const doc = config as Partial<GitBookDocsConfig>;

  // 2. Structural, uniqueness, default-space, and content.directory checks
  const structure = Array.isArray(doc.site?.structure)
    ? doc.site.structure
    : [];

  const seenKeys = new Map<string, string>();
  const seenSectionPaths = new Map<string, string>();
  const directoryLanguages = new Map<
    string,
    { language: string | undefined; location: string }
  >();
  const validContentDirectories = new Set<string>();

  const topLevelSpaces: Array<{ node: SpaceNode; location: string }> = [];
  const allSections: Array<{ node: SectionNode; location: string }> = [];
  let hasExternalLinks = false;

  const registerKey = (key: unknown, location: string) => {
    if (typeof key !== "string" || key.length === 0) return;
    const previous = seenKeys.get(key);
    if (previous) {
      issues.push({
        category: "structure",
        path: `${location}.key`,
        message: `Duplicate key "${key}" (already used at ${previous})`,
      });
    } else {
      seenKeys.set(key, location);
    }
  };

  const checkSpaceDirectory = (space: SpaceNode, location: string) => {
    const dir = space.content?.directory;
    if (dir === null || dir === undefined) {
      return;
    }
    if (typeof dir !== "string" || dir.length === 0) {
      return;
    }

    if (hasParentTraversalSegment(dir)) {
      issues.push({
        category: "filesystem",
        path: `${location}.content.directory`,
        message: `Parent-directory traversal ("..") is not allowed in content.directory: "${dir}"`,
      });
      return;
    }

    const resolvedDir = resolveContentDirectory(
      dir,
      configDir,
      resolvedRepoRoot,
    );
    const allowedRoot = dir.startsWith("/") ? resolvedRepoRoot : configDir;
    if (!isWithinDirectory(allowedRoot, resolvedDir)) {
      issues.push({
        category: "filesystem",
        path: `${location}.content.directory`,
        message: `content.directory "${dir}" resolves outside "${allowedRoot}"`,
      });
      return;
    }

    if (!fs.existsSync(resolvedDir)) {
      issues.push({
        category: "filesystem",
        path: `${location}.content.directory`,
        message: `content.directory "${dir}" does not exist on disk (resolved to ${resolvedDir})`,
      });
    } else {
      const stat = fs.statSync(resolvedDir);
      if (!stat.isDirectory()) {
        issues.push({
          category: "filesystem",
          path: `${location}.content.directory`,
          message: `content.directory "${dir}" exists but is not a directory`,
        });
      } else {
        validContentDirectories.add(resolvedDir);
      }
    }

    const existingDirEntry = directoryLanguages.get(resolvedDir);
    const declaredLanguage = space.content.language;
    if (existingDirEntry) {
      if (existingDirEntry.language !== declaredLanguage) {
        issues.push({
          category: "structure",
          path: `${location}.content.language`,
          message: `Spaces pointing to the same content.directory "${dir}" must declare the same content.language (conflicts with ${existingDirEntry.location})`,
        });
      }
    } else {
      directoryLanguages.set(resolvedDir, {
        language: declaredLanguage,
        location,
      });
    }
  };

  const inspectSection = (section: SectionNode, location: string) => {
    summary.sections += 1;
    allSections.push({ node: section, location });
    registerKey(section.key, location);

    if (typeof section.path === "string" && section.path.length > 0) {
      const normalized = normalizeRoutePath(section.path);
      const previous = seenSectionPaths.get(normalized);
      if (previous) {
        issues.push({
          category: "structure",
          path: `${location}.path`,
          message: `Duplicate section path "${section.path}" (already used at ${previous})`,
        });
      } else {
        seenSectionPaths.set(normalized, location);
      }
    }

    const children = Array.isArray(section.children) ? section.children : [];
    const seenSpacePathsInSection = new Map<string, string>();
    const defaultSpaces: string[] = [];

    children.forEach((child, idx) => {
      const childLocation = `${location}.children[${idx}]`;
      if (!child || typeof child !== "object") return;
      if (child.type !== "space") {
        issues.push({
          category: "structure",
          path: childLocation,
          message: `Section "${section.key}" may only contain space nodes, found "${String((child as { type?: unknown }).type)}"`,
        });
        return;
      }

      summary.spaces += 1;
      registerKey(child.key, childLocation);

      if (typeof child.path === "string" && child.path.length > 0) {
        const normalized = normalizeRoutePath(child.path);
        const previous = seenSpacePathsInSection.get(normalized);
        if (previous) {
          issues.push({
            category: "structure",
            path: `${childLocation}.path`,
            message: `Duplicate space path "${child.path}" within section "${section.key}" (already used at ${previous})`,
          });
        } else {
          seenSpacePathsInSection.set(normalized, childLocation);
        }
      }

      if (child.default === true) {
        defaultSpaces.push(child.key || childLocation);
      }

      checkSpaceDirectory(child, childLocation);
    });

    if (defaultSpaces.length !== 1) {
      issues.push({
        category: "structure",
        path: `${location}.children`,
        message:
          defaultSpaces.length === 0
            ? `Section "${section.key}" must mark exactly one child space as default: true (found 0)`
            : `Section "${section.key}" must mark exactly one child space as default: true (found ${defaultSpaces.length}: ${defaultSpaces.join(", ")})`,
      });
    }
  };

  const inspectSectionGroup = (
    group: SectionGroupNode,
    location: string,
    depth: number,
  ) => {
    summary.sectionGroups += 1;
    registerKey(group.key, location);

    if (depth > 1) {
      issues.push({
        category: "structure",
        path: location,
        message: `Section group "${group.key}" exceeds maximum nesting depth (section groups may nest at most one level deep)`,
      });
    }

    const children = Array.isArray(group.children) ? group.children : [];
    children.forEach((child, idx) => {
      const childLocation = `${location}.children[${idx}]`;
      if (!child || typeof child !== "object") return;
      if (child.type === "section") {
        inspectSection(child, childLocation);
      } else if (child.type === "section-group") {
        inspectSectionGroup(child, childLocation, depth + 1);
      } else if (child.type === "external-link") {
        summary.externalLinks += 1;
        hasExternalLinks = true;
        registerKey(child.key, childLocation);
      } else {
        issues.push({
          category: "structure",
          path: childLocation,
          message: `Section group "${group.key}" cannot contain node type "${String((child as { type?: unknown }).type)}"`,
        });
      }
    });
  };

  structure.forEach((node, idx) => {
    const location = `site.structure[${idx}]`;
    if (!node || typeof node !== "object") return;
    if (node.type === "section") {
      inspectSection(node, location);
    } else if (node.type === "section-group") {
      inspectSectionGroup(node, location, 0);
    } else if (node.type === "space") {
      summary.spaces += 1;
      topLevelSpaces.push({ node, location });
      registerKey(node.key, location);
      checkSpaceDirectory(node, location);
    } else if (node.type === "external-link") {
      summary.externalLinks += 1;
      hasExternalLinks = true;
      registerKey(node.key, location);
    }
  });

  if (allSections.length > 0) {
    if (topLevelSpaces.length > 0) {
      for (const { node, location } of topLevelSpaces) {
        issues.push({
          category: "structure",
          path: location,
          message: `Top-level space "${node.key}" cannot be mixed with sections; move all spaces inside sections`,
        });
      }
    }

    const defaultSections = allSections
      .filter(({ node }) => node.default === true)
      .map(({ node, location }) => node.key || location);
    if (defaultSections.length !== 1) {
      issues.push({
        category: "structure",
        path: "site.structure",
        message:
          defaultSections.length === 0
            ? "A site using sections must mark exactly one section as default: true (found 0)"
            : `A site using sections must mark exactly one section as default: true (found ${defaultSections.length}: ${defaultSections.join(", ")})`,
      });
    }
  } else {
    if (hasExternalLinks) {
      issues.push({
        category: "structure",
        path: "site.structure",
        message:
          "External links are only valid in a site that declares at least one section",
      });
    }

    const seenTopLevelSpacePaths = new Map<string, string>();
    const defaultTopLevelSpaces: string[] = [];

    for (const { node, location } of topLevelSpaces) {
      if (typeof node.path === "string" && node.path.length > 0) {
        const normalized = normalizeRoutePath(node.path);
        const previous = seenTopLevelSpacePaths.get(normalized);
        if (previous) {
          issues.push({
            category: "structure",
            path: `${location}.path`,
            message: `Duplicate top-level space path "${node.path}" (already used at ${previous})`,
          });
        } else {
          seenTopLevelSpacePaths.set(normalized, location);
        }
      }
      if (node.default === true) {
        defaultTopLevelSpaces.push(node.key || location);
      }
    }

    if (topLevelSpaces.length > 0 && defaultTopLevelSpaces.length !== 1) {
      issues.push({
        category: "structure",
        path: "site.structure",
        message:
          defaultTopLevelSpaces.length === 0
            ? "A site without sections must mark exactly one top-level space as default: true (found 0)"
            : `A site without sections must mark exactly one top-level space as default: true (found ${defaultTopLevelSpaces.length}: ${defaultTopLevelSpaces.join(", ")})`,
      });
    }
  }

  // 3. OpenAPI file existence and parse checks
  if (
    doc.openapi &&
    typeof doc.openapi === "object" &&
    !Array.isArray(doc.openapi)
  ) {
    for (const [slug, target] of Object.entries(doc.openapi)) {
      summary.openapiSpecs += 1;
      const issuePath = `openapi.${slug}`;
      if (typeof target !== "string") continue;

      if (/^https?:\/\//i.test(target)) {
        continue;
      }

      if (hasParentTraversalSegment(target)) {
        issues.push({
          category: "openapi",
          path: issuePath,
          message: `OpenAPI spec path "${target}" must not traverse outside the gitbook-docs.yaml directory`,
        });
        continue;
      }

      const resolvedSpecPath = path.resolve(configDir, target);
      if (!isWithinDirectory(configDir, resolvedSpecPath)) {
        issues.push({
          category: "openapi",
          path: issuePath,
          message: `OpenAPI spec path "${target}" resolves outside "${configDir}"`,
        });
        continue;
      }

      if (!fs.existsSync(resolvedSpecPath)) {
        issues.push({
          category: "openapi",
          path: issuePath,
          message: `OpenAPI spec file "${target}" does not exist on disk (resolved to ${resolvedSpecPath})`,
        });
        continue;
      }

      const stat = fs.statSync(resolvedSpecPath);
      if (!stat.isFile()) {
        issues.push({
          category: "openapi",
          path: issuePath,
          message: `OpenAPI spec path "${target}" exists but is not a regular file`,
        });
        continue;
      }

      try {
        const rawSpec = fs.readFileSync(resolvedSpecPath, "utf8");
        const parsedSpec = resolvedSpecPath.endsWith(".json")
          ? JSON.parse(rawSpec)
          : yaml.load(rawSpec);
        if (
          !parsedSpec ||
          typeof parsedSpec !== "object" ||
          Array.isArray(parsedSpec)
        ) {
          issues.push({
            category: "openapi",
            path: issuePath,
            message: `OpenAPI spec file "${target}" did not parse into an OpenAPI document object`,
          });
        } else {
          const record = parsedSpec as Record<string, unknown>;
          if (
            typeof record.openapi !== "string" &&
            typeof record.swagger !== "string"
          ) {
            issues.push({
              category: "openapi",
              path: issuePath,
              message: `OpenAPI spec file "${target}" must declare a string "openapi" or "swagger" version field`,
            });
          }
        }
      } catch (err) {
        const detail = err instanceof Error ? err.message : String(err);
        issues.push({
          category: "openapi",
          path: issuePath,
          message: `OpenAPI spec file "${target}" failed to parse: ${detail}`,
        });
      }
    }
  }

  // 4. Space SUMMARY.md and relative Markdown link checks
  for (const spaceDir of validContentDirectories) {
    validateSpaceSummary({
      spaceDir,
      repoRoot: resolvedRepoRoot,
      issues,
      summary,
    });
    validateSpaceMarkdownLinks({
      spaceDir,
      repoRoot: resolvedRepoRoot,
      issues,
      summary,
    });
  }

  return {
    valid: issues.length === 0,
    configPath,
    schemaSource,
    issues,
    summary,
  };
}

export async function validateGitBookDocsFile(options: {
  configPath: string;
  repoRoot?: string;
  schemaSource?: string;
  schema?: Record<string, unknown>;
}): Promise<ValidationResult> {
  const resolvedConfigPath = path.resolve(options.configPath);
  const resolvedRepoRoot = path.resolve(
    options.repoRoot ?? path.dirname(resolvedConfigPath),
  );
  const schemaSource = options.schemaSource ?? OFFICIAL_GITBOOK_SCHEMA_URL;

  if (!fs.existsSync(resolvedConfigPath)) {
    return {
      valid: false,
      configPath: resolvedConfigPath,
      schemaSource,
      issues: [
        {
          category: "filesystem",
          path: "/",
          message: `GitBook config file not found: ${resolvedConfigPath}`,
        },
      ],
      summary: {
        sections: 0,
        sectionGroups: 0,
        spaces: 0,
        externalLinks: 0,
        openapiSpecs: 0,
        summaryFiles: 0,
        markdownPages: 0,
        relativeLinks: 0,
      },
    };
  }

  let parsedConfig: unknown;
  try {
    const rawConfig = fs.readFileSync(resolvedConfigPath, "utf8");
    parsedConfig = yaml.load(rawConfig);
  } catch (err) {
    const detail = err instanceof Error ? err.message : String(err);
    return {
      valid: false,
      configPath: resolvedConfigPath,
      schemaSource,
      issues: [
        {
          category: "schema",
          path: "/",
          message: `Failed to parse YAML in ${resolvedConfigPath}: ${detail}`,
        },
      ],
      summary: {
        sections: 0,
        sectionGroups: 0,
        spaces: 0,
        externalLinks: 0,
        openapiSpecs: 0,
        summaryFiles: 0,
        markdownPages: 0,
        relativeLinks: 0,
      },
    };
  }

  const schema = options.schema ?? (await loadSchema(schemaSource));

  return validateGitBookDocsObject({
    config: parsedConfig,
    configPath: resolvedConfigPath,
    repoRoot: resolvedRepoRoot,
    schema,
    schemaSource,
  });
}
