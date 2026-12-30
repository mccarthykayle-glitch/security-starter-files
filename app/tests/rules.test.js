"use strict";
const test = require("node:test");
const assert = require("node:assert");
const fs = require("node:fs");
const os = require("node:os");
const path = require("node:path");
const { spawnSync } = require("node:child_process");
const { check, RULES } = require("../rules.js");

// Made-up secrets are put together here, so that no scanner finds one in this file
const AWS_KEY = "AK" + "IA" + "Q".repeat(16);
const GITHUB_TOKEN = "gh" + "p_" + "a1B2".repeat(9);
const PASSWORD = "correct" + "-horse-9";
const CARD = "4111 1111 " + "1111 1111"; // the card networks' public test number
const SA_ID = "800101" + "5009087"; // a commonly published sample
const EMAIL = "someone" + "@" + "mail-host.org";

const statement = (fields) => JSON.stringify({ Version: "2012-10-17", Statement: [fields] }, null, 2);
const tfRule = (kind, from, to, protocol = "tcp") =>
  `resource "aws_security_group" "a" {\n  ${kind} {\n    from_port = ${from}\n    to_port = ${to}\n    protocol = "${protocol}"\n    cidr_blocks = ["0.0.0.0/0"]\n  }\n}`;
const cfnRule = (list, port) =>
  `Resources:\n  Web:\n    Type: AWS::EC2::SecurityGroup\n    Properties:\n      ${list}:\n        - IpProtocol: tcp\n          FromPort: ${port}\n          ToPort: ${port}\n          CidrIp: 0.0.0.0/0\n`;
const workflow = (body) => `on: pull_request_target\njobs:\n  a:\n    steps:\n${body}`;

