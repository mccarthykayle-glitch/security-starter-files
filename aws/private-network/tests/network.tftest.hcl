# Runs with a pretend AWS, so it needs no account and costs nothing.
mock_provider "aws" {
  mock_data "aws_availability_zones" {
    defaults = {
      names = ["example-1a", "example-1b", "example-1c"]
    }
  }

  # The provider checks that these look like real ARNs
  mock_resource "aws_iam_role" {
    defaults = {
      arn = "arn:aws:iam::123456789012:role/example"
    }
  }

  mock_resource "aws_cloudwatch_log_group" {
    defaults = {
      arn = "arn:aws:logs:eu-west-1:123456789012:log-group:example"
    }
  }
}

run "free_and_private_by_default" {
  command = plan

  assert {
    condition     = length(aws_flow_log.refused) == 0
    error_message = "Paid logging must be off by default."
  }

  assert {
    condition     = alltrue([for s in concat(aws_subnet.private, aws_subnet.public) : s.map_public_ip_on_launch == false])
    error_message = "Servers must not get public addresses automatically."
  }

  assert {
    condition     = length(distinct(concat(aws_subnet.public[*].cidr_block, aws_subnet.private[*].cidr_block))) == 4
    error_message = "Subnet ranges must not repeat."
  }
}

run "three_zones_with_logs" {
  command = plan

  variables {
    zone_count       = 3
    enable_flow_logs = true
  }

  assert {
    condition     = length(aws_subnet.private) == 3 && aws_flow_log.refused[0].traffic_type == "REJECT"
    error_message = "Expected three private subnets and a log of refused traffic."
  }
}

run "refuses_a_bad_range" {
  command = plan

  variables {
    cidr_block = "10.0.0.0/8"
  }

  expect_failures = [var.cidr_block]
}
