# AWS: IAM and VPC

Both folders work with [OpenTofu](https://opentofu.org), which is free and open
source.

| Folder | What it creates |
| --- | --- |
| [github-deploy-role](github-deploy-role) | An IAM role that lets one GitHub repository upload to one S3 bucket, with no stored AWS keys |
| [private-network](private-network) | A VPC with public and private subnets, and a closed default security group |

**This makes real resources in your AWS account.** Neither folder turns on
anything with an hourly charge by default, but AWS prices change and what you
add later may cost money. Set a
[budget alert](https://docs.aws.amazon.com/cost-management/latest/userguide/budgets-managing-costs.html)
first.

## Use a folder

```sh
cd aws/private-network
tofu init
tofu plan      # shows what would change, and changes nothing
tofu apply     # asks before it creates anything
tofu destroy   # removes it again
```

OpenTofu writes a `terraform.tfstate` file that can hold secrets. This
repository's `.gitignore` keeps it out of Git.

## Set up the deploy role

1. Look up the two number IDs, with your own names in the address:
   `https://api.github.com/repos/OWNER/REPOSITORY`. The repository's is the
   first `id`, and the owner's is `id` under `owner`. For a private repository,
   use `gh api repos/OWNER/REPOSITORY`.
2. Create a file called `terraform.tfvars` in `github-deploy-role`:

   ```hcl
   github_owner         = "example-owner"
   github_owner_id      = 111
   github_repository    = "example-site"
   github_repository_id = 222
   bucket_name          = "example-bucket"
   ```

3. Repositories created from 15 July 2026 send those IDs to AWS. If yours is
   older and has not been renamed, transferred or opted in since, add
   `use_immutable_subject = false`. See
   [GitHub's guide](https://docs.github.com/en/actions/how-tos/secure-your-work/security-harden-deployments/oidc-in-aws).
4. If your account already has GitHub as an identity provider, set
   `existing_provider_arn`. An account can hold only one.
5. In the GitHub repository's settings, create an environment called
   `production` and limit it to your main branch. AWS trusts any job that uses
   this environment, so that limit matters.

## Good to know

Private subnets have no internet access at all, so servers there cannot
download updates. A NAT gateway would fix that, but it has an hourly charge, so
it is left for you to add.
