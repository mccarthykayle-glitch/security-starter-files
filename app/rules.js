// The checks. Shared by the web page (index.html) and the command line (cli.js).
// Nothing in this file sends data anywhere or changes a file.
"use strict";

const FileChecker = (() => {
  const MAX_SIZE = 2 * 1024 * 1024;
  const MAX_LINE = 5000;
  const LEVELS = ["high", "medium", "low"];

  // Every result: what it means, and what to do about it
  const RULES = {
    "secret-key": ["high", "A private key is in this file", "Anyone with the file can use the key. Replace the key with a new one, then remove it here."],
    "secret-token": ["high", "An access key or token is in this file", "Cancel it on the website that issued it, make a new one, and keep that outside your files. Deleting the line is not enough if the file was ever shared."],
    "secret-password": ["medium", "This looks like a written-down password or secret", "If it is real, change it, and load it from a secret store or an environment variable."],
    "private-card": ["high", "This may be a payment card number", "Remove it. Never store card numbers in files you share."],
    "private-id": ["high", "This may be a South African ID number", "Remove it before you share the file."],
    "private-email": ["low", "An email address is in this file", "Check that the person agreed to have it shared, or remove it."],
    "ssh-root": ["high", "The root user can log in directly", "Set PermitRootLogin no, and log in as a normal user."],
    "ssh-password": ["medium", "SSH accepts passwords", "Set up key logins, test them, then set PasswordAuthentication no."],
    "ssh-empty": ["high", "SSH accepts accounts with no password", "Set PermitEmptyPasswords no."],
    "ssh-old": ["high", "SSH allows old, weak encryption", "Remove this setting so that OpenSSH uses its own current defaults."],
    "ssh-host-check": ["medium", "SSH does not check which server it is talking to", "Remove StrictHostKeyChecking no, and check the server's fingerprint once."],
    "tls-old": ["high", "An outdated TLS or SSL version is switched on", "Allow only TLS 1.2 and TLS 1.3. See RFC 8996, which retired TLS 1.0 and 1.1."],
    "tls-cipher": ["high", "A weak TLS cipher is switched on", "Remove it from the list."],
    "tls-no-verify": ["high", "TLS certificate checks are switched off", "Turn the checks back on. If the certificate is your own, add its authority to the trusted list instead."],
    "iam-action": ["high", "An IAM policy allows every action", "List only the actions that are needed."],
    "iam-principal": ["high", "A policy lets anyone in the world in", "Name the accounts or roles that need access, or add a condition that limits it."],
    "iam-not-action": ["medium", "An IAM policy allows everything except a short list", "Use Action with a list of what is needed, in place of NotAction."],
    "iam-resource": ["low", "An IAM policy applies to every resource", "Name the resources, unless these actions only work on all of them."],
    "vpc-open": ["high", "A sensitive port, or every port, is open to the whole internet", "Allow only your own address range, or use a VPN or AWS Session Manager."],
    "vpc-open-other": ["low", "A port is open to the whole internet", "Check that this service is meant to be public."],
    "aws-public": ["high", "A database or storage bucket is set to public", "Switch public access off unless everyone should read it."],
    "aws-unencrypted": ["medium", "Encryption at rest is switched off", "Switch it on."],
    "gh-write-all": ["medium", "A GitHub workflow has write access to everything", "Give each job only the permissions it needs."],
    "gh-inject": ["high", "A GitHub workflow may run text written by a stranger", "Pass the value through env and use it as a quoted shell variable."],
    "gh-target": ["high", "A GitHub workflow may run a stranger's code with your secrets", "Use pull_request in place of pull_request_target, or do not check out the pull request's code."],
  };

  const TOKENS = [
    /\b(?:AKIA|ASIA)[A-Z2-7]{16}\b/g, // AWS access key id
    /\bgh[pousr]_[A-Za-z0-9]{36,}\b/g, // GitHub
    /\bgithub_pat_[A-Za-z0-9_]{50,}\b/g,
    /\bAIza[A-Za-z0-9_-]{35}/g, // Google
    /\b[sr]k_live_[A-Za-z0-9]{16,}\b/g, // Stripe
    /\bxox[abprs]-[A-Za-z0-9-]{20,}/g, // Slack
    /\bsk-ant-[A-Za-z0-9_-]{20,}/g, // Anthropic
  ];
  const SECRET_NAME = "(?:password|passwd|passphrase|secret|token|api[_-]?key|access[_-]?key)";
  const QUOTED_SECRET = new RegExp(`${SECRET_NAME}[\\w-]*["']?\\s*(?::|=>?)\\s*(["'])((?:(?!\\1).){8,})\\1`, "gi");
  const ENV_SECRET = new RegExp(`^\\s*(?:export\\s+)?\\w*${SECRET_NAME}\\w*=([^\\s"'#]{8,})\\s*$`, "gi");
  const PLACEHOLDER = /example|change.?me|your|placeholder|dummy|x{4}|\*{3}|\$\{|\$\(|\{\{|^\$|^<|^var\.|^arn:|process\.env|\s/i;
  const CARD = /(?<![\d.])(?:4\d{3}|5[1-5]\d{2}|2[2-7]\d{2}|6011|65\d{2})([ -]?)\d{4}\1\d{4}\1\d{4}(?![\d.])|(?<![\d.])3[47]\d{2}([ -]?)\d{6}\2\d{5}(?![\d.])/g;
  const SA_ID = /(?<![\d.])\d{2}(?:0[1-9]|1[0-2])(?:0[1-9]|[12]\d|3[01])\d{4}[01]\d{2}(?![\d.])/g;
  const EMAIL = /[A-Za-z0-9][A-Za-z0-9._%+-]{0,63}@[A-Za-z0-9-]{1,63}(?:\.[A-Za-z0-9-]{1,63}){0,4}\.[A-Za-z]{2,24}\b/g;
  const FINE_EMAIL = /@(?:openssh\.com|libssh\.org)$|noreply|no-reply|^git@|@(?:[\w-]+\.)*example\.\w+$|\.(?:example|test|invalid)$/i;

  function luhn(text) {
    const digits = text.replace(/\D/g, "");
    let sum = 0;
    for (let i = 0; i < digits.length; i++) {
      let d = Number(digits[digits.length - 1 - i]);
      if (i % 2) d = d * 2 > 9 ? d * 2 - 9 : d * 2;
      sum += d;
    }
    return sum % 10 === 0;
  }

  // Find secrets and personal details in one line: [rule, matched text]
  function sensitive(line) {
    const found = [];
    for (const pattern of TOKENS) for (const m of line.matchAll(pattern)) found.push(["secret-token", m[0]]);
    const passwords = [...line.matchAll(QUOTED_SECRET)].map((m) => m[2]);
    passwords.push(...[...line.matchAll(ENV_SECRET)].map((m) => m[1]));
    for (const value of passwords) {
      if (!PLACEHOLDER.test(value) && !found.some(([, seen]) => value.includes(seen))) found.push(["secret-password", value]);
    }
    for (const m of line.matchAll(CARD)) if (luhn(m[0])) found.push(["private-card", m[0]]);
    for (const m of line.matchAll(SA_ID)) if (luhn(m[0])) found.push(["private-id", m[0]]);
    for (const m of line.matchAll(EMAIL)) if (!FINE_EMAIL.test(m[0])) found.push(["private-email", m[0]]);
    return found;
  }

  // Reports get shared, so never repeat a secret in one
  function safeSnippet(line) {
    let text = line;
    for (const [, value] of sensitive(line)) text = text.split(value).join("[hidden]");
    text = text.trim();
    return text.length > 160 ? text.slice(0, 157) + "..." : text;
  }

  // For each line, the innermost { } block that holds it (Terraform)
  function blocks(lines) {
    const owner = new Array(lines.length).fill(null);
    const stack = [];
    lines.forEach((raw, i) => {
      const line = raw.replace(/"(?:\\.|[^"\\])*"/g, '""').replace(/(#|\/\/).*$/, "");
      owner[i] = stack[stack.length - 1] || null;
      for (const c of line) {
        if (c === "{") {
          const block = { head: raw, start: i, end: lines.length - 1, parent: stack[stack.length - 1] || null };
          stack.push(block);
          if (!line.includes("}")) owner[i] = block;
        } else if (c === "}" && stack.length) stack.pop().end = i;
      }
    });
    return owner;
  }

  const SENSITIVE_PORTS = [20, 21, 22, 23, 135, 139, 445, 1433, 1521, 2375, 3306, 3389, 5432, 5601, 5900, 6379, 9200, 11211, 27017];
  function portRule(from, to, protocol) {
    if (["-1", "all"].includes(String(protocol))) return "vpc-open";
    if (from === undefined || from === null || from === "") return "vpc-open-other";
    const low = Number(from);
    const high = to === undefined || to === "" ? low : Number(to);
    if (low === -1 || SENSITIVE_PORTS.some((p) => p >= low && p <= high)) return "vpc-open";
    // 80 and 443 are how a public website works
    return low === high && (low === 80 || low === 443) ? null : "vpc-open-other";
  }
  const WORLD = /(?<![\d.])0\.0\.0\.0\/0|(?<![\w:])::\/0/;

  function checkTerraform(lines, add) {
    const owner = blocks(lines);
    const textOf = (b) => lines.slice(b.start, b.end + 1).join("\n");
    const value = (text, key) => (text.match(new RegExp(`\\b${key}\\s*=\\s*"?([\\w-]+)`)) || [])[1];
    lines.forEach((line, i) => {
      if (/^\s*(#|\/\/)/.test(line)) return;
      const block = owner[i];
      if (block && WORLD.test(line) && /cidr/i.test(textOf(block))) {
        const text = textOf(block);
        const outgoing = /egress/.test(block.head) || /type\s*=\s*"egress"/.test(text) || /egress\s*=\s*true/.test(text);
        const protocol = value(text, "(?:ip_)?protocol");
        if (!outgoing && (protocol !== undefined || value(text, "from_port") !== undefined)) {
          const rule = portRule(value(text, "from_port"), value(text, "to_port"), protocol);
          if (rule) add(rule, i);
        }
      }
      const denied = block && /effect\s*=\s*"Deny"/i.test(textOf(block));
      if (!denied) {
        if (/^\s*"?actions?"?\s*=\s*\[?\s*"\*(:\*)?"/i.test(line)) add("iam-action", i);
        if (/^\s*"?not_?actions?"?\s*=/i.test(line)) add("iam-not-action", i);
        if (/^\s*"?resources?"?\s*=\s*\[?\s*"\*"/i.test(line)) add("iam-resource", i);
        if (/^\s*"?principal"?\s*=\s*"\*"/i.test(line)) add("iam-principal", i);
      }
      if (/^\s*publicly_accessible\s*=\s*true|^\s*acl\s*=\s*"public-read/.test(line)) add("aws-public", i);
      if (/^\s*(storage_)?encrypted\s*=\s*false/.test(line)) add("aws-unencrypted", i);
    });
  }

  // JSON.parse gives no line numbers, so read the text again and note them
  function parseJson(text) {
    JSON.parse(text); // throws if it is not valid
    const tokens = /"(?:\\.|[^"\\])*"|[{}[\],:]|[^\s{}[\],:"]+/g;
    let line = 0;
    let last = 0;
    const next = () => {
      const m = tokens.exec(text);
      for (; last < m.index; last++) if (text[last] === "\n") line++;
      return m[0];
    };
    const read = (token) => {
      const node = { line };
      if (token === "{") {
        node.map = new Map();
        for (let t = next(); t !== "}"; t = next()) {
          if (t === ",") continue;
          next(); // the colon
          node.map.set(JSON.parse(t), read(next()));
        }
      } else if (token === "[") {
        node.list = [];
        for (let t = next(); t !== "]"; t = next()) if (t !== ",") node.list.push(read(t));
      } else node.value = JSON.parse(token);
      return node;
    };
    return read(next());
  }

  function checkJson(root, add) {
    const items = (n) => (n ? n.list || [n] : []);
    const visit = (node, key) => {
      if (node.list) node.list.forEach((n) => visit(n, key));
      if (!node.map) return;
      const get = (name) => node.map.get(name);
      const val = (name) => (get(name) ? get(name).value : undefined);

      if (val("Effect") === "Allow") {
        for (const n of items(get("Action"))) if (n.value === "*" || n.value === "*:*") add("iam-action", n.line);
        for (const n of items(get("Resource"))) if (n.value === "*") add("iam-resource", n.line);
        if (get("NotAction")) add("iam-not-action", get("NotAction").line);
        const who = get("Principal");
        const names = who && who.map ? items(who.map.get("AWS")) : items(who);
        if (!get("Condition")) for (const n of names) if (n.value === "*") add("iam-principal", n.line);
      }
      if (!/egress/i.test(key)) {
        const open = ["CidrIp", "CidrIpv6"].map(get).filter(Boolean);
        for (const range of [...items(get("IpRanges")), ...items(get("Ipv6Ranges"))]) {
          if (range.map) open.push(...["CidrIp", "CidrIpv6"].map((k) => range.map.get(k)).filter(Boolean));
        }
        // A range inside IpRanges is judged with the ports of its parent, above
        if (!/^Ip(v6)?Ranges$/.test(key)) {
          for (const n of open) {
            if (!WORLD.test(String(n.value))) continue;
            const rule = portRule(val("FromPort"), val("ToPort"), val("IpProtocol"));
            if (rule) add(rule, n.line);
          }
        }
      }
      if (String(val("PubliclyAccessible")) === "true") add("aws-public", get("PubliclyAccessible").line);
      for (const k of ["StorageEncrypted", "Encrypted"]) if (String(val(k)) === "false") add("aws-unencrypted", get(k).line);
      const type = String(val("Type") || "");
      for (const [k, n] of node.map) visit(n, /Egress$/.test(type) ? "egress" : k);
    };
    visit(root, "");
  }

  function checkYaml(lines, add) {
    const indent = (s) => s.match(/^[\s-]*/)[0].length;
    // The keys that sit beside line i, in the same list item
    const siblings = (i) => {
      const level = indent(lines[i]);
      const own = [lines[i]];
      const startsItem = (s) => /^\s*-\s/.test(s);
      let top = i;
      for (let j = i - 1; j >= 0 && !startsItem(lines[top]); j--) {
        if (!lines[j].trim()) continue;
        if (indent(lines[j]) < level) break;
        top = j;
        if (indent(lines[j]) === level) own.push(lines[j]);
      }
      for (let j = i + 1; j < lines.length; j++) {
        if (!lines[j].trim()) continue;
        if (indent(lines[j]) < level || (startsItem(lines[j]) && indent(lines[j]) === level)) break;
        if (indent(lines[j]) === level) own.push(lines[j]);
      }
      // The first line above that is less indented is the parent
      const edge = lines[top].match(/^\s*/)[0].length;
      let parent = top - 1;
      while (parent >= 0 && (!lines[parent].trim() || indent(lines[parent]) > edge || startsItem(lines[parent]) || (indent(lines[parent]) === edge && !startsItem(lines[top])))) parent--;
      const near = parent >= 0 ? lines.slice(Math.max(0, parent - 3), parent + 1).join("\n") : "";
      return { text: own.map((s) => s.replace(/^[\s-]*/, "")).join("\n"), parent: parent >= 0 ? lines[parent] : "", near };
    };
    const value = (text, key) => (text.match(new RegExp(`^["']?${key}["']?\\s*:\\s*["']?([\\w-]+)`, "m")) || [])[1];

    lines.forEach((line, i) => {
      if (/^\s*#/.test(line)) return;
      if (/^[\s-]*CidrIp(v6)?\s*:/.test(line) && WORLD.test(line)) {
        const near = siblings(i);
        if (!/Egress/.test(near.parent) && !/SecurityGroupEgress\s*$/m.test(near.near)) {
          const rule = portRule(value(near.text, "FromPort"), value(near.text, "ToPort"), value(near.text, "IpProtocol"));
          if (rule) add(rule, i);
        }
      }
      const star = line.match(/^[\s-]*(Action|Resource|Principal|NotAction)\s*:\s*(.*)$/);
      if (star) {
        const text = siblings(i).text;
        const all = /^\[?\s*["']\*(:\*)?["']/.test(star[2]) || /^\s*-\s*["']\*(:\*)?["']\s*$/.test(lines[i + 1] || "");
        if (value(text, "Effect") === "Allow") {
          if (star[1] === "NotAction") add("iam-not-action", i);
          else if (all && star[1] === "Action") add("iam-action", i);
          else if (all && star[1] === "Resource") add("iam-resource", i);
          else if (all && !/^Condition\s*:/m.test(text)) add("iam-principal", i);
        }
      }
      if (/^\s*PubliclyAccessible\s*:\s*["']?true/i.test(line)) add("aws-public", i);
      if (/^\s*(Storage)?Encrypted\s*:\s*["']?false/i.test(line)) add("aws-unencrypted", i);
    });
  }

  function checkWorkflow(lines, add) {
    const text = lines.join("\n");
    const risky = /^\s*(-\s*)?["']?pull_request_target|^\s*on\s*:.*pull_request_target/m.test(text);
    let run = -1; // indentation of the run: key we are inside, or -1
    lines.forEach((line, i) => {
      if (/^\s*#/.test(line)) return;
      const level = line.match(/^[\s-]*/)[0].length;
      if (run >= 0 && line.trim() && level <= run) run = -1;
      if (/^[\s-]*run\s*:/.test(line)) run = level;
      if (run >= 0 && /\$\{\{[^}]*github\.(head_ref|event\.[\w.*[\]-]*\.?(title|body|message|name|email|ref|label|default_branch|page_name)\b)/.test(line)) add("gh-inject", i);
      if (/^\s*permissions\s*:\s*["']?write-all/.test(line)) add("gh-write-all", i);
      if (risky && /\$\{\{[^}]*github\.(head_ref|event\.pull_request\.head\.)/.test(line) && /^[\s-]*(ref|repository)\s*:/.test(line)) add("gh-target", i);
    });
  }

  function checkLines(lines, name, add) {
    const isDoc = /\.(md|markdown|txt|rst|html?)$/i.test(name);
    lines.forEach((line, i) => {
      for (const [rule] of sensitive(line)) add(rule, i);
      if (/-----BEGIN (?:[A-Z]+ )*PRIVATE KEY(?: BLOCK)?-----/.test(line)) add("secret-key", i);
      // Guides mention bad settings in order to warn about them
      if (isDoc || /^\s*(#|\/\/|;)/.test(line)) return;

      const ssh = line.trim().match(/^(\w+)(?:\s+|\s*=\s*)"?(.+?)"?\s*$/);
      if (ssh) {
        const key = ssh[1].toLowerCase();
        const value = ssh[2].toLowerCase().replace(/\s+#.*$/, "");
        if (key === "permitrootlogin" && value === "yes") add("ssh-root", i);
        if (key === "passwordauthentication" && value === "yes") add("ssh-password", i);
        if (key === "permitemptypasswords" && value === "yes") add("ssh-empty", i);
        if (key === "protocol" && /^(1|2,1|1,2)$/.test(value)) add("ssh-old", i);
        // A leading "-" removes entries from the defaults, which is safe
        if (/^(ciphers|macs|kexalgorithms)$/.test(key) && !value.startsWith("-") && /3des|arcfour|-cbc|hmac-md5|group1-sha1/.test(value)) add("ssh-old", i);
      }
      if (/\bStrictHostKeyChecking[\s=]+"?no\b/i.test(line)) add("ssh-host-check", i);

      const versions = line.match(/^\s*(?:ssl_protocols|SSLProtocol)\s+(.*)$/i);
      if (versions) {
        const on = versions[1].replace(/[;"]/g, " ").split(/\s+/).filter((v) => v && !v.startsWith("-"));
        const old = on.some((v) => /^\+?(SSLv2|SSLv3|TLSv1|TLSv1\.0|TLSv1\.1)$/i.test(v));
        const removed = ["SSLv3", "TLSv1", "TLSv1.1"].every((v) => versions[1].toLowerCase().split(/\s+/).includes("-" + v.toLowerCase()));
        if (old || (on.some((v) => /^\+?all$/i.test(v)) && !removed)) add("tls-old", i);
      }
      if (/\bmin(?:imum)?_?(?:protocol|tls)_?version["']?\s*[:=]\s*["']?(SSLv3|TLSv1(?:_2016|\.0|\.1|_1)?["'\s,]*$|1\.[01]\b|TLS1_[01]\b)/i.test(line)) add("tls-old", i);
      const ciphers = line.match(/^\s*(?:ssl_ciphers|SSLCipherSuite)\s+(.*)$/i);
      if (ciphers && ciphers[1].replace(/["';]/g, "").split(/[:\s,]+/).some((c) => !/^[!-]/.test(c) && /RC4|3DES|(^|-)DES(-|$)|NULL|EXP(ORT)?(-|$)|MD5/i.test(c))) add("tls-cipher", i);
      if (/\bverify\s*=\s*False\b|rejectUnauthorized["']?\s*:\s*false|InsecureSkipVerify\s*:\s*true|NODE_TLS_REJECT_UNAUTHORIZED\W+0|\bcurl\b[^|;&]*\s(?:-[a-zA-Z]*k[a-zA-Z]*|--insecure)(?:\s|$)|\bsslVerify\s*=\s*false/.test(line)) add("tls-no-verify", i);
    });
  }

  // Returns { findings, skipped }. "skipped" is why a file was not (fully) read.
  function check(name, text) {
    if (text.length > MAX_SIZE) return { findings: [], skipped: "larger than 2 MB" };
    if (text.includes("\u0000")) return { findings: [], skipped: "not a text file" };
    const lines = text.split(/\r?\n/);
    const findings = [];
    const seen = new Set();
    let skipped = null;
    const add = (rule, i) => {
      if (/filecheck:ignore/.test(lines[i]) || seen.has(rule + i)) return;
      seen.add(rule + i);
      const [level, title, fix] = RULES[rule];
      findings.push({ file: name, line: i + 1, rule, level, title, fix, snippet: safeSnippet(lines[i]) });
    };
    const short = lines.map((line) => {
      if (line.length > MAX_LINE) skipped = "very long lines were only partly checked";
      return line.slice(0, MAX_LINE);
    });

    checkLines(short, name, add);
    if (/\.(tf|tfvars|hcl)$/i.test(name)) checkTerraform(short, add);
    else if (/\.(ya?ml|template)$/i.test(name) && !/^\s*\{/.test(text)) {
      checkYaml(short, add);
      if (/^\s*jobs\s*:/m.test(text)) checkWorkflow(short, add);
    } else if (/^\s*[{[]/.test(text)) {
      let tree = null;
      try {
        tree = parseJson(text.replace(/^\uFEFF/, ""));
      } catch {
        if (/\.(json|template)$/i.test(name)) skipped = "not valid JSON, so IAM and VPC settings in it were not checked";
      }
      if (tree) checkJson(tree, add);
    }
    findings.sort((a, b) => LEVELS.indexOf(a.level) - LEVELS.indexOf(b.level) || a.line - b.line);
    return { findings, skipped };
  }

  return { check, LEVELS, MAX_SIZE, RULES };
})();

if (typeof module !== "undefined") module.exports = FileChecker;
