#!/usr/bin/env node
"use strict";

const fs = require("fs");
const path = require("path");

const DEFAULT_SOURCE_DIR = path.resolve(__dirname, "..", "web");

const AASA_REL_PATH = ".well-known/apple-app-site-association";
const ASSETLINKS_REL_PATH = ".well-known/assetlinks.json";
const HEADERS_REL_PATH = "_headers";

const REQUIRED_FILES = [
  "index.html",
  "404.html",
  HEADERS_REL_PATH,
  "timer/index.html",
  "workout/index.html",
  "routine/index.html",
  AASA_REL_PATH,
  ASSETLINKS_REL_PATH,
];

const REQUIRED_JSON_HEADER_PATHS = [
  "/.well-known/apple-app-site-association",
  "/.well-known/assetlinks.json",
];

const SHA256_FINGERPRINT_REGEX = /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/;
const ALL_ZEROS_FINGERPRINT_REGEX = /^00(:00){31}$/;
const JSON_CONTENT_TYPE_HEADER_REGEX =
  /^content-type\s*:\s*application\/json(\s*;.*)?$/i;

function parseArgs(argv) {
  const args = {
    source: DEFAULT_SOURCE_DIR,
    out: null,
    validateOnly: false,
  };

  for (let i = 0; i < argv.length; i += 1) {
    const token = argv[i];
    if (token === "--source") {
      args.source = path.resolve(argv[++i]);
    } else if (token === "--out") {
      args.out = path.resolve(argv[++i]);
    } else if (token === "--validate-only") {
      args.validateOnly = true;
      const next = argv[i + 1];
      if (next && !next.startsWith("--")) {
        args.out = path.resolve(argv[++i]);
      }
    } else {
      throw new Error(`Unknown argument: ${token}`);
    }
  }

  return args;
}

function shouldExcludeEntry(name, isRoot) {
  if (name.toLowerCase() === "readme.md") {
    return true;
  }
  if (name.startsWith(".")) {
    return !(isRoot && name === ".well-known");
  }
  return false;
}

function copyFilteredDir(srcDir, destDir, isRoot) {
  fs.mkdirSync(destDir, { recursive: true });
  const entries = fs.readdirSync(srcDir, { withFileTypes: true });
  for (const entry of entries) {
    if (shouldExcludeEntry(entry.name, isRoot)) {
      continue;
    }
    const srcPath = path.join(srcDir, entry.name);
    const destPath = path.join(destDir, entry.name);
    if (entry.isDirectory()) {
      copyFilteredDir(srcPath, destPath, false);
    } else if (entry.isFile()) {
      fs.copyFileSync(srcPath, destPath);
    }
  }
}

function stageWeb(sourceDir, outDir) {
  const resolvedSource = path.resolve(sourceDir);
  const resolvedOut = path.resolve(outDir);

  if (!fs.existsSync(resolvedSource)) {
    throw new Error(`Source directory does not exist: ${resolvedSource}`);
  }
  if (resolvedSource === resolvedOut) {
    throw new Error("Output directory must not be the same as the source directory.");
  }

  fs.rmSync(resolvedOut, { recursive: true, force: true });
  copyFilteredDir(resolvedSource, resolvedOut, true);
}

function findLeakedReadmes(dir, baseDir) {
  const found = [];
  const entries = fs.readdirSync(dir, { withFileTypes: true });
  for (const entry of entries) {
    const fullPath = path.join(dir, entry.name);
    if (entry.isDirectory()) {
      found.push(...findLeakedReadmes(fullPath, baseDir));
    } else if (entry.name.toLowerCase() === "readme.md") {
      found.push(path.relative(baseDir, fullPath));
    }
  }
  return found;
}

function parseJsonFile(resolvedDir, relPath, errors) {
  const fullPath = path.join(resolvedDir, relPath);
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    return null;
  }
  try {
    return JSON.parse(fs.readFileSync(fullPath, "utf8"));
  } catch (err) {
    errors.push(`Invalid JSON in ${relPath}: ${err instanceof Error ? err.message : String(err)}`);
    return null;
  }
}

