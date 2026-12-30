# File checker

Finds common security mistakes in files before you share or publish them. It
reads your files on your own device, sends nothing, and changes nothing.

| Looks for | Examples |
| --- | --- |
| Secrets | Private keys, access tokens, written-down passwords |
| Personal details | Email addresses, South African ID numbers, card numbers |
| SSH | Password or root logins, weak encryption, skipped server checks |
| TLS | Old versions, weak ciphers, certificate checks switched off |
| IAM (AWS) | Policies that allow everything, or let anyone in |
| VPC (AWS) | Sensitive ports open to the internet, public databases |
| GitHub workflows | Too much access, running text or code from strangers |

## Use it in a browser

1. On the repository's main page, choose **Code**, then **Download ZIP**.
2. Unzip it, open the `app` folder, and double-click `index.html`.
3. Choose files or a folder, or paste some text.

Nothing to install, and it works offline.

## Use it from the command line

With [Node.js](https://nodejs.org) 22 or newer:

```sh
node app/cli.js path/to/folder
```

It stops with an error code when it finds a high risk. Use
`--fail-on medium`, `low` or `never` to change that.

To accept a result, add `filecheck:ignore` in a comment on that line.

## What it cannot do

- It matches known patterns, so it misses some problems and flags some lines
  that are fine. No results does not prove that a file is safe.
- It does not look for viruses, and it does not read Word, PDF, ZIP or picture
  files, or files over 2 MB. It lists what it could not check.
- It reads files only. It does not connect to a server or an AWS account.
- It skips the `.git` folder, so it does not see old versions of your files. The
  [secret scan](../github/README.md) does.

Test your changes with `node --test app/tests/*.test.js`.
