variable "name" {
  description = "Name used on every resource."
  type        = string
  default     = "starter"
}

variable "cidr_block" {
  description = "Private address range for the network."
  type        = string
  default     = "10.20.0.0/16"

  validation {
    condition     = can(cidrhost(var.cidr_block, 0)) && try(tonumber(split("/", var.cidr_block)[1]), 0) >= 16 && try(tonumber(split("/", var.cidr_block)[1]), 99) <= 24
    error_message = "Use a valid range from /16 to /24, such as 10.20.0.0/16."
  }
}

variable "zone_count" {
  description = "How many availability zones to use."
  type        = number
  default     = 2

  validation {
    condition     = contains([2, 3], var.zone_count)
    error_message = "Use 2 or 3."
  }
}

variable "enable_flow_logs" {
  description = "Record refused connections. AWS charges for log storage."
  type        = bool
  default     = false
}

variable "flow_log_days" {
  description = "How many days to keep the logs."
  type        = number
  default     = 14
}