// [what, file name, text, rules expected]
const CASES = [
  ["private key", "a.txt", "-----BEGIN OPENSSH " + "PRIVATE KEY-----", ["secret-key"]],
  ["public certificate", "a.pem", "-----BEGIN CERTIFICATE-----", []],
  ["AWS key", "a.txt", `id ${AWS_KEY}`, ["secret-token"]],
  ["GitHub token", ".env", `GH_TOKEN=${GITHUB_TOKEN}`, ["secret-token"]],
  ["quoted password", "a.py", `db_password = "${PASSWORD}"`, ["secret-password"]],
  ["password in .env", ".env", `DB_PASSWORD=${PASSWORD}`, ["secret-password"]],
  ["placeholder password", "a.py", 'password = "change-me-please"', []],
  ["password from a variable", "a.sh", 'PASSWORD="${DB_PASSWORD}"', []],
  ["card number", "a.csv", `x,${CARD},y`, ["private-card"]],
  ["card with a wrong check digit", "a.csv", CARD.slice(0, -1) + "2", []],
  ["South African ID", "a.csv", SA_ID, ["private-id"]],
  ["ordinary 13-digit number", "a.csv", "1735600000000", []],
  ["email", "a.csv", EMAIL, ["private-email"]],
  ["reserved email", "a.csv", "me@example.com", []],

  ["risky sshd", "sshd_config", "PermitRootLogin yes\nPasswordAuthentication yes\nPermitEmptyPasswords yes", ["ssh-root", "ssh-empty", "ssh-password"]],
  ["safe sshd", "sshd_config", "PermitRootLogin no\n#PasswordAuthentication yes\nCiphers -aes128-cbc", []],
  ["weak ssh cipher", "sshd_config", "Ciphers aes256-gcm@openssh.com,3des-cbc", ["ssh-old"]],
  ["ssh host check off", "a.sh", "ssh -o StrictHostKeyChecking=no host", ["ssh-host-check"]],

  ["old nginx TLS", "nginx.conf", "ssl_protocols TLSv1 TLSv1.2;", ["tls-old"]],
  ["modern nginx TLS", "nginx.conf", "ssl_protocols TLSv1.2 TLSv1.3;", []],
  ["Apache, all versions", "a.conf", "SSLProtocol all", ["tls-old"]],
  ["Apache, old removed", "a.conf", "SSLProtocol all -SSLv3 -TLSv1 -TLSv1.1", []],
  ["weak cipher", "nginx.conf", "ssl_ciphers HIGH:RC4-SHA;", ["tls-cipher"]],
  ["weak cipher removed", "nginx.conf", "ssl_ciphers HIGH:!RC4:!MD5;", []],
  ["old CloudFront TLS", "a.tf", 'minimum_protocol_version = "TLSv1"', ["tls-old"]],
  ["current CloudFront TLS", "a.tf", 'minimum_protocol_version = "TLSv1.2_2021"', []],
  ["checks off in Python", "a.py", "requests.get(url, verify=False)", ["tls-no-verify"]],
  ["checks off in curl", "a.sh", "curl -sk https://host", ["tls-no-verify"]],
  ["ordinary curl", "a.sh", "curl -fsSL https://host/my-k -o out", []],

  ["IAM allow all", "p.json", statement({ Effect: "Allow", Action: "*", Resource: "*" }), ["iam-action", "iam-resource"]],
  ["IAM deny all", "p.json", statement({ Effect: "Deny", Action: "*", Resource: "*" }), []],
  ["IAM narrow", "p.json", statement({ Effect: "Allow", Action: ["s3:GetObject"], Resource: "arn:aws:s3:::a/*" }), []],
  ["IAM NotAction", "p.json", statement({ Effect: "Allow", NotAction: "iam:*", Resource: "arn:a" }), ["iam-not-action"]],
  ["policy open to all", "p.json", statement({ Effect: "Allow", Principal: { AWS: "*" }, Action: "s3:GetObject", Resource: "arn:a" }), ["iam-principal"]],
  ["policy open with a condition", "p.json", statement({ Effect: "Allow", Principal: "*", Condition: { Bool: {} }, Action: "s3:GetObject", Resource: "arn:a" }), []],
  ["IAM in Terraform", "a.tf", 'data "aws_iam_policy_document" "a" {\n  statement {\n    actions = ["*"]\n    resources = ["*"]\n  }\n}', ["iam-action", "iam-resource"]],
  ["IAM deny in Terraform", "a.tf", 'data "aws_iam_policy_document" "a" {\n  statement {\n    effect = "Deny"\n    actions = ["*"]\n    resources = ["*"]\n  }\n}', []],
  ["IAM in YAML", "a.yaml", 'Statement:\n  - Effect: Allow\n    Action: "*"\n    Resource:\n      - "*"\n', ["iam-action", "iam-resource"]],
  ["IAM deny in YAML", "a.yaml", 'Statement:\n  - Effect: Deny\n    Action: "*"\n    Resource: "*"\n', []],

  ["SSH open in Terraform", "a.tf", tfRule("ingress", 22, 22), ["vpc-open"]],
  ["range that covers SSH", "a.tf", tfRule("ingress", 0, 65535), ["vpc-open"]],
  ["every port", "a.tf", tfRule("ingress", 0, 0, "-1"), ["vpc-open"]],
  ["public website", "a.tf", tfRule("ingress", 443, 443), []],
  ["unusual port", "a.tf", tfRule("ingress", 8080, 8080), ["vpc-open-other"]],
  ["outgoing traffic", "a.tf", tfRule("egress", 0, 0, "-1"), []],
  ["internet route", "a.tf", 'resource "aws_route" "a" {\n  destination_cidr_block = "0.0.0.0/0"\n}', []],
  ["SSH open in YAML", "a.yaml", cfnRule("SecurityGroupIngress", 22), ["vpc-open"]],
  ["website in YAML", "a.yaml", cfnRule("SecurityGroupIngress", 443), []],
  ["outgoing in YAML", "a.yaml", cfnRule("SecurityGroupEgress", 22), []],
  ["SSH open in a JSON template", "a.json", JSON.stringify({ SecurityGroupIngress: [{ IpProtocol: "tcp", FromPort: 22, ToPort: 22, CidrIp: "0.0.0.0/0" }] }), ["vpc-open"]],
  ["SSH open in AWS output", "a.json", JSON.stringify({ IpPermissions: [{ IpProtocol: "tcp", FromPort: 22, ToPort: 22, IpRanges: [{ CidrIp: "0.0.0.0/0" }] }] }), ["vpc-open"]],
  ["outgoing in AWS output", "a.json", JSON.stringify({ IpPermissionsEgress: [{ IpProtocol: "-1", IpRanges: [{ CidrIp: "0.0.0.0/0" }] }] }), []],
  ["public database", "a.tf", "publicly_accessible = true", ["aws-public"]],
  ["no encryption", "a.yaml", "StorageEncrypted: false", ["aws-unencrypted"]],

  ["workflow injection", "a.yml", workflow('      - run: echo "${{ github.event.issue.title }}"'), ["gh-inject"]],
  ["workflow, value in env", "a.yml", workflow('      - env:\n          T: ${{ github.event.issue.title }}\n        run: echo "$T"'), []],
  ["stranger's code", "a.yml", workflow("      - uses: actions/checkout@v7\n        with:\n          ref: ${{ github.event.pull_request.head.sha }}"), ["gh-target"]],
  ["write to everything", "a.yml", "permissions: write-all\njobs:\n", ["gh-write-all"]],

  ["guide that warns", "a.md", "PermitRootLogin yes", []],
  ["ignored line", "sshd_config", "PasswordAuthentication yes # filecheck:ignore", []],
];