function validateAssetLinksFingerprints(assetLinks, errors) {
  if (!Array.isArray(assetLinks)) {
    errors.push(`${ASSETLINKS_REL_PATH} must be a JSON array.`);
    return;
  }

  let validFingerprintCount = 0;

  for (const entry of assetLinks) {
    const fingerprints =
      entry && entry.target && Array.isArray(entry.target.sha256_cert_fingerprints)
        ? entry.target.sha256_cert_fingerprints
        : null;

    if (!fingerprints) {
      continue;
    }

    for (const fp of fingerprints) {
      if (typeof fp !== "string" || !SHA256_FINGERPRINT_REGEX.test(fp)) {
        errors.push(
          `Invalid SHA-256 fingerprint in ${ASSETLINKS_REL_PATH}: ${String(fp)}`
        );
      } else if (ALL_ZEROS_FINGERPRINT_REGEX.test(fp)) {
        errors.push(
          `Placeholder all-zeros SHA-256 fingerprint is not allowed in ${ASSETLINKS_REL_PATH}`
        );
      } else {
        validFingerprintCount += 1;
      }
    }
  }

  if (validFingerprintCount === 0) {
    errors.push(
      `${ASSETLINKS_REL_PATH} must contain at least one valid non-zero SHA-256 fingerprint in target.sha256_cert_fingerprints`
    );
  }
}

function parseHeadersFile(content) {
  const rules = new Map();
  let currentPath = null;

  for (const rawLine of content.split(/\r?\n/)) {
    const trimmed = rawLine.trim();
    if (!trimmed || trimmed.startsWith("#")) {
      continue;
    }
    if (/^\s/.test(rawLine)) {
      if (currentPath !== null) {
        rules.get(currentPath).push(trimmed);
      }
    } else {
      currentPath = trimmed;
      if (!rules.has(currentPath)) {
        rules.set(currentPath, []);
      }
    }
  }

  return rules;
}

function validateHeadersFile(resolvedDir, errors) {
  const fullPath = path.join(resolvedDir, HEADERS_REL_PATH);
  if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
    return;
  }

  const content = fs.readFileSync(fullPath, "utf8");
  const rules = parseHeadersFile(content);

  for (const requiredPath of REQUIRED_JSON_HEADER_PATHS) {
    const headers = rules.get(requiredPath) || [];
    const hasJsonContentType = headers.some((line) =>
      JSON_CONTENT_TYPE_HEADER_REGEX.test(line)
    );
    if (!hasJsonContentType) {
      errors.push(
        `${HEADERS_REL_PATH} must declare Content-Type: application/json for ${requiredPath}`
      );
    }
  }
}

function validateStagedWeb(stagedDir) {
  const errors = [];
  const resolvedDir = path.resolve(stagedDir);

  if (!fs.existsSync(resolvedDir) || !fs.statSync(resolvedDir).isDirectory()) {
    throw new Error(`Staged directory does not exist: ${resolvedDir}`);
  }

  for (const relPath of REQUIRED_FILES) {
    const fullPath = path.join(resolvedDir, relPath);
    if (!fs.existsSync(fullPath) || !fs.statSync(fullPath).isFile()) {
      errors.push(`Missing required file: ${relPath}`);
    }
  }

  for (const readmeRelPath of findLeakedReadmes(resolvedDir, resolvedDir)) {
    errors.push(`Internal documentation must not be staged: ${readmeRelPath}`);
  }

  const aasa = parseJsonFile(resolvedDir, AASA_REL_PATH, errors);
  if (aasa !== null && (typeof aasa !== "object" || Array.isArray(aasa))) {
    errors.push(`${AASA_REL_PATH} must be a JSON object.`);
  }

  const assetLinks = parseJsonFile(resolvedDir, ASSETLINKS_REL_PATH, errors);
  if (assetLinks !== null) {
    validateAssetLinksFingerprints(assetLinks, errors);
  }

  validateHeadersFile(resolvedDir, errors);

  if (errors.length > 0) {
    throw new Error(`Pre-deploy validation failed:\n- ${errors.join("\n- ")}`);
  }
}

function main(argv = process.argv.slice(2)) {
  const args = parseArgs(argv);
  if (!args.out) {
    throw new Error(
      args.validateOnly
        ? "Missing directory for --validate-only."
        : "Missing required --out <dir> argument."
    );
  }
  if (!args.validateOnly) {
    stageWeb(args.source, args.out);
  }
  validateStagedWeb(args.out);
  console.log(`Static Web Companion validated cleanly: ${args.out}`);
}

if (require.main === module) {
  try {
    main();
  } catch (err) {
    console.error(err instanceof Error ? err.message : String(err));
    process.exit(1);
  }
}

module.exports = {
  REQUIRED_FILES,
  REQUIRED_JSON_HEADER_PATHS,
  parseArgs,
  stageWeb,
  validateStagedWeb,
  main,
};
