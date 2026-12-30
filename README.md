# Security Starter Files

A free file checker app and tested security settings for small projects, with
plain-English steps. Use or copy what you need.

| Folder | Use it to |
| --- | --- |
| [app](app) | Check your files for passwords, personal details and risky settings, in your browser |
| [ssh](ssh) | Log in to a server with keys, not passwords |
| [tls](tls) | Serve a website over HTTPS, and check that it is set up well |
| [aws/github-deploy-role](aws/github-deploy-role) | Deploy from GitHub to AWS with no stored keys (IAM) |
| [aws/private-network](aws/private-network) | Keep servers and databases off the internet (VPC) |
| [github](github) | Catch committed passwords and protect your main branch |

## Start here

1. Open the folder you need and read its README. The AWS folders share
   [one](aws/README.md).
2. Replace the example names. `example.com` and `203.0.113.10` are reserved for
   examples and will not work.
3. Try it on a test system before a live one. The SSH settings can lock you out
   if you skip a step.

No file here can make a system completely secure. These are sensible starting
points that you should fit to your own needs.

## How it is tested

[Every change](.github/workflows/check.yml) starts a real nginx and tests its
HTTPS, loads the SSH settings into a real SSH server program, and runs the AWS
files against a pretend AWS. It also runs the file checker on examples of each
mistake it looks for, and on this repository. The AWS files have not been applied to a live
account by these tests. Run the same checks on Linux with:

```sh
./scripts/install-tools.sh
./scripts/check.sh
```

## Licence and credit

Free for personal and paid work under the [Apache License 2.0](LICENSE), with no
warranty. If you share these files, keep the licence and the [NOTICE](NOTICE).
The files were made with the help of Claude, an AI assistant.
[Read more about sources and rights](docs/legal-and-ethics.md).

Want to help? See [CONTRIBUTING.md](CONTRIBUTING.md). Found a security problem?
See [SECURITY.md](SECURITY.md).
