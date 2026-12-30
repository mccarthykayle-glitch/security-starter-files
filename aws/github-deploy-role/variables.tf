variable "github_owner" {
  description = "GitHub user or organization that owns the repository."
  type        = string

  validation {
    condition     = can(regex("^[A-Za-z0-9-]+$", var.github_owner))
    error_message = "Use the exact owner name, with no wildcard."
  }
}

variable "github_repository" {
  description = "Repository name, without the owner."
  type        = string

  validation {
    condition     = can(regex("^[A-Za-z0-9._-]+$", var.github_repository))
    error_message = "Use the exact repository name, with no owner or wildcard."
  }
}

variable "use_immutable_subject" {
  description = "Keep true for repositories created from 15 July 2026, or renamed, transferred or opted in since. Set false for others."
  type        = bool
  default     = true
}

variable "github_owner_id" {
  description = "The owner's number ID. Needed when use_immutable_subject is true."
  type        = number
  default     = null

  validation {
    condition     = !var.use_immutable_subject || var.github_owner_id != null
    error_message = "Set github_owner_id, or set use_immutable_subject to false."
  }
}

variable "github_repository_id" {
  description = "The repository's number ID. Needed when use_immutable_subject is true."
  type        = number
  default     = null

  validation {
    condition     = !var.use_immutable_subject || var.github_repository_id != null
    error_message = "Set github_repository_id, or set use_immutable_subject to false."
  }
}

variable "github_environment" {
  description = "GitHub environment that the deploy job must use."
  type        = string
  default     = "production"

  validation {
    condition     = can(regex("^[A-Za-z0-9._-]+$", var.github_environment))
    error_message = "Use letters, numbers, dots, dashes and underscores only."
  }
}

variable "bucket_name" {
  description = "Existing S3 bucket that receives the files."
  type        = string

  validation {
    condition     = can(regex("^[a-z0-9][a-z0-9.-]{1,61}[a-z0-9]$", var.bucket_name))
    error_message = "Use the exact bucket name, with no wildcard."
  }
}

variable "role_name" {
  description = "Name of the IAM role to create."
  type        = string
  default     = "github-deploy"
}

variable "existing_provider_arn" {
  description = "ARN of the GitHub identity provider, if your account already has one."
  type        = string
  default     = null
}
