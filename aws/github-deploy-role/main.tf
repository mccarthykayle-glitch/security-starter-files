# Lets one GitHub repository upload files to one S3 bucket, with no stored
# AWS keys. GitHub proves which repository is asking, and AWS gives it a
# login that expires.

locals {
  issuer = "token.actions.githubusercontent.com"

  provider_arn = (
    var.existing_provider_arn != null
    ? var.existing_provider_arn
    : aws_iam_openid_connect_provider.github[0].arn
  )

  # Repositories created from 15 July 2026 include number IDs here, so a
  # different repository that later takes the same name is refused.
  repository = (
    var.use_immutable_subject
    ? "${var.github_owner}@${var.github_owner_id}/${var.github_repository}@${var.github_repository_id}"
    : "${var.github_owner}/${var.github_repository}"
  )
}

# An AWS account can hold only one of these for GitHub.
resource "aws_iam_openid_connect_provider" "github" {
  count = var.existing_provider_arn == null ? 1 : 0

  url            = "https://${local.issuer}"
  client_id_list = ["sts.amazonaws.com"]
}

resource "aws_iam_role" "deploy" {
  name                 = var.role_name
  description          = "GitHub Actions uploads to ${var.bucket_name}"
  max_session_duration = 3600

  assume_role_policy = jsonencode({
    Version = "2012-10-17"
    Statement = [{
      Effect    = "Allow"
      Action    = "sts:AssumeRoleWithWebIdentity"
      Principal = { Federated = local.provider_arn }
      Condition = {
        # Exact matches only. A wildcard here can let in other branches,
        # pull requests or repositories.
        StringEquals = {
          "${local.issuer}:aud" = "sts.amazonaws.com"
          "${local.issuer}:sub" = "repo:${local.repository}:environment:${var.github_environment}"
        }
      }
    }]
  })
}

resource "aws_iam_role_policy" "deploy" {
  name = "upload-to-one-bucket"
  role = aws_iam_role.deploy.id

  policy = jsonencode({
    Version = "2012-10-17"
    Statement = [
      {
        Sid      = "ListTheBucket"
        Effect   = "Allow"
        Action   = "s3:ListBucket"
        Resource = "arn:aws:s3:::${var.bucket_name}"
      },
      {
        Sid      = "ChangeFilesInTheBucket"
        Effect   = "Allow"
        Action   = ["s3:GetObject", "s3:PutObject", "s3:DeleteObject"]
        Resource = "arn:aws:s3:::${var.bucket_name}/*"
      },
    ]
  })
}
