output "role_arn" {
  description = "Put this in the role-to-assume setting of your workflow."
  value       = aws_iam_role.deploy.arn
}