for (const [what, name, text, expected] of CASES) {
  test(what, () => {
    const { findings, skipped } = check(name, text);
    assert.deepStrictEqual(findings.map((f) => f.rule).sort(), [...expected].sort());
    assert.strictEqual(skipped, null);
  });
}

test("every rule has a case", () => {
  const used = new Set(CASES.flatMap((c) => c[3]));
  assert.deepStrictEqual(Object.keys(RULES).filter((r) => !used.has(r)), []);
});

test("line numbers are right in JSON", () => {
  const text = statement({ Effect: "Allow", Action: ["s3:Get*", "*"], Resource: "arn:a" });
  assert.strictEqual(check("p.json", text).findings[0].line, text.split("\n").findIndex((l) => l.trim() === '"*"') + 1);
});

test("a report never repeats a secret", () => {
  for (const secret of [AWS_KEY, GITHUB_TOKEN, PASSWORD, CARD, SA_ID, EMAIL]) {
    const { findings } = check("a.py", `password = "${secret}" ; verify=False`);
    assert.ok(findings.length);
    assert.ok(!JSON.stringify(findings).includes(secret), "a secret was shown");
  }
});

test("files that cannot be checked are named, not passed", () => {
  assert.match(check("a.bin", "a\u0000b").skipped, /text/);
  assert.match(check("a.json", "{ broken").skipped, /JSON/);
  assert.match(check("a.txt", "a".repeat(3 * 1024 * 1024)).skipped, /2 MB/);
  assert.match(check("a.txt", "a".repeat(6000)).skipped, /long/);
});

test("hostile text does not make it hang", () => {
  const start = Date.now();
  for (const bit of ["a@", "a.", "password=", "4111 ", "{", "curl -", 'password="', "${{ github.event.", "- "]) {
    for (const name of ["a.tf", "a.yaml", "a.json", "a.sh"]) check(name, (bit.repeat(400) + "\n").repeat(50) + "jobs:\n");
  }
  assert.ok(Date.now() - start < 10000, `took ${Date.now() - start} ms`);
});

test("command line exit codes", () => {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), "filecheck-"));
  const run = (...args) => spawnSync(process.execPath, [path.join(__dirname, "../cli.js"), ...args], { encoding: "utf8" });
  try {
    fs.writeFileSync(path.join(folder, "sshd_config"), "PasswordAuthentication yes\n");
    assert.strictEqual(run(folder).status, 0);
    assert.strictEqual(run("--fail-on", "medium", folder).status, 1);
    assert.strictEqual(run().status, 2);
    assert.strictEqual(run("--fail-on", "typo", folder).status, 2);
    assert.strictEqual(run(path.join(folder, "missing")).status, 2);
  } finally {
    fs.rmSync(folder, { recursive: true });
  }
});
