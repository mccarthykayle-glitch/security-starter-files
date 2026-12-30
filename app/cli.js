#!/usr/bin/env node
// Check files or folders:  node app/cli.js [--fail-on high|medium|low|never] PATH...
"use strict";

const fs = require("node:fs");
const path = require("node:path");
const { check, LEVELS, MAX_SIZE } = require("./rules.js");

const SKIP_FOLDERS = new Set([".git", "node_modules", ".terraform", ".tools", "__pycache__", ".venv"]);

function* walk(target) {
  const info = fs.lstatSync(target);
  if (info.isSymbolicLink()) return; // may point outside the folder
  if (info.isDirectory()) {
    if (SKIP_FOLDERS.has(path.basename(path.resolve(target)))) return;
    for (const name of fs.readdirSync(target).sort()) yield* walk(path.join(target, name));
  } else if (info.isFile()) yield target;
}

// File names and text come from strangers' files: keep control codes off the screen
const clean = (s) => s.replace(/[\u0000-\u001f\u007f-\u009f]/g, "?");

function main(args) {
  let failOn = "high";
  const targets = [];
  for (let i = 0; i < args.length; i++) {
    if (args[i] === "--fail-on") failOn = args[++i];
    else if (args[i].startsWith("--")) targets.length = 0, (failOn = "?");
    else targets.push(args[i]);
  }
  if (!targets.length || ![...LEVELS, "never"].includes(failOn)) {
    console.error("Use: node app/cli.js [--fail-on high|medium|low|never] FILE_OR_FOLDER...");
    return 2;
  }

  let files = 0;
  const count = { high: 0, medium: 0, low: 0 };
  for (const target of targets) {
    for (const file of walk(target)) {
      const large = fs.statSync(file).size > MAX_SIZE;
      const { findings, skipped } = large ? { findings: [], skipped: "larger than 2 MB" } : check(file, fs.readFileSync(file, "utf8"));
      files++;
      if (skipped) console.log(`NOTE    ${clean(file)}: ${skipped}`);
      for (const f of findings) {
        count[f.level]++;
        console.log(`${f.level.toUpperCase().padEnd(7)} ${clean(f.file)}:${f.line}  ${f.title}\n        ${clean(f.snippet)}\n        Fix: ${f.fix}`);
      }
    }
  }
  console.log(`Looked at ${files} files: ${count.high} high, ${count.medium} medium, ${count.low} low.`);
  const limit = LEVELS.indexOf(failOn);
  return LEVELS.some((level, i) => i <= limit && count[level]) ? 1 : 0;
}

try {
  process.exitCode = main(process.argv.slice(2));
} catch (error) {
  console.error(`Stopped: ${clean(error.message)}`);
  process.exitCode = 2;
}
