output "vpc_id" {
  description = "ID of the network."
  value       = aws_vpc.main.id
}

output "public_subnet_ids" {
  description = "Subnets for load balancers."
  value       = aws_subnet.public[*].id
}

output "private_subnet_ids" {
  description = "Subnets for servers and databases."
  value       = aws_subnet.private[*].id
}
