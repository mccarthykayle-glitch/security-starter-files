# Runs with a pretend AWS, so it needs no account and costs nothing.
mock_provider "aws" {}

variables {
  github_owner          = "example-owner"
  github_owner_id       = 111
  github_repository     = "example-site"
  github_repository_id  = 222
  bucket_name           = "example-bucket"
  existing_provider_arn = "arn:aws:iam::123456789012:oidc-provider/token.actions.githubusercontent.com"
}

run "trusts_exactly_one_repository" {
  command = plan

  assert {
    condition = (
      jsondecode(aws_iam_role.deploy.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"]
      == "repo:example-owner@111/example-site@222:environment:production"
    )
    error_message = "The role must trust one repository and environment."
  }

  assert {
    condition     = length(aws_iam_openid_connect_provider.github) == 0
    error_message = "An existing identity provider must be reused."
  }
}

run "supports_the_older_format" {
  command = plan

  variables {
    use_immutable_subject = false
    github_owner_id       = null
    github_repository_id  = null
  }

  assert {
    condition = (
      jsondecode(aws_iam_role.deploy.assume_role_policy).Statement[0].Condition.StringEquals["token.actions.githubusercontent.com:sub"]
      == "repo:example-owner/example-site:environment:production"
    )
    error_message = "The older subject format is wrong."
  }
}

run "permissions_have_no_wildcard_actions" {
  command = plan

  assert {
    condition     = !can(regex("s3:\\*|\"Resource\":\"\\*\"", aws_iam_role_policy.deploy.policy))
    error_message = "Permissions must stay limited to one bucket."
  }
}

run "refuses_a_wildcard_repository" {
  command = plan

  variables {
    github_repository = "*"
  }

  expect_failures = [var.github_repository]
}

run "refuses_missing_ids" {
  command = plan

  variables {
    github_repository_id = null
  }

  expect_failures = [var.github_repository_id]
}
