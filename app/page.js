"use strict";

const $ = (id) => document.getElementById(id);
const SKIP = /(^|\/)(\.git|node_modules|\.terraform|\.venv)\//;
const NAMES = { high: "High risk", medium: "Medium risk", low: "Worth a look" };
let report = "";
let latest = 0; // so that an older, slower check cannot replace a newer one

// Always textContent, never innerHTML: file names and contents are not trusted
function element(tag, text, className) {
  const node = document.createElement(tag);
  if (text) node.textContent = text;
  if (className) node.className = className;
  return node;
}

function show(files, results) {
  const findings = results.flatMap((r) => r.findings);
  findings.sort((a, b) => FileChecker.LEVELS.indexOf(a.level) - FileChecker.LEVELS.indexOf(b.level));
  const skipped = results.filter((r) => r.skipped);
  const checked = `${files} ${files === 1 ? "file" : "files"}`;
  $("summary").textContent = findings.length
    ? `${findings.length} ${findings.length === 1 ? "thing" : "things"} to look at in ${checked}`
    : `Nothing found in ${checked}`;

  $("results").replaceChildren();
  for (const f of findings.slice(0, 500)) {
    const card = element("article");
    const title = element("h2");
    title.append(element("span", NAMES[f.level], `level ${f.level}`), `: ${f.title}`);
    card.append(title, element("p", `${f.file}, line ${f.line}`, "where"), element("pre", f.snippet), element("p", f.fix));
    $("results").append(card);
  }
  if (findings.length > 500) $("results").append(element("p", "Showing the first 500. The report has them all."));
  if (skipped.length) {
    const list = element("details");
    list.append(element("summary", `Not fully checked: ${skipped.length}`));
    for (const r of skipped) list.append(element("p", `${r.name}: ${r.skipped}`));
    $("results").append(list);
  }
  report = [
    `File checker report, ${new Date().toLocaleString()}`, $("summary").textContent, "",
    ...findings.map((f) => `${NAMES[f.level]}: ${f.title}\n  ${f.file}, line ${f.line}\n  ${f.snippet}\n  Fix: ${f.fix}\n`),
    ...skipped.map((r) => `Not fully checked: ${r.name}: ${r.skipped}`),
    "No results does not prove that a file is safe.",
  ].join("\n");
  $("save").hidden = false;
}

async function checkFiles(list) {
  const files = [...list].filter((f) => !SKIP.test(f.webkitRelativePath || f.name));
  if (!files.length) return;
  const mine = ++latest;
  $("summary").textContent = "Checking...";
  const results = [];
  for (const file of files) {
    const name = file.webkitRelativePath || file.name;
    let result;
    try {
      result = file.size > FileChecker.MAX_SIZE ? { findings: [], skipped: "larger than 2 MB" } : FileChecker.check(name, await file.text());
    } catch {
      result = { findings: [], skipped: "could not be read (to check a folder, use Choose a folder)" };
    }
    if (mine !== latest) return;
    results.push({ name, ...result });
  }
  show(files.length, results);
}

for (const [button, input] of [["pick-files", "files"], ["pick-folder", "folder"]]) {
  $(button).addEventListener("click", () => $(input).click());
  $(input).addEventListener("change", async () => {
    await checkFiles($(input).files);
    $(input).value = ""; // so that the same file can be checked again
  });
}

// Accept a drop anywhere, so that a near miss does not open the file instead
addEventListener("dragover", (event) => {
  event.preventDefault();
  $("drop").classList.add("over");
});
addEventListener("dragleave", () => $("drop").classList.remove("over"));
addEventListener("drop", (event) => {
  event.preventDefault();
  $("drop").classList.remove("over");
  checkFiles(event.dataTransfer.files);
});

$("check-text").addEventListener("click", () => {
  latest++;
  const name = $("kind").value;
  show(1, [{ name, ...FileChecker.check(name, $("text").value) }]);
});

$("save").addEventListener("click", () => {
  const link = element("a");
  link.href = URL.createObjectURL(new Blob([report], { type: "text/plain" }));
  link.download = "file-checker-report.txt";
  link.click();
  setTimeout(() => URL.revokeObjectURL(link.href), 1000);
});
